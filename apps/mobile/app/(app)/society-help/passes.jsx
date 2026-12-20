import React, { useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    TextInput,
    Modal,
    RefreshControl,
    ActivityIndicator,
    Alert,
    Share,
    Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { listMyPasses, createVisitorPass, revokePass } from '../../../src/services/society-help';
import { QrCodeDisplay } from '../../../src/components/QrCodeDisplay';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';
import { formatLocaleDateTime } from '../../../src/i18n';
import {
    validateTextField,
    validatePhoneField,
    validateDateStringField,
    validateTimeStringField,
    validateIntegerRangeField,
    cleanPhone,
    extractApiError,
} from '../../../src/utils/validation';

function formatPurpose(raw, t) {
    const val = String(raw || '').trim();
    if (!val || val.startsWith('RESIDENT_USER:')) {
        return t('Visitor Entry');
    }
    return val;
}

export default function PassesScreen() {
    const { t } = useTranslation();
    const [myPasses, setMyPasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filterTab, setFilterTab] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [copiedBanner, setCopiedBanner] = useState('');
    const [createModalVisible, setCreateModalVisible] = useState(false);
    const [visitorName, setVisitorName] = useState('');
    const [visitorPhone, setVisitorPhone] = useState('');
    const [purpose, setPurpose] = useState('');
    const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [entryTime, setEntryTime] = useState('09:00');
    const [exitTime, setExitTime] = useState('21:00');
    const [expectedPeople, setExpectedPeople] = useState('1');
    const [singleUse, setSingleUse] = useState(true);
    const [creating, setCreating] = useState(false);
    const [sharePass, setSharePass] = useState(null);

    const loadData = async () => {
        try {
            const listRes = await listMyPasses();
            setMyPasses(
                (listRes.data || []).filter((p) => {
                    const type = String(p.passType || '').toUpperCase();
                    return type !== 'FAMILY' && type !== 'RESIDENT_QR' && type !== 'SERVICE_PROVIDER';
                })
            );
        } catch {
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [])
    );

    const stats = useMemo(() => {
        const now = new Date();
        let active = 0;
        let expired = 0;
        let revoked = 0;
        let inside = 0;
        for (const p of myPasses) {
            const isAct = p.status === 'ACTIVE' && new Date(p.validUntil) > now;
            if (p.status === 'REVOKED') revoked++;
            else if (isAct) active++;
            else expired++;
            inside += Number(p.peopleCurrentlyInside ?? p.people_currently_inside ?? 0);
        }
        return { total: myPasses.length, active, expired, revoked, inside };
    }, [myPasses]);

    const filteredPasses = useMemo(() => {
        const now = new Date();
        const q = searchQuery.trim().toLowerCase();
        return myPasses.filter((p) => {
            const isAct = p.status === 'ACTIVE' && new Date(p.validUntil) > now;
            if (filterTab === 'ACTIVE' && !isAct) return false;
            if (filterTab === 'EXPIRED' && (p.status === 'REVOKED' || isAct)) return false;
            if (filterTab === 'REVOKED' && p.status !== 'REVOKED') return false;
            if (!q) return true;
            const name = String(p.visitorName || p.ownerName || '').toLowerCase();
            const purp = formatPurpose(p.purpose, t).toLowerCase();
            return name.includes(q) || purp.includes(q);
        });
    }, [myPasses, filterTab, searchQuery, t]);

    const handleCreatePass = async () => {
        const nameErr = validateTextField(visitorName, { required: true, label: 'Visitor name', min: 2, max: 120 });
        if (nameErr) {
            Alert.alert(t('Invalid Visitor Name'), t(nameErr));
            return;
        }
        const phoneErr = validatePhoneField(visitorPhone, { required: false, label: 'Visitor phone' });
        if (phoneErr) {
            Alert.alert(t('Invalid Phone'), t(phoneErr));
            return;
        }
        const dateErr = validateDateStringField(visitDate, { required: true, label: 'Visit date', disallowPast: true });
        if (dateErr) {
            Alert.alert(t('Invalid Date'), t(dateErr));
            return;
        }
        const entryErr = validateTimeStringField(entryTime, { required: true, label: 'Entry time' });
        if (entryErr) {
            Alert.alert(t('Invalid Entry Time'), t(entryErr));
            return;
        }
        const exitErr = validateTimeStringField(exitTime, { required: true, label: 'Exit time' });
        if (exitErr) {
            Alert.alert(t('Invalid Exit Time'), t(exitErr));
            return;
        }
        const peopleErr = validateIntegerRangeField(expectedPeople, { required: true, label: 'Expected people', min: 1, max: 50 });
        if (peopleErr) {
            Alert.alert(t('Invalid People Count'), t(peopleErr));
            return;
        }
        const validFromDate = new Date(`${visitDate.trim()}T${entryTime.trim()}:00`);
        const validUntilDate = new Date(`${visitDate.trim()}T${exitTime.trim()}:00`);
        if (Number.isNaN(validFromDate.getTime()) || Number.isNaN(validUntilDate.getTime()) || validUntilDate <= validFromDate) {
            Alert.alert(t('Invalid Time Window'), t('Permitted exit time must be later than entry time on the selected date.'));
            return;
        }
        try {
            setCreating(true);
            const cleanedPhone = cleanPhone(visitorPhone);
            const res = await createVisitorPass({
                visitorName: visitorName.trim(),
                visitorPhone: cleanedPhone || undefined,
                purpose: purpose.trim() || undefined,
                expectedPeople: parseInt(expectedPeople, 10),
                visitDate: visitDate.trim(),
                entryTime: entryTime.trim(),
                exitTime: exitTime.trim(),
                validFrom: validFromDate.toISOString(),
                validUntil: validUntilDate.toISOString(),
                singleUse,
            });
            setCreateModalVisible(false);
            setVisitorName('');
            setVisitorPhone('');
            setPurpose('');
            setExpectedPeople('1');
            setSharePass(res.data);
            loadData();
        } catch (err) {
            const { message } = extractApiError(err, t('Could not create visitor pass.'));
            Alert.alert(t('Failed'), message);
        } finally {
            setCreating(false);
        }
    };

    const handleRevokePass = async (pass) => {
        const doRevoke = async () => {
            try {
                await revokePass(pass._id, 'Host cancelled');
                loadData();
            } catch (err) {
                Alert.alert(t('Error'), err.response?.data?.error || t('Failed to revoke pass.'));
            }
        };
        if (Platform.OS === 'web') {
            await doRevoke();
            return;
        }
        const name = pass.visitorName || pass.ownerName;
        Alert.alert(
            t('Revoke Pass'),
            t(
                "Are you sure you want to revoke the pass for {{name}}? Visitors won't be able to enter using this pass.",
                { name }
            ),
            [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Revoke'), style: 'destructive', onPress: doRevoke },
            ]
        );
    };

    const getShareableUrl = (code) => {
        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
            return `${window.location.origin}/visitor-pass/${code}`;
        }
        return `https://onesociety.local/visitor-pass/${code}`;
    };

    const handleShareVisitorPass = async (pass) => {
        const url = getShareableUrl(pass.passCode);
        const msg = t('OneSociety Visitor Pass for {{name}} ({{code}}): {{url}}', {
            name: pass.visitorName || t('Guest'),
            code: pass.passCode,
            url,
        });
        let copied = false;
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            try {
                await navigator.clipboard.writeText(url);
                copied = true;
            } catch {
            }
        }
        if (Platform.OS !== 'web') {
            try {
                await Share.share({ message: msg, url });
                return;
            } catch {
            }
        }
        if (copied) {
            setCopiedBanner(url);
            setTimeout(() => setCopiedBanner(''), 3000);
        } else if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.prompt('Copy visitor pass link:', url);
        } else {
            Alert.alert(
                t('Link Copied & Dispatched'),
                t('Visitor pass link copied: {{url}}\nSent mock WhatsApp notification to visitor.', { url })
            );
        }
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => {
                        setRefreshing(true);
                        loadData();
                    }}
                    colors={['#1E3A8A']}
                />
            }
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroIconWrap}>
                            <MaterialCommunityIcons name="qrcode-scan" size={24} color="#FFFFFF" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.heroEyebrow}>{t('SOCIETY HELP • VISITOR ACCESS')}</Text>
                            <Text style={styles.heroTitle}>{t('Visitor Passes & QR')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Create gate QR passes for your guests and track entry/exit activity.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.createBtn}
                            activeOpacity={0.85}
                            onPress={() => setCreateModalVisible(true)}
                        >
                            <MaterialCommunityIcons name="plus" size={18} color="#1E3A8A" />
                            <Text style={styles.createBtnText}>{t('Create Visitor Pass')}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.statsRow}>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{stats.total}</Text>
                            <Text style={styles.statLabel}>{t('Total Passes')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{stats.active}</Text>
                            <Text style={styles.statLabel}>{t('Active Now')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{stats.inside}</Text>
                            <Text style={styles.statLabel}>{t('Visitors Inside')}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.controlsCard}>
                    <View style={styles.searchWrap}>
                        <MaterialCommunityIcons name="magnify" size={19} color="#64748B" />
                        <TextInput
                            style={styles.searchInput}
                            placeholder={t('Search visitor name or purpose...')}
                            placeholderTextColor="#94A3B8"
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />
                        {searchQuery ? (
                            <TouchableOpacity onPress={() => setSearchQuery('')}>
                                <MaterialCommunityIcons name="close-circle" size={18} color="#94A3B8" />
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    <View style={styles.filterPillsRow}>
                        {[
                            { key: 'ALL', label: `${t('All')} (${stats.total})` },
                            { key: 'ACTIVE', label: `${t('Active')} (${stats.active})` },
                            { key: 'EXPIRED', label: `${t('Expired')} (${stats.expired})` },
                            { key: 'REVOKED', label: `${t('Revoked')} (${stats.revoked})` },
                        ].map((tab) => {
                            const active = filterTab === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    style={[styles.filterPill, active && styles.filterPillActive]}
                                    onPress={() => setFilterTab(tab.key)}
                                >
                                    <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                                        {tab.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                {loading ? (
                    <View style={styles.loadingBox}>
                        <ActivityIndicator size="large" color="#1E3A8A" />
                    </View>
                ) : filteredPasses.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <View style={styles.emptyIconWrap}>
                            <MaterialCommunityIcons name="account-clock-outline" size={32} color="#64748B" />
                        </View>
                        <Text style={styles.emptyTitle}>
                            {myPasses.length === 0 ? t('No visitor passes generated yet') : t('No matching visitor passes')}
                        </Text>
                        <Text style={styles.emptySub}>
                            {myPasses.length === 0
                                ? t('Tap Create Visitor Pass above to invite guests with a shareable QR link.')
                                : t('Try clearing your search or switching status filters.')}
                        </Text>
                    </View>
                ) : (
                    <View style={{ gap: 12 }}>
                        {filteredPasses.map((p) => {
                            const isActive = p.status === 'ACTIVE' && new Date(p.validUntil) > new Date();
                            const expectedCount = p.expectedPeople ?? p.expected_people ?? 1;
                            const enteredCount = p.peopleEnteredTotal ?? p.people_entered_total ?? 0;
                            const exitedCount = p.peopleExitedTotal ?? p.people_exited_total ?? 0;
                            const insideCount = p.peopleCurrentlyInside ?? p.people_currently_inside ?? 0;
                            const visitorLabel = p.visitorName || p.ownerName || t('Guest');
                            const initial = visitorLabel.charAt(0).toUpperCase() || 'V';
                            const accent = p.status === 'REVOKED' ? '#DC2626' : isActive ? '#15803D' : '#94A3B8';

                            return (
                                <View key={p._id} style={[styles.passCard, { borderLeftColor: accent }]}>
                                    <View style={styles.passTop}>
                                        <View style={styles.avatarCircle}>
                                            <Text style={styles.avatarText}>{initial}</Text>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <TranslatedText style={styles.passName}>{visitorLabel}</TranslatedText>
                                            <Text style={styles.passPurpose}>
                                                {formatPurpose(p.purpose, t)} • {expectedCount}{' '}
                                                {expectedCount > 1 ? t('Persons') : t('Person')}
                                            </Text>
                                        </View>
                                        <View
                                            style={[
                                                styles.statusPill,
                                                p.status === 'REVOKED'
                                                    ? styles.pillRevoked
                                                    : isActive
                                                      ? styles.pillActive
                                                      : styles.pillExpired,
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.statusPillText,
                                                    p.status === 'REVOKED'
                                                        ? { color: '#DC2626' }
                                                        : isActive
                                                          ? { color: '#15803D' }
                                                          : { color: '#64748B' },
                                                ]}
                                            >
                                                {p.status === 'REVOKED'
                                                    ? t('REVOKED')
                                                    : isActive
                                                      ? t('ACTIVE')
                                                      : t('EXPIRED')}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.metricsRow}>
                                        <View style={styles.metricTile}>
                                            <Text style={styles.metricVal}>{enteredCount}</Text>
                                            <Text style={styles.metricLbl}>{t('Entered')}</Text>
                                        </View>
                                        <View style={styles.metricTile}>
                                            <Text style={styles.metricVal}>{exitedCount}</Text>
                                            <Text style={styles.metricLbl}>{t('Exited')}</Text>
                                        </View>
                                        <View
                                            style={[
                                                styles.metricTile,
                                                insideCount > 0 && { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.metricVal,
                                                    { color: insideCount > 0 ? '#15803D' : '#0F172A' },
                                                ]}
                                            >
                                                {insideCount}
                                            </Text>
                                            <Text style={styles.metricLbl}>{t('Inside Now')}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.validRow}>
                                        <MaterialCommunityIcons name="calendar-clock" size={14} color="#64748B" />
                                        <Text style={styles.validText}>
                                            {p.validFrom
                                                ? `${formatLocaleDateTime(p.validFrom)} → ${formatLocaleDateTime(p.validUntil)}`
                                                : `${t('Valid till')}: ${formatLocaleDateTime(p.validUntil)}`}
                                            {p.singleUse ? ` • ${t('Single-Use')}` : ''}
                                        </Text>
                                    </View>

                                    <View style={styles.passActions}>
                                        <TouchableOpacity style={styles.shareBtn} onPress={() => setSharePass(p)}>
                                            <MaterialCommunityIcons name="qrcode" size={16} color="#1E3A8A" />
                                            <Text style={styles.shareBtnText}>{t('Copy Link / View QR')}</Text>
                                        </TouchableOpacity>

                                        {p.status === 'ACTIVE' ? (
                                            <TouchableOpacity style={styles.revokeBtn} onPress={() => handleRevokePass(p)}>
                                                <MaterialCommunityIcons name="cancel" size={16} color="#DC2626" />
                                                <Text style={styles.revokeBtnText}>{t('Revoke')}</Text>
                                            </TouchableOpacity>
                                        ) : null}
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                )}
            </View>

            <Modal visible={createModalVisible} transparent animationType="fade" onRequestClose={() => setCreateModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalHeaderLeft}>
                                <View style={styles.modalIconBadge}>
                                    <MaterialCommunityIcons name="ticket-account" size={20} color="#1E3A8A" />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.modalTitle}>{t('Create Visitor Pass')}</Text>
                                    <Text style={styles.modalSub}>
                                        {t('Generate a gate QR code and shareable link for your visitor')}
                                    </Text>
                                </View>
                            </View>
                            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setCreateModalVisible(false)}>
                                <MaterialCommunityIcons name="close" size={20} color="#475569" />
                            </TouchableOpacity>
                        </View>

                        <View style={{ gap: 12 }}>
                            <View>
                                <Text style={styles.inputLabel}>{t('Visitor Name *')}</Text>
                                <View style={styles.inputWrap}>
                                    <MaterialCommunityIcons name="account-outline" size={18} color="#64748B" />
                                    <TextInput
                                        style={styles.inputField}
                                        placeholder={t('e.g. Rahul Sharma')}
                                        placeholderTextColor="#94A3B8"
                                        value={visitorName}
                                        onChangeText={setVisitorName}
                                    />
                                </View>
                            </View>

                            <View>
                                <Text style={styles.inputLabel}>{t('Visitor Phone (Optional)')}</Text>
                                <View style={styles.inputWrap}>
                                    <MaterialCommunityIcons name="phone-outline" size={18} color="#64748B" />
                                    <TextInput
                                        style={styles.inputField}
                                        placeholder="98XXXXXXXX"
                                        placeholderTextColor="#94A3B8"
                                        keyboardType="phone-pad"
                                        value={visitorPhone}
                                        onChangeText={setVisitorPhone}
                                    />
                                </View>
                            </View>

                            <View>
                                <Text style={styles.inputLabel}>{t('Purpose of Visit')}</Text>
                                <View style={styles.inputWrap}>
                                    <MaterialCommunityIcons name="clipboard-text-outline" size={18} color="#64748B" />
                                    <TextInput
                                        style={styles.inputField}
                                        placeholder={t('e.g. Family visit, repair work...')}
                                        placeholderTextColor="#94A3B8"
                                        value={purpose}
                                        onChangeText={setPurpose}
                                    />
                                </View>
                            </View>

                            <View style={{ flexDirection: 'row', gap: 10 }}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>{t('Visit Date (YYYY-MM-DD) *')}</Text>
                                    <View style={styles.inputWrap}>
                                        <MaterialCommunityIcons name="calendar" size={18} color="#64748B" />
                                        <TextInput
                                            style={styles.inputField}
                                            placeholder="2026-12-18"
                                            placeholderTextColor="#94A3B8"
                                            value={visitDate}
                                            onChangeText={setVisitDate}
                                        />
                                    </View>
                                </View>
                                <View style={{ flex: 0.7 }}>
                                    <Text style={styles.inputLabel}>{t('Guests')}</Text>
                                    <View style={styles.inputWrap}>
                                        <MaterialCommunityIcons name="account-group-outline" size={18} color="#64748B" />
                                        <TextInput
                                            style={styles.inputField}
                                            keyboardType="number-pad"
                                            value={expectedPeople}
                                            onChangeText={setExpectedPeople}
                                        />
                                    </View>
                                </View>
                            </View>

                            <View style={{ flexDirection: 'row', gap: 10 }}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>{t('Entry Time (HH:MM) *')}</Text>
                                    <View style={styles.inputWrap}>
                                        <MaterialCommunityIcons name="clock-start" size={18} color="#64748B" />
                                        <TextInput
                                            style={styles.inputField}
                                            placeholder="09:00"
                                            placeholderTextColor="#94A3B8"
                                            value={entryTime}
                                            onChangeText={setEntryTime}
                                        />
                                    </View>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>{t('Exit Time (HH:MM) *')}</Text>
                                    <View style={styles.inputWrap}>
                                        <MaterialCommunityIcons name="clock-end" size={18} color="#64748B" />
                                        <TextInput
                                            style={styles.inputField}
                                            placeholder="21:00"
                                            placeholderTextColor="#94A3B8"
                                            value={exitTime}
                                            onChangeText={setExitTime}
                                        />
                                    </View>
                                </View>
                            </View>

                            <TouchableOpacity
                                style={[styles.dayChip, singleUse && styles.dayChipActive, { flexDirection: 'row', justifyContent: 'center', gap: 8 }]}
                                onPress={() => setSingleUse((v) => !v)}
                            >
                                <MaterialCommunityIcons
                                    name={singleUse ? 'checkbox-marked' : 'checkbox-blank-outline'}
                                    size={18}
                                    color={singleUse ? '#FFFFFF' : '#475569'}
                                />
                                <Text style={[styles.dayChipText, singleUse && styles.dayChipTextActive]}>
                                    {t('Single-Use QR Pass (Retires After 1 Entry)')}
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.submitCreateBtn, creating && { opacity: 0.7 }]}
                                onPress={handleCreatePass}
                                disabled={creating}
                            >
                                {creating ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <>
                                        <MaterialCommunityIcons name="qrcode-plus" size={18} color="#FFFFFF" />
                                        <Text style={styles.submitCreateText}>{t('Generate Pass & Share Link')}</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal visible={!!sharePass} transparent animationType="fade" onRequestClose={() => setSharePass(null)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { alignItems: 'center' }]}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>{t('Share Visitor Pass')}</Text>
                            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setSharePass(null)}>
                                <MaterialCommunityIcons name="close" size={20} color="#475569" />
                            </TouchableOpacity>
                        </View>

                        {sharePass ? (
                            <>
                                <Text style={styles.shareSubtitle}>
                                    {`${t('For')} ${sharePass.visitorName || sharePass.ownerName || t('Visitor')} • ${t('Valid for')} ${sharePass.expectedPeople ?? sharePass.expected_people ?? 1} ${t('person(s)')}`}
                                </Text>

                                <QrCodeDisplay
                                    code={sharePass.qrPayload || sharePass.passCode}
                                    size={165}
                                    label={sharePass.passCode}
                                    sublabel={t('Visitor can show this QR code directly at the security gate')}
                                />

                                <View style={styles.linkBox}>
                                    <Text style={styles.linkLabel}>{t('Shareable Pass Link')}</Text>
                                    <Text style={styles.linkText} numberOfLines={1}>
                                        {getShareableUrl(sharePass.passCode)}
                                    </Text>
                                </View>

                                {copiedBanner ? (
                                    <Text style={styles.copiedText}>{t('✓ Link copied to clipboard!')}</Text>
                                ) : null}

                                <TouchableOpacity
                                    style={styles.whatsappBtn}
                                    onPress={() => handleShareVisitorPass(sharePass)}
                                >
                                    <MaterialCommunityIcons name="content-copy" size={18} color="#FFFFFF" />
                                    <Text style={styles.whatsappBtnText}>{t('Copy Pass Link')}</Text>
                                </TouchableOpacity>
                            </>
                        ) : null}
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        gap: 14,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
    heroIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 1 },
    heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 2, lineHeight: 18 },
    createBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 11,
        gap: 5,
    },
    createBtnText: { color: '#1E3A8A', fontWeight: '800', fontSize: 13 },

    statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    statTile: {
        flex: 1,
        minWidth: 100,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    statValue: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    statLabel: { fontSize: 12, fontWeight: '600', color: '#DBEAFE', marginTop: 2 },

    controlsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 12,
        gap: 8,
        height: 42,
    },
    searchInput: { flex: 1, fontSize: 14, color: '#0F172A' },
    filterPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    filterPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF' },

    loadingBox: { paddingVertical: 40, alignItems: 'center' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    emptyIconWrap: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 380 },

    passCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        gap: 12,
    },
    passTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatarCircle: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#1E3A8A',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
    passName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    passPurpose: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 2 },
    statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    pillActive: { backgroundColor: '#DCFCE7' },
    pillExpired: { backgroundColor: '#F1F5F9' },
    pillRevoked: { backgroundColor: '#FEE2E2' },
    statusPillText: { fontSize: 11, fontWeight: '800' },

    metricsRow: { flexDirection: 'row', gap: 10 },
    metricTile: {
        flex: 1,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        alignItems: 'center',
    },
    metricVal: { fontSize: 16, fontWeight: '900', color: '#0F172A' },
    metricLbl: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 1 },

    validRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    validText: { fontSize: 12, fontWeight: '600', color: '#64748B' },

    passActions: { flexDirection: 'row', gap: 10 },
    shareBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderRadius: 10,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    shareBtnText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
    revokeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        backgroundColor: '#FEF2F2',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    revokeBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },

    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.55)',
        justifyContent: 'center',
        padding: 16,
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
        maxWidth: 480,
        width: '100%',
        alignSelf: 'center',
        maxHeight: '90%',
    },
    modalHeader: {
        width: '100%',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
        gap: 10,
    },
    modalHeaderLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    modalIconBadge: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    modalSub: { fontSize: 12, color: '#64748B', marginTop: 1 },
    modalCloseBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    inputLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 5 },
    inputWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        paddingHorizontal: 12,
        minHeight: 44,
    },
    inputField: { flex: 1, fontSize: 14, color: '#0F172A', paddingVertical: 8 },
    chipRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
    dayChip: {
        flex: 1,
        paddingVertical: 9,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    dayChipActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    dayChipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    dayChipTextActive: { color: '#FFFFFF' },
    submitCreateBtn: {
        flexDirection: 'row',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 6,
    },
    submitCreateText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    shareSubtitle: { fontSize: 13, color: '#64748B', marginBottom: 10, textAlign: 'center' },
    linkBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        padding: 10,
        width: '100%',
        marginVertical: 12,
    },
    linkLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
    linkText: { fontSize: 12, color: '#1E40AF', fontFamily: 'monospace', marginTop: 2 },
    copiedText: { color: '#15803D', fontWeight: '700', fontSize: 13, marginBottom: 8 },
    whatsappBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#15803D',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 20,
        width: '100%',
    },
    whatsappBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
