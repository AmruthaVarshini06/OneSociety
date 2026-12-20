import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    StyleSheet,
    ScrollView,
    RefreshControl,
    Alert,
    TouchableOpacity,
    Modal,
    TextInput as RNTextInput,
    Platform,
} from 'react-native';
import {
    Text,
    TextInput,
    ActivityIndicator,
    Switch,
} from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime, formatLocaleNumber, translateIfKnown } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';
import { useAuthStore } from '../../../../src/store/auth';
import {
    listCategoryProviders,
    registerCategoryProvider,
    updateCategoryProvider,
    getSlaConfigs,
    updateSlaConfig,
    runSlaCheckNow,
    getSlaEscalations,
    evaluateAiClassifier,
} from '../../../../src/services/complaints';
import {
    USERNAME_REGEX,
    validateTextField,
    validatePhoneField,
    cleanPhone,
    extractApiError,
} from '../../../../src/utils/validation';

const CATEGORIES = [
    { label: 'Plumber', value: 'Plumbing', role: 'plumber', icon: 'pipe-wrench', color: '#0284C7', bg: '#E0F2FE' },
    { label: 'Electrician', value: 'Electrical', role: 'electrician', icon: 'lightning-bolt', color: '#D97706', bg: '#FEF3C7' },
    { label: 'Security', value: 'Security', role: 'security', icon: 'shield-account', color: '#4F46E5', bg: '#EEF2FF' },
    { label: 'Housekeeping', value: 'Housekeeping', role: 'housekeeping', icon: 'broom', color: '#059669', bg: '#DCFCE7' },
    { label: 'Other', value: 'Other', role: 'other', icon: 'wrench', color: '#475569', bg: '#F1F5F9' },
];

const SLA_PRESETS = ['0.01', '2', '6', '12', '24', '48'];

function getCategoryMeta(raw) {
    const key = String(raw || '').toLowerCase();
    return (
        CATEGORIES.find(
            (c) =>
                c.value.toLowerCase() === key ||
                c.label.toLowerCase() === key ||
                c.role.toLowerCase() === key
        ) || CATEGORIES[4]
    );
}

function formatInitials(name) {
    const parts = String(name || 'W').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'W';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ServiceProvidersAndSlaScreen() {
    const { t, i18n } = useTranslation();
    const selectedSociety = useAuthStore((s) => s.selectedSociety);
    const [tab, setTab] = useState('providers');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [providers, setProviders] = useState([]);
    const [categoryFilter, setCategoryFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [slaConfigs, setSlaConfigs] = useState([]);
    const [escalations, setEscalations] = useState([]);
    const [slaEdits, setSlaEdits] = useState({});
    const [savingSlaCat, setSavingSlaCat] = useState(null);
    const [aiEval, setAiEval] = useState(null);
    const [evaluating, setEvaluating] = useState(false);
    const [checkingSla, setCheckingSla] = useState(false);
    const [togglingId, setTogglingId] = useState(null);
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    // Registration Modal
    const [dialogVisible, setDialogVisible] = useState(false);
    const [fullName, setFullName] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [mobileNumber, setMobileNumber] = useState('');
    const [selectedCat, setSelectedCat] = useState('Plumbing');
    const [accountActive, setAccountActive] = useState(true);
    const [saving, setSaving] = useState(false);
    const [regError, setRegError] = useState('');

    const showFeedback = useCallback((type, title, message) => {
        setFeedback({ type, text: message ? `${title}: ${message}` : title });
        if (Platform.OS !== 'web') {
            Alert.alert(title, message || '');
        }
    }, []);

    const loadAll = useCallback(async () => {
        try {
            const [pRes, sRes, eRes] = await Promise.all([
                listCategoryProviders('ALL'),
                getSlaConfigs(),
                getSlaEscalations(),
            ]);
            setProviders(pRes.data.providers || []);
            const cfgs = sRes.data.configs || [];
            setSlaConfigs(cfgs);
            const edits = {};
            cfgs.forEach((c) => {
                edits[c.category] = String(c.slaHours);
            });
            setSlaEdits(edits);
            setEscalations(eRes.data.escalations || []);
        } catch (err) {
            const msg = err.response?.data?.error || t('Failed to load data.');
            setFeedback({ type: 'error', text: msg });
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [t]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const filteredProviders = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return providers.filter((p) => {
            const catMeta = getCategoryMeta(p.category || p.role);
            const matchesCat =
                categoryFilter === 'ALL' ||
                String(p.category || '').toLowerCase() === categoryFilter.toLowerCase() ||
                catMeta.value.toLowerCase() === categoryFilter.toLowerCase();
            if (!matchesCat) return false;
            if (!q) return true;
            return (
                String(p.fullName || '').toLowerCase().includes(q) ||
                String(p.username || '').toLowerCase().includes(q) ||
                String(p.phone || '').toLowerCase().includes(q)
            );
        });
    }, [providers, categoryFilter, searchQuery]);

    const activeCount = useMemo(
        () => providers.filter((p) => p.isActive).length,
        [providers]
    );

    const coveredCount = useMemo(() => {
        const covered = new Set(
            providers.filter((p) => p.isActive).map((p) => getCategoryMeta(p.category || p.role).value)
        );
        return covered.size;
    }, [providers]);

    const openRegisterModal = (presetCat) => {
        setRegError('');
        if (presetCat && presetCat !== 'ALL') {
            setSelectedCat(presetCat);
        }
        setDialogVisible(true);
    };

    const handleRegister = async () => {
        setRegError('');
        const nameErr = validateTextField(fullName, { required: true, label: 'Full name', min: 2, max: 120 });
        if (nameErr) {
            setRegError(nameErr);
            return;
        }
        const cleanUser = username.trim().toLowerCase();
        if (!cleanUser || !USERNAME_REGEX.test(cleanUser)) {
            setRegError(t('Username must be 3–50 characters (letters, numbers, ., _, -).'));
            return;
        }
        if (password.trim().length < 6) {
            setRegError(t('Password must be at least 6 characters.'));
            return;
        }
        const phoneErr = validatePhoneField(mobileNumber, { required: true, label: 'Mobile number' });
        if (phoneErr) {
            setRegError(phoneErr);
            return;
        }
        setSaving(true);
        try {
            const res = await registerCategoryProvider({
                fullName: fullName.trim(),
                username: cleanUser,
                password: password.trim(),
                mobileNumber: cleanPhone(mobileNumber),
                category: selectedCat,
                status: accountActive ? 'ACTIVE' : 'INACTIVE',
            });
            const successMsg = t(
                'Account "{{username}}" created with role "{{role}}". They can now log in to their dedicated {{category}} dashboard.',
                {
                    username: res.data.user.username,
                    role: translateIfKnown(res.data.role, t(res.data.role)),
                    category: translateIfKnown(selectedCat, t(selectedCat)),
                }
            );
            setDialogVisible(false);
            setFullName('');
            setUsername('');
            setPassword('');
            setMobileNumber('');
            setSelectedCat('Plumbing');
            setAccountActive(true);
            showFeedback('success', t('Service Provider Created'), successMsg);
            loadAll();
        } catch (err) {
            const { message } = extractApiError(err, t('Failed to create provider account.'));
            setRegError(message);
        } finally {
            setSaving(false);
        }
    };

    const handleToggleStatus = async (p) => {
        setTogglingId(p.userId);
        try {
            await updateCategoryProvider(p.userId, { isActive: !p.isActive });
            await loadAll();
        } catch (err) {
            showFeedback('error', t('Error'), err.response?.data?.error || t('Failed to update status.'));
        } finally {
            setTogglingId(null);
        }
    };

    const handleSaveSla = async (category, explicitHrs) => {
        const raw = explicitHrs !== undefined ? explicitHrs : slaEdits[category];
        const hrs = parseFloat(raw);
        if (isNaN(hrs) || hrs <= 0) {
            showFeedback(
                'error',
                t('Invalid SLA'),
                t('Enter a positive number of hours (e.g. 24, or 0.01 for quick testing).')
            );
            return;
        }
        setSavingSlaCat(category);
        try {
            await updateSlaConfig(category, { slaHours: hrs });
            showFeedback(
                'success',
                t('SLA Updated'),
                t('{{category}} SLA set to {{hours}} hour(s) ({{minutes}} min).', {
                    category: translateIfKnown(category, t(category)),
                    hours: hrs,
                    minutes: Math.round(hrs * 60 * 10) / 10,
                })
            );
            await loadAll();
        } catch (err) {
            showFeedback('error', t('Error'), err.response?.data?.error || t('Failed to update SLA.'));
        } finally {
            setSavingSlaCat(null);
        }
    };

    const handleCheckSlaNow = async () => {
        setCheckingSla(true);
        try {
            const res = await runSlaCheckNow();
            showFeedback(
                'success',
                t('SLA Check Complete'),
                t('Escalated: {{escalated}}\nApproaching warnings: {{approaching}}\nSkipped (deduplicated/assigned): {{skipped}}', {
                    escalated: res.data.escalated,
                    approaching: res.data.approachingNotified,
                    skipped: res.data.skipped,
                }).replace(/\n/g, ' • ')
            );
            await loadAll();
        } catch (err) {
            showFeedback('error', t('Error'), err.response?.data?.error || t('SLA check failed.'));
        } finally {
            setCheckingSla(false);
        }
    };

    const handleRunAiEval = async () => {
        setEvaluating(true);
        setFeedback({ type: '', text: '' });
        try {
            const res = await evaluateAiClassifier();
            setAiEval(res.data);
        } catch (err) {
            showFeedback('error', t('Error'), err.response?.data?.error || t('AI evaluation failed.'));
        } finally {
            setEvaluating(false);
        }
    };

    const selectedRoleObj = CATEGORIES.find((c) => c.value === selectedCat);
    const hrsUnit = t('spHoursUnit');

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#1E3A8A" />
            </View>
        );
    }

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => {
                        setRefreshing(true);
                        loadAll();
                    }}
                    colors={['#1E3A8A']}
                />
            }
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroTextCol}>
                            <Text style={styles.heroEyebrow}>{t('FACILITY WORKFORCE & AI ROUTING')}</Text>
                            <Text style={styles.heroTitle}>{t('Workers, SLA & AI Verification')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Manage category repair staff, resolution time limits (SLA), and live 60-sample AI complaint routing checks.')}
                            </Text>
                        </View>
                        <View style={styles.heroActions}>
                            <TouchableOpacity
                                activeOpacity={0.85}
                                style={styles.refreshBtn}
                                onPress={() => {
                                    setRefreshing(true);
                                    loadAll();
                                }}
                                disabled={refreshing}
                            >
                                <MaterialCommunityIcons name="refresh" size={18} color="#DBEAFE" />
                            </TouchableOpacity>
                            <TouchableOpacity
                                activeOpacity={0.9}
                                style={styles.heroPrimaryBtn}
                                onPress={() => openRegisterModal(categoryFilter)}
                            >
                                <MaterialCommunityIcons name="account-plus-outline" size={18} color="#1E3A8A" />
                                <Text style={styles.heroPrimaryBtnText}>{t('Add Worker')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View style={styles.kpiRow}>
                        <View style={styles.kpiTile}>
                            <Text style={styles.kpiVal}>{formatLocaleNumber(providers.length)}</Text>
                            <Text style={styles.kpiLbl}>{t('Total Workers')}</Text>
                            <Text style={styles.kpiSub}>
                                {formatLocaleNumber(activeCount)} {t('Active')}
                            </Text>
                        </View>
                        <View style={styles.kpiTile}>
                            <Text style={styles.kpiVal}>
                                {formatLocaleNumber(coveredCount)}/{formatLocaleNumber(CATEGORIES.length)}
                            </Text>
                            <Text style={styles.kpiLbl}>{t('Categories Covered')}</Text>
                        </View>
                        <View style={[styles.kpiTile, escalations.length > 0 && styles.kpiTileWarn]}>
                            <Text style={[styles.kpiVal, escalations.length > 0 && { color: '#FDE68A' }]}>
                                {formatLocaleNumber(escalations.length)}
                            </Text>
                            <Text style={[styles.kpiLbl, escalations.length > 0 && { color: '#FDE68A' }]}>
                                {t('SLA Alerts')}
                            </Text>
                        </View>
                        <View style={styles.kpiTile}>
                            <Text style={styles.kpiVal}>
                                {aiEval ? `${aiEval.accuracyPercent}%` : '60'}
                            </Text>
                            <Text style={styles.kpiLbl}>{t('AI Benchmark')}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.tabsShell}>
                    {[
                        {
                            key: 'providers',
                            icon: 'account-hard-hat',
                            label: `${t('Workers')} (${formatLocaleNumber(providers.length)})`,
                        },
                        {
                            key: 'sla',
                            icon: 'timer-cog-outline',
                            label: t('SLA Rules'),
                        },
                        {
                            key: 'ai',
                            icon: 'robot-outline',
                            label: t('AI Accuracy'),
                        },
                    ].map((item) => {
                        const active = tab === item.key;
                        return (
                            <TouchableOpacity
                                key={item.key}
                                activeOpacity={0.85}
                                style={[styles.tabCard, active && styles.tabCardActive]}
                                onPress={() => setTab(item.key)}
                            >
                                <MaterialCommunityIcons
                                    name={item.icon}
                                    size={18}
                                    color={active ? '#FFFFFF' : '#475569'}
                                />
                                <Text style={[styles.tabCardText, active && styles.tabCardTextActive]}>
                                    {item.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {feedback.text ? (
                    <View
                        style={[
                            styles.feedbackBanner,
                            feedback.type === 'error' ? styles.feedbackErr : styles.feedbackOk,
                        ]}
                    >
                        <MaterialCommunityIcons
                            name={feedback.type === 'error' ? 'alert-circle' : 'check-circle'}
                            size={18}
                            color={feedback.type === 'error' ? '#B91C1C' : '#15803D'}
                        />
                        <Text
                            style={[
                                styles.feedbackText,
                                { color: feedback.type === 'error' ? '#991B1B' : '#166534' },
                            ]}
                        >
                            {feedback.text}
                        </Text>
                        <TouchableOpacity onPress={() => setFeedback({ type: '', text: '' })}>
                            <MaterialCommunityIcons name="close" size={18} color="#64748B" />
                        </TouchableOpacity>
                    </View>
                ) : null}

                {tab === 'providers' && (
                    <View style={styles.tabBody}>
                        <View style={styles.controlsCard}>
                            <View style={styles.searchWrap}>
                                <MaterialCommunityIcons name="magnify" size={20} color="#64748B" />
                                <RNTextInput
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                    placeholder={t('Search by name, @username, or phone...')}
                                    placeholderTextColor="#94A3B8"
                                    style={styles.searchInput}
                                />
                                {searchQuery.length > 0 ? (
                                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                                        <MaterialCommunityIcons name="close-circle" size={18} color="#94A3B8" />
                                    </TouchableOpacity>
                                ) : null}
                            </View>

                            <View style={styles.filterPillsWrap}>
                                <TouchableOpacity
                                    activeOpacity={0.85}
                                    style={[styles.filterPill, categoryFilter === 'ALL' && styles.filterPillActive]}
                                    onPress={() => setCategoryFilter('ALL')}
                                >
                                    <MaterialCommunityIcons
                                        name="view-grid-outline"
                                        size={15}
                                        color={categoryFilter === 'ALL' ? '#FFFFFF' : '#475569'}
                                    />
                                    <Text
                                        style={[
                                            styles.filterPillText,
                                            categoryFilter === 'ALL' && styles.filterPillTextActive,
                                        ]}
                                    >
                                        {t('All')} ({formatLocaleNumber(providers.length)})
                                    </Text>
                                </TouchableOpacity>

                                {CATEGORIES.map((c) => {
                                    const active = categoryFilter === c.value;
                                    return (
                                        <TouchableOpacity
                                            key={c.value}
                                            activeOpacity={0.85}
                                            style={[
                                                styles.filterPill,
                                                active && { backgroundColor: c.color, borderColor: c.color },
                                            ]}
                                            onPress={() => setCategoryFilter(c.value)}
                                        >
                                            <MaterialCommunityIcons
                                                name={c.icon}
                                                size={15}
                                                color={active ? '#FFFFFF' : c.color}
                                            />
                                            <Text
                                                style={[
                                                    styles.filterPillText,
                                                    active && styles.filterPillTextActive,
                                                ]}
                                            >
                                                {t(c.label)}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        {filteredProviders.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <View style={styles.emptyIconCircle}>
                                    <MaterialCommunityIcons name="account-wrench-outline" size={34} color="#1E3A8A" />
                                </View>
                                <Text style={styles.emptyTitle}>
                                    {providers.length === 0
                                        ? t('No category-based service providers registered yet.')
                                        : t('No workers match your search or category filter.')}
                                </Text>
                                <Text style={styles.emptySub}>
                                    {t('Register your first trade worker so incoming resident complaints can be auto-routed automatically.')}
                                </Text>

                                <View style={styles.emptyTradeBadges}>
                                    {CATEGORIES.map((c) => (
                                        <View key={c.value} style={[styles.emptyTradePill, { backgroundColor: c.bg }]}>
                                            <MaterialCommunityIcons name={c.icon} size={14} color={c.color} />
                                            <Text style={[styles.emptyTradeText, { color: c.color }]}>
                                                {t(c.label)}
                                            </Text>
                                        </View>
                                    ))}
                                </View>

                                <View style={styles.emptyActionRow}>
                                    {providers.length > 0 ? (
                                        <TouchableOpacity
                                            activeOpacity={0.85}
                                            style={styles.secondaryCtaBtn}
                                            onPress={() => {
                                                setCategoryFilter('ALL');
                                                setSearchQuery('');
                                            }}
                                        >
                                            <Text style={styles.secondaryCtaText}>{t('Clear Filters')}</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                    <TouchableOpacity
                                        activeOpacity={0.9}
                                        style={styles.primaryCtaBtn}
                                        onPress={() => openRegisterModal(categoryFilter)}
                                    >
                                        <MaterialCommunityIcons name="account-plus-outline" size={18} color="#FFFFFF" />
                                        <Text style={styles.primaryCtaText}>
                                            {providers.length === 0 ? t('Register First Worker') : t('Add Worker')}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : (
                            <View style={styles.cardsGrid}>
                                {filteredProviders.map((p) => {
                                    const meta = getCategoryMeta(p.category || p.role);
                                    const busy = togglingId === p.userId;
                                    return (
                                        <View
                                            key={p.userId}
                                            style={[styles.workerCard, { borderLeftColor: meta.color }]}
                                        >
                                            <View style={styles.workerHeader}>
                                                <View style={styles.workerIdentity}>
                                                    <View style={[styles.avatarCircle, { backgroundColor: meta.bg }]}>
                                                        <Text style={[styles.avatarText, { color: meta.color }]}>
                                                            {formatInitials(p.fullName)}
                                                        </Text>
                                                    </View>
                                                    <View style={styles.workerNameCol}>
                                                        <TranslatedText style={styles.workerName}>
                                                            {p.fullName}
                                                        </TranslatedText>
                                                        <Text style={styles.workerHandle}>
                                                            @{p.username} • {translateIfKnown(p.role, t(p.role))}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <View
                                                    style={[
                                                        styles.statusPill,
                                                        { backgroundColor: p.isActive ? '#DCFCE7' : '#FEE2E2' },
                                                    ]}
                                                >
                                                    <MaterialCommunityIcons
                                                        name={p.isActive ? 'check-circle-outline' : 'pause-circle-outline'}
                                                        size={13}
                                                        color={p.isActive ? '#15803D' : '#B91C1C'}
                                                    />
                                                    <Text
                                                        style={[
                                                            styles.statusPillText,
                                                            { color: p.isActive ? '#15803D' : '#B91C1C' },
                                                        ]}
                                                    >
                                                        {p.isActive ? t('ACTIVE') : t('INACTIVE')}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.workerTagsRow}>
                                                <View style={[styles.catBadge, { backgroundColor: meta.bg }]}>
                                                    <MaterialCommunityIcons name={meta.icon} size={13} color={meta.color} />
                                                    <Text style={[styles.catBadgeText, { color: meta.color }]}>
                                                        {translateIfKnown(p.category, t(p.category))}
                                                    </Text>
                                                </View>
                                                <View style={styles.phoneBadge}>
                                                    <MaterialCommunityIcons name="phone-outline" size={13} color="#475569" />
                                                    <Text style={styles.phoneBadgeText}>{p.phone}</Text>
                                                </View>
                                            </View>

                                            <View style={styles.workerStatsRow}>
                                                <View style={styles.workerStatTile}>
                                                    <Text style={styles.workerStatVal}>
                                                        {formatLocaleNumber(p.jobsCompleted || 0)}
                                                    </Text>
                                                    <Text style={styles.workerStatLbl}>{t('Done')}</Text>
                                                </View>
                                                <View style={styles.workerStatTile}>
                                                    <Text style={styles.workerStatVal}>
                                                        {formatLocaleNumber(p.activeJobs || 0)}
                                                    </Text>
                                                    <Text style={styles.workerStatLbl}>{t('Active')}</Text>
                                                </View>
                                                <View style={styles.workerStatTile}>
                                                    <Text style={styles.workerStatVal}>
                                                        {p.avgRating !== null && p.avgRating !== undefined
                                                            ? `★ ${p.avgRating}`
                                                            : p.avgResolutionHours !== null && p.avgResolutionHours !== undefined
                                                              ? `${p.avgResolutionHours}${hrsUnit}`
                                                              : t('New')}
                                                    </Text>
                                                    <Text style={styles.workerStatLbl}>
                                                        {p.avgRating !== null && p.avgRating !== undefined ? t('Rating') : t('Avg Speed')}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.workerFooter}>
                                                <Text style={styles.accountStatusLbl}>{t('Account Status')}</Text>
                                                <Switch
                                                    value={p.isActive}
                                                    disabled={busy}
                                                    onValueChange={() => handleToggleStatus(p)}
                                                    color="#16A34A"
                                                />
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </View>
                )}

                {tab === 'sla' && (
                    <View style={styles.tabBody}>
                        <View style={styles.infoBannerCard}>
                            <View style={styles.infoIconBadge}>
                                <MaterialCommunityIcons name="clock-fast" size={20} color="#1D4ED8" />
                            </View>
                            <View style={{ flex: 1, gap: 2 }}>
                                <Text style={styles.infoBannerTitle}>{t('How SLA Rules Work')}</Text>
                                <Text style={styles.infoBannerSub}>
                                    {t('Set maximum resolution hours per trade. Escalation warnings trigger before deadlines and overdue complaints escalate automatically.')}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.sectionCard}>
                            <Text style={styles.sectionTitle}>{t('Category-Based SLA (Hours)')}</Text>
                            <View style={styles.slaCardsGrid}>
                                {slaConfigs.map((cfg) => {
                                    const meta = getCategoryMeta(cfg.category);
                                    const val = slaEdits[cfg.category] ?? String(cfg.slaHours);
                                    const parsed = parseFloat(val);
                                    const minsPreview =
                                        !isNaN(parsed) && parsed > 0
                                            ? Math.round(parsed * 60 * 10) / 10
                                            : null;
                                    const isSavingCat = savingSlaCat === cfg.category;
                                    return (
                                        <View key={cfg.category} style={styles.slaItemCard}>
                                            <View style={styles.slaCardTop}>
                                                <View style={styles.slaTitleGroup}>
                                                    <View style={[styles.slaIconCircle, { backgroundColor: meta.bg }]}>
                                                        <MaterialCommunityIcons name={meta.icon} size={18} color={meta.color} />
                                                    </View>
                                                    <Text style={styles.slaCatTitle}>
                                                        {translateIfKnown(cfg.category, t(cfg.category))}
                                                    </Text>
                                                </View>
                                                {minsPreview !== null ? (
                                                    <View style={styles.slaMinutesPill}>
                                                        <Text style={styles.slaMinutesText}>
                                                            {val} {hrsUnit} • {formatLocaleNumber(minsPreview)} {t('min')}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                            </View>

                                            <View style={styles.slaPresetsRow}>
                                                {SLA_PRESETS.map((preset) => {
                                                    const selected = String(val) === preset;
                                                    return (
                                                        <TouchableOpacity
                                                            key={preset}
                                                            style={[styles.presetChip, selected && styles.presetChipActive]}
                                                            onPress={() =>
                                                                setSlaEdits((prev) => ({
                                                                    ...prev,
                                                                    [cfg.category]: preset,
                                                                }))
                                                            }
                                                        >
                                                            <Text
                                                                style={[
                                                                    styles.presetChipText,
                                                                    selected && styles.presetChipTextActive,
                                                                ]}
                                                            >
                                                                {preset === '0.01' ? `0.01${hrsUnit} (${t('Demo')})` : `${preset}${hrsUnit}`}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </View>

                                            <View style={styles.slaInputRow}>
                                                <TextInput
                                                    value={val}
                                                    onChangeText={(next) =>
                                                        setSlaEdits((prev) => ({
                                                            ...prev,
                                                            [cfg.category]: next,
                                                        }))
                                                    }
                                                    keyboardType="numeric"
                                                    mode="outlined"
                                                    label={t('Hours')}
                                                    dense
                                                    outlineColor="#CBD5E1"
                                                    activeOutlineColor="#1E3A8A"
                                                    style={styles.slaInput}
                                                />
                                                <TouchableOpacity
                                                    activeOpacity={0.85}
                                                    disabled={isSavingCat}
                                                    style={[styles.saveSlaBtn, isSavingCat && { opacity: 0.7 }]}
                                                    onPress={() => handleSaveSla(cfg.category)}
                                                >
                                                    {isSavingCat ? (
                                                        <ActivityIndicator size={15} color="#FFFFFF" />
                                                    ) : (
                                                        <MaterialCommunityIcons name="content-save-outline" size={16} color="#FFFFFF" />
                                                    )}
                                                    <Text style={styles.saveSlaBtnText}>{t('Save')}</Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={styles.slaScanCard}>
                            <View style={styles.slaScanLeft}>
                                <View style={styles.slaScanIcon}>
                                    <MaterialCommunityIcons name="radar" size={22} color="#B45309" />
                                </View>
                                <View style={{ flex: 1, gap: 2 }}>
                                    <Text style={styles.slaScanTitle}>{t('Escalation Check')}</Text>
                                    <Text style={styles.slaScanSub}>
                                        {t('Scan open issues now for approaching SLA warnings or overdue escalations.')}
                                    </Text>
                                </View>
                            </View>
                            <TouchableOpacity
                                activeOpacity={0.9}
                                disabled={checkingSla}
                                style={[styles.runSlaBtn, checkingSla && { opacity: 0.7 }]}
                                onPress={handleCheckSlaNow}
                            >
                                {checkingSla ? (
                                    <ActivityIndicator size={16} color="#FFFFFF" />
                                ) : (
                                    <MaterialCommunityIcons name="bell-ring-outline" size={18} color="#FFFFFF" />
                                )}
                                <Text style={styles.runSlaBtnText}>{t('Run SLA Escalation Check Now')}</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeaderRow}>
                                <Text style={styles.sectionTitle}>
                                    {t('Escalation History ({{count}})', { count: formatLocaleNumber(escalations.length) })}
                                </Text>
                            </View>
                            {escalations.length === 0 ? (
                                <View style={styles.emptySlaBox}>
                                    <MaterialCommunityIcons name="check-decagram-outline" size={22} color="#16A34A" />
                                    <Text style={styles.emptySlaText}>
                                        {t('All clear — no SLA escalations triggered yet.')}
                                    </Text>
                                </View>
                            ) : (
                                <View style={{ gap: 8 }}>
                                    {escalations.map((e) => {
                                        const catMeta = getCategoryMeta(e.category);
                                        return (
                                            <View key={e.id} style={styles.escItem}>
                                                <View style={styles.escTopRow}>
                                                    <View style={styles.escBadges}>
                                                        <View style={styles.escEventPill}>
                                                            <Text style={styles.escEventText}>
                                                                {translateIfKnown(e.event_type, t(e.event_type))}
                                                            </Text>
                                                        </View>
                                                        <View style={[styles.catBadge, { backgroundColor: catMeta.bg }]}>
                                                            <Text style={[styles.catBadgeText, { color: catMeta.color }]}>
                                                                {translateIfKnown(e.category, t(e.category))}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                    <Text style={styles.escDate}>
                                                        {formatLocaleDateTime(e.triggered_at, undefined, i18n.language)}
                                                    </Text>
                                                </View>
                                                <TranslatedText style={styles.escTitle}>{e.title}</TranslatedText>
                                            </View>
                                        );
                                    })}
                                </View>
                            )}
                        </View>
                    </View>
                )}

                {tab === 'ai' && (
                    <View style={styles.tabBody}>
                        <View style={styles.sectionCard}>
                            <View style={styles.aiHeaderRow}>
                                <View style={styles.aiHeroIcon}>
                                    <MaterialCommunityIcons name="brain" size={24} color="#4F46E5" />
                                </View>
                                <View style={{ flex: 1, gap: 3 }}>
                                    <Text style={styles.sectionTitle}>{t('AI Auto-Routing Test (60 Samples)')}</Text>
                                    <Text style={styles.sectionSub}>
                                        {t('Run the live AI classifier against 60 labelled complaints across Plumbing, Electrical, Security, Housekeeping, and Other. Target: ≥ 85%.')}
                                    </Text>
                                </View>
                            </View>

                            <TouchableOpacity
                                activeOpacity={0.9}
                                disabled={evaluating}
                                style={[styles.aiRunBtn, evaluating && { opacity: 0.7 }]}
                                onPress={handleRunAiEval}
                            >
                                {evaluating ? (
                                    <ActivityIndicator size={18} color="#FFFFFF" />
                                ) : (
                                    <MaterialCommunityIcons name="robot-outline" size={20} color="#FFFFFF" />
                                )}
                                <Text style={styles.aiRunBtnText}>{t('Run 60-Sample AI Evaluation')}</Text>
                            </TouchableOpacity>

                            {!aiEval ? (
                                <View style={styles.aiPlaceholderCard}>
                                    <MaterialCommunityIcons name="chart-areaspline" size={28} color="#4F46E5" />
                                    <Text style={styles.aiPlaceholderTitle}>{t('Ready to Verify Accuracy')}</Text>
                                    <Text style={styles.aiPlaceholderSub}>
                                        {t('Tap Run 60-Sample AI Evaluation above to inspect overall accuracy, category precision/recall/F1, and the confusion matrix.')}
                                    </Text>
                                </View>
                            ) : (
                                <View style={{ gap: 14, marginTop: 4 }}>
                                    <View
                                        style={[
                                            styles.evalVerdictCard,
                                            {
                                                backgroundColor: aiEval.meetsR3Target ? '#DCFCE7' : '#FEE2E2',
                                                borderColor: aiEval.meetsR3Target ? '#86EFAC' : '#FECACA',
                                            },
                                        ]}
                                    >
                                        <View style={styles.evalVerdictTop}>
                                            <Text
                                                style={[
                                                    styles.evalScoreText,
                                                    { color: aiEval.meetsR3Target ? '#15803D' : '#B91C1C' },
                                                ]}
                                            >
                                                {aiEval.accuracyPercent}% {t('Accuracy')}
                                            </Text>
                                            <View
                                                style={[
                                                    styles.evalTargetPill,
                                                    { backgroundColor: aiEval.meetsR3Target ? '#15803D' : '#B91C1C' },
                                                ]}
                                            >
                                                <Text style={styles.evalTargetPillText}>
                                                    {aiEval.meetsR3Target ? t('PASSES Target (≥ 85%)') : t('BELOW Target (85%)')}
                                                </Text>
                                            </View>
                                        </View>
                                        <Text
                                            style={[
                                                styles.evalSubScore,
                                                { color: aiEval.meetsR3Target ? '#166534' : '#991B1B' },
                                            ]}
                                        >
                                            {formatLocaleNumber(aiEval.correctPredictions)} / {formatLocaleNumber(aiEval.totalSamples)} {t('Correct')}
                                        </Text>
                                    </View>

                                    <Text style={styles.subHeading}>{t('Category Breakdown')}</Text>
                                    <View style={styles.evalCatList}>
                                        {Object.entries(aiEval.perCategory || {}).map(([cat, stats]) => {
                                            const meta = getCategoryMeta(cat);
                                            const f1 = Math.max(0, Math.min(100, Number(stats.f1 || 0)));
                                            return (
                                                <View key={cat} style={styles.evalCatCard}>
                                                    <View style={styles.evalCatTop}>
                                                        <View style={styles.evalCatLeft}>
                                                            <MaterialCommunityIcons name={meta.icon} size={16} color={meta.color} />
                                                            <Text style={styles.evalCatName}>
                                                                {translateIfKnown(cat, t(cat))}
                                                            </Text>
                                                        </View>
                                                        <Text style={styles.evalCatFraction}>
                                                            {formatLocaleNumber(stats.correct)}/{formatLocaleNumber(stats.total)}
                                                        </Text>
                                                    </View>

                                                    <View style={styles.barTrack}>
                                                        <View
                                                            style={[
                                                                styles.barFill,
                                                                { width: `${f1}%`, backgroundColor: meta.color },
                                                            ]}
                                                        />
                                                    </View>

                                                    <View style={styles.evalMetricsPills}>
                                                        <View style={styles.metricMiniPill}>
                                                            <Text style={styles.metricMiniText}>
                                                                {t('Precision')}: {stats.precision}%
                                                            </Text>
                                                        </View>
                                                        <View style={styles.metricMiniPill}>
                                                            <Text style={styles.metricMiniText}>
                                                                {t('Recall')}: {stats.recall}%
                                                            </Text>
                                                        </View>
                                                        <View style={styles.metricMiniPill}>
                                                            <Text style={styles.metricMiniText}>
                                                                {t('F1 Score')}: {stats.f1}%
                                                            </Text>
                                                        </View>
                                                    </View>
                                                </View>
                                            );
                                        })}
                                    </View>

                                    {aiEval.confusionMatrix ? (
                                        <View style={styles.matrixBox}>
                                            <Text style={styles.matrixTitle}>{t('Confusion Matrix (Actual → Predicted)')}</Text>
                                            <ScrollView horizontal showsHorizontalScrollIndicator>
                                                <View>
                                                    <View style={styles.matrixRow}>
                                                        <Text style={[styles.matrixCell, styles.matrixHeader, { width: 100 }]}>
                                                            {t('Actual \\ Pred')}
                                                        </Text>
                                                        {CATEGORIES.map((c) => (
                                                            <Text key={c.value} style={[styles.matrixCell, styles.matrixHeader]}>
                                                                {t(c.value).slice(0, 6)}
                                                            </Text>
                                                        ))}
                                                    </View>
                                                    {CATEGORIES.map((actual) => (
                                                        <View key={actual.value} style={styles.matrixRow}>
                                                            <Text style={[styles.matrixCell, styles.matrixRowLabel, { width: 100 }]}>
                                                                {t(actual.value)}
                                                            </Text>
                                                            {CATEGORIES.map((pred) => {
                                                                const count = aiEval.confusionMatrix?.[actual.value]?.[pred.value] ?? 0;
                                                                const isDiag = actual.value === pred.value;
                                                                return (
                                                                    <Text
                                                                        key={pred.value}
                                                                        style={[
                                                                            styles.matrixCell,
                                                                            isDiag && count > 0 && styles.matrixDiag,
                                                                            !isDiag && count > 0 && styles.matrixOffDiag,
                                                                        ]}
                                                                    >
                                                                        {formatLocaleNumber(count)}
                                                                    </Text>
                                                                );
                                                            })}
                                                        </View>
                                                    ))}
                                                </View>
                                            </ScrollView>
                                        </View>
                                    ) : null}

                                    {Array.isArray(aiEval.misclassified) && aiEval.misclassified.length > 0 ? (
                                        <View style={{ gap: 8 }}>
                                            <Text style={styles.matrixTitle}>
                                                {t('Misclassified Samples ({{count}})', {
                                                    count: formatLocaleNumber(aiEval.misclassified.length),
                                                })}
                                            </Text>
                                            {aiEval.misclassified.map((m, idx) => (
                                                <View key={idx} style={styles.escItem}>
                                                    <Text style={styles.misLabel}>
                                                        {t('Expected:')} {translateIfKnown(m.expected, t(m.expected))} → {t('Predicted:')}{' '}
                                                        {translateIfKnown(m.predicted, t(m.predicted))} ({Math.round((m.confidence || 0) * 100)}%)
                                                    </Text>
                                                    <TranslatedText style={styles.misText}>
                                                        {m.title || m.description}
                                                    </TranslatedText>
                                                </View>
                                            ))}
                                        </View>
                                    ) : null}
                                </View>
                            )}
                        </View>
                    </View>
                )}
            </View>

            <Modal
                visible={dialogVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setDialogVisible(false)}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalHeaderIcon}>
                                <MaterialCommunityIcons name="account-plus" size={20} color="#1E3A8A" />
                            </View>
                            <View style={{ flex: 1, gap: 2 }}>
                                <Text style={styles.modalTitle}>{t('Register Service Provider')}</Text>
                                <Text style={styles.modalSub}>
                                    {t('Creates login credentials and routes matching category complaints to this worker.')}
                                </Text>
                            </View>
                            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setDialogVisible(false)}>
                                <MaterialCommunityIcons name="close" size={20} color="#475569" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={styles.modalBody}>
                            <View style={styles.societyBanner}>
                                <MaterialCommunityIcons name="office-building-outline" size={16} color="#1E3A8A" />
                                <Text style={styles.societyBannerText}>
                                    {t('Assigned Society:')}{' '}
                                    <TranslatedText style={{ fontWeight: '800', color: '#0F172A' }}>
                                        {selectedSociety?.name || t('Current Society')}
                                    </TranslatedText>
                                </Text>
                            </View>

                            {regError ? (
                                <View style={styles.modalErrBox}>
                                    <MaterialCommunityIcons name="alert-circle" size={16} color="#B91C1C" />
                                    <Text style={styles.modalErrText}>{regError}</Text>
                                </View>
                            ) : null}

                            <TextInput
                                label={t('Full Name *')}
                                placeholder={t('e.g. Raju Kumar')}
                                value={fullName}
                                onChangeText={setFullName}
                                autoComplete="off"
                                mode="outlined"
                                dense
                                outlineColor="#CBD5E1"
                                activeOutlineColor="#1E3A8A"
                                style={styles.modalInput}
                            />
                            <TextInput
                                label={t('Username *')}
                                placeholder={t('e.g. raju_plumber')}
                                value={username}
                                onChangeText={setUsername}
                                autoCapitalize="none"
                                autoCorrect={false}
                                autoComplete="off"
                                textContentType="none"
                                mode="outlined"
                                dense
                                outlineColor="#CBD5E1"
                                activeOutlineColor="#1E3A8A"
                                style={styles.modalInput}
                            />
                            <TextInput
                                label={t('Password *')}
                                placeholder={t('e.g. Worker@123')}
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry
                                autoComplete="new-password"
                                textContentType="newPassword"
                                mode="outlined"
                                dense
                                outlineColor="#CBD5E1"
                                activeOutlineColor="#1E3A8A"
                                style={styles.modalInput}
                            />
                            <TextInput
                                label={t('Mobile Number *')}
                                placeholder={t('e.g. 9876543210')}
                                value={mobileNumber}
                                onChangeText={setMobileNumber}
                                keyboardType="phone-pad"
                                inputMode="tel"
                                autoComplete="tel"
                                textContentType="telephoneNumber"
                                mode="outlined"
                                dense
                                outlineColor="#CBD5E1"
                                activeOutlineColor="#1E3A8A"
                                style={styles.modalInput}
                            />

                            <Text style={styles.catPickLabel}>
                                {t('Select Trade Category (assigns role: {{role}})', {
                                    role: translateIfKnown(selectedRoleObj?.role, t(selectedRoleObj?.role || 'other')),
                                })}
                            </Text>
                            <View style={styles.catGrid}>
                                {CATEGORIES.map((c) => {
                                    const active = selectedCat === c.value;
                                    return (
                                        <TouchableOpacity
                                            key={c.value}
                                            activeOpacity={0.85}
                                            style={[
                                                styles.catOption,
                                                active && { backgroundColor: c.color, borderColor: c.color },
                                            ]}
                                            onPress={() => setSelectedCat(c.value)}
                                        >
                                            <MaterialCommunityIcons
                                                name={c.icon}
                                                size={16}
                                                color={active ? '#FFFFFF' : c.color}
                                            />
                                            <Text style={[styles.catOptionText, active && { color: '#FFFFFF' }]}>
                                                {t(c.label)}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <View style={styles.switchRow}>
                                <Text style={{ fontSize: 13, fontWeight: '700', color: '#1E293B' }}>
                                    {t('Account Active')}
                                </Text>
                                <Switch value={accountActive} onValueChange={setAccountActive} color="#16A34A" />
                            </View>
                        </ScrollView>

                        <View style={styles.modalFooter}>
                            <TouchableOpacity
                                activeOpacity={0.85}
                                style={styles.modalCancelBtn}
                                onPress={() => setDialogVisible(false)}
                            >
                                <Text style={styles.modalCancelText}>{t('Cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                activeOpacity={0.9}
                                disabled={saving}
                                style={[styles.modalSubmitBtn, saving && { opacity: 0.7 }]}
                                onPress={handleRegister}
                            >
                                {saving ? (
                                    <ActivityIndicator size={16} color="#FFFFFF" />
                                ) : (
                                    <MaterialCommunityIcons name="check-circle-outline" size={18} color="#FFFFFF" />
                                )}
                                <Text style={styles.modalSubmitText}>{t('Create Worker Account')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 48 },
    innerWrap: { width: '100%', maxWidth: 920, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
    },
    heroTextCol: { flex: 1, minWidth: 210, gap: 4 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 1 },
    heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DBEAFE', lineHeight: 19 },
    heroActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    refreshBtn: {
        width: 40,
        height: 40,
        borderRadius: 11,
        backgroundColor: 'rgba(255,255,255,0.16)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    heroPrimaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 11,
    },
    heroPrimaryBtnText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },

    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flex: 1,
        minWidth: 110,
        backgroundColor: 'rgba(255,255,255,0.13)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        gap: 2,
    },
    kpiTileWarn: {
        backgroundColor: 'rgba(217,119,6,0.28)',
        borderWidth: 1,
        borderColor: 'rgba(253,230,138,0.45)',
    },
    kpiVal: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11, fontWeight: '700', color: '#DBEAFE' },
    kpiSub: { fontSize: 10.5, fontWeight: '600', color: '#93C5FD' },

    tabsShell: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 6,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    tabCard: {
        flex: 1,
        minWidth: 115,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        paddingVertical: 10,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
    },
    tabCardActive: { backgroundColor: '#1E3A8A' },
    tabCardText: { fontSize: 13, fontWeight: '700', color: '#475569', textAlign: 'center', flexShrink: 1 },
    tabCardTextActive: { color: '#FFFFFF', fontWeight: '800' },

    feedbackBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
    },
    feedbackOk: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
    feedbackErr: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    feedbackText: { flex: 1, fontSize: 13, fontWeight: '700', lineHeight: 18 },

    tabBody: { gap: 12 },

    controlsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingHorizontal: 12,
        minHeight: 44,
    },
    searchInput: { flex: 1, fontSize: 13.5, color: '#0F172A', paddingVertical: 6 },
    filterPillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    filterPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    filterPillText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF' },

    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        padding: 28,
        alignItems: 'center',
        gap: 10,
    },
    emptyIconCircle: {
        width: 64,
        height: 64,
        borderRadius: 20,
        backgroundColor: '#EFF6FF',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 2,
    },
    emptyTitle: { fontSize: 16.5, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 460, lineHeight: 19 },
    emptyTradeBadges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 },
    emptyTradePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    emptyTradeText: { fontSize: 11.5, fontWeight: '700' },
    emptyActionRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 6 },
    primaryCtaBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: '#1E3A8A',
        paddingHorizontal: 18,
        paddingVertical: 11,
        borderRadius: 11,
    },
    primaryCtaText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
    secondaryCtaBtn: {
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 11,
    },
    secondaryCtaText: { fontSize: 13, fontWeight: '700', color: '#475569' },

    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    workerCard: {
        flexGrow: 1,
        flexBasis: 320,
        minWidth: 270,
        maxWidth: '100%',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        gap: 12,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 2,
    },
    workerHeader: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 8,
    },
    workerIdentity: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1, minWidth: 170 },
    avatarCircle: { width: 44, height: 44, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
    avatarText: { fontSize: 15, fontWeight: '900' },
    workerNameCol: { flex: 1, gap: 2 },
    workerName: { fontSize: 15.5, fontWeight: '800', color: '#0F172A' },
    workerHandle: { fontSize: 12, fontWeight: '600', color: '#64748B' },
    statusPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 999,
    },
    statusPillText: { fontSize: 11, fontWeight: '800' },
    workerTagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    catBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 8,
    },
    catBadgeText: { fontSize: 11.5, fontWeight: '800' },
    phoneBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 8,
    },
    phoneBadgeText: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
    workerStatsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    workerStatTile: {
        flex: 1,
        minWidth: 78,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 6,
        alignItems: 'center',
    },
    workerStatVal: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    workerStatLbl: { fontSize: 10.5, fontWeight: '600', color: '#64748B', marginTop: 1, textAlign: 'center' },
    workerFooter: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    accountStatusLbl: { fontSize: 12.5, fontWeight: '700', color: '#475569' },

    infoBannerCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        backgroundColor: '#EFF6FF',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    infoIconBadge: {
        width: 38,
        height: 38,
        borderRadius: 11,
        backgroundColor: '#DBEAFE',
        justifyContent: 'center',
        alignItems: 'center',
    },
    infoBannerTitle: { fontSize: 14, fontWeight: '800', color: '#1E3A8A' },
    infoBannerSub: { fontSize: 12.5, color: '#1E40AF', lineHeight: 18 },

    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    sectionHeaderRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    sectionSub: { fontSize: 12.5, color: '#64748B', lineHeight: 18 },

    slaCardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    slaItemCard: {
        flexGrow: 1,
        flexBasis: 320,
        minWidth: 260,
        maxWidth: '100%',
        backgroundColor: '#F8FAFC',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    slaCardTop: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    slaTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    slaIconCircle: { width: 34, height: 34, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
    slaCatTitle: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
    slaMinutesPill: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 999,
    },
    slaMinutesText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    slaPresetsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    presetChip: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 8,
    },
    presetChipActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    presetChipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    presetChipTextActive: { color: '#FFFFFF' },
    slaInputRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    slaInput: { flex: 1, minWidth: 100, backgroundColor: '#FFFFFF' },
    saveSlaBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#1E3A8A',
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderRadius: 10,
    },
    saveSlaBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },

    slaScanCard: {
        backgroundColor: '#FFFBEB',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#FDE68A',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    slaScanLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 210 },
    slaScanIcon: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: '#FEF3C7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    slaScanTitle: { fontSize: 14.5, fontWeight: '800', color: '#92400E' },
    slaScanSub: { fontSize: 12, color: '#B45309', lineHeight: 17 },
    runSlaBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: '#D97706',
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 11,
    },
    runSlaBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },

    emptySlaBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F0FDF4',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#BBF7D0',
    },
    emptySlaText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#166534' },

    escItem: {
        backgroundColor: '#FEF2F2',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#FECACA',
        gap: 6,
    },
    escTopRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    escBadges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    escEventPill: { backgroundColor: '#FEE2E2', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    escEventText: { fontSize: 11, fontWeight: '800', color: '#991B1B' },
    escTitle: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
    escDate: { fontSize: 11, color: '#64748B', fontWeight: '600' },

    aiHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    aiHeroIcon: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#EEF2FF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    aiRunBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#4F46E5',
        borderRadius: 12,
        paddingVertical: 13,
        paddingHorizontal: 16,
    },
    aiRunBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
    aiPlaceholderCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 14,
        padding: 22,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        alignItems: 'center',
        gap: 6,
    },
    aiPlaceholderTitle: { fontSize: 15, fontWeight: '800', color: '#1E293B', textAlign: 'center' },
    aiPlaceholderSub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', maxWidth: 480, lineHeight: 18 },

    evalVerdictCard: {
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        gap: 6,
    },
    evalVerdictTop: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    evalScoreText: { fontSize: 24, fontWeight: '900' },
    evalTargetPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    evalTargetPillText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
    evalSubScore: { fontSize: 13, fontWeight: '700' },

    subHeading: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    evalCatList: { gap: 10 },
    evalCatCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    evalCatTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    evalCatLeft: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    evalCatName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    evalCatFraction: { fontSize: 12.5, fontWeight: '800', color: '#475569' },
    barTrack: { height: 8, backgroundColor: '#E2E8F0', borderRadius: 999, overflow: 'hidden' },
    barFill: { height: '100%', borderRadius: 999 },
    evalMetricsPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    metricMiniPill: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    metricMiniText: { fontSize: 11.5, fontWeight: '700', color: '#334155' },

    matrixBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    matrixTitle: { fontSize: 13, fontWeight: '800', color: '#1E293B' },
    matrixRow: { flexDirection: 'row' },
    matrixCell: {
        width: 64,
        paddingVertical: 6,
        paddingHorizontal: 4,
        textAlign: 'center',
        fontSize: 11.5,
        color: '#334155',
        borderWidth: 0.5,
        borderColor: '#E2E8F0',
    },
    matrixHeader: { fontWeight: '800', backgroundColor: '#E2E8F0', color: '#0F172A' },
    matrixRowLabel: { fontWeight: '700', textAlign: 'left', backgroundColor: '#F1F5F9', color: '#0F172A' },
    matrixDiag: { backgroundColor: '#DCFCE7', color: '#166534', fontWeight: '800' },
    matrixOffDiag: { backgroundColor: '#FEE2E2', color: '#991B1B', fontWeight: '800' },
    misLabel: { fontSize: 12, fontWeight: '800', color: '#991B1B' },
    misText: { fontSize: 12, color: '#334155' },

    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.55)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    modalCard: {
        width: '100%',
        maxWidth: 520,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#0F172A',
        shadowOpacity: 0.2,
        shadowRadius: 16,
        elevation: 8,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        padding: 16,
        backgroundColor: '#F8FAFC',
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
    },
    modalHeaderIcon: {
        width: 40,
        height: 40,
        borderRadius: 11,
        backgroundColor: '#DBEAFE',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalTitle: { fontSize: 16.5, fontWeight: '800', color: '#0F172A' },
    modalSub: { fontSize: 12, color: '#64748B', lineHeight: 17 },
    modalCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#E2E8F0',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalBody: { padding: 16, gap: 10 },
    societyBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#EFF6FF',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    societyBannerText: { fontSize: 12.5, color: '#1E3A8A', flex: 1 },
    modalErrBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 10,
        padding: 10,
    },
    modalErrText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: '#B91C1C' },
    modalInput: { backgroundColor: '#FFFFFF' },
    catPickLabel: { fontSize: 12.5, fontWeight: '800', color: '#334155', marginTop: 4 },
    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    catOption: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        backgroundColor: '#F8FAFC',
    },
    catOptionText: { fontSize: 12.5, fontWeight: '700', color: '#334155' },
    switchRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        marginTop: 4,
        backgroundColor: '#F8FAFC',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    modalFooter: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        gap: 10,
        padding: 14,
        backgroundColor: '#F8FAFC',
        borderTopWidth: 1,
        borderTopColor: '#E2E8F0',
    },
    modalCancelBtn: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
    },
    modalCancelText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    modalSubmitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: '#1E3A8A',
    },
    modalSubmitText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
