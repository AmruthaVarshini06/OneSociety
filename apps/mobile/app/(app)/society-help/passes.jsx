import React, { useState, useCallback } from 'react';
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

export default function PassesScreen() {
    const { t } = useTranslation();
    const [myPasses, setMyPasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [copiedBanner, setCopiedBanner] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [createModalVisible, setCreateModalVisible] = useState(false);
    const [visitorName, setVisitorName] = useState('');
    const [visitorPhone, setVisitorPhone] = useState('');
    const [purpose, setPurpose] = useState('');
    const [expectedPeople, setExpectedPeople] = useState(1);
    const [validDays, setValidDays] = useState(1);
    const [creating, setCreating] = useState(false);
    const [sharePass, setSharePass] = useState(null);

    const loadData = async () => {
        try {
            const listRes = await listMyPasses();
            setMyPasses(
                (listRes.data || []).filter(
                    (p) =>
                        p.passType !== 'FAMILY' &&
                        !String(p.purpose || '').startsWith('RESIDENT_USER') &&
                        !String(p.ownerName || '').startsWith('RESIDENT_USER')
                )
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

    const handleCreatePass = async () => {
        if (!visitorName.trim()) {
            Alert.alert(t('Required'), t('Please enter visitor name.'));
            return;
        }
        try {
            setCreating(true);
            const validUntil = new Date(Date.now() + validDays * 24 * 60 * 60 * 1000).toISOString();
            const res = await createVisitorPass({
                visitorName: visitorName.trim(),
                visitorPhone: visitorPhone.trim() || undefined,
                purpose: purpose.trim() || undefined,
                expectedPeople,
                validUntil,
            });
            setCreateModalVisible(false);
            setVisitorName('');
            setVisitorPhone('');
            setPurpose('');
            setExpectedPeople(1);
            setSharePass(res.data);
            loadData();
        } catch (err) {
            Alert.alert(t('Failed'), err.response?.data?.error || t('Could not create visitor pass.'));
        } finally {
            setCreating(false);
        }
    };

    const handleRevokePass = (pass) => {
        const name = pass.visitorName || pass.ownerName;
        const msg = t(
            "Are you sure you want to revoke the pass for {{name}}? Visitors won't be able to enter using this pass.",
            { name }
        );
        const executeRevoke = async () => {
            try {
                await revokePass(pass._id || pass.id, 'Host cancelled');
                Alert.alert(t('Revoked'), t('Pass has been revoked.'));
                loadData();
            } catch (err) {
                Alert.alert(t('Error'), err.response?.data?.error || t('Failed to revoke pass.'));
            }
        };
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            if (window.confirm(msg)) executeRevoke();
            return;
        }
        Alert.alert(t('Revoke Pass'), msg, [
            { text: t('Cancel'), style: 'cancel' },
            { text: t('Revoke'), style: 'destructive', onPress: executeRevoke },
        ]);
    };

    const getShareableUrl = (code) => {
        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
            return `${window.location.origin}/visitor-pass/${code}`;
        }
        return `https://onesociety.local/visitor-pass/${code}`;
    };

    const handleShareVisitorPass = async (pass) => {
        const url = getShareableUrl(pass.passCode);
        const msg = `OneSociety Visitor Pass for ${pass.visitorName || 'Guest'} (${pass.passCode}): ${url}`;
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
            Alert.alert(t('Link Copied'), t('Visitor pass link copied: {{url}}', { url }));
        }
    };

    const activePasses = myPasses.filter((p) => p.status === 'ACTIVE');
    const guestsInsideTotal = myPasses.reduce(
        (acc, p) => acc + (p.peopleCurrentlyInside ?? p.people_currently_inside ?? 0),
        0
    );

    const filteredPasses = myPasses.filter((p) => {
        if (statusFilter === 'ACTIVE' && p.status !== 'ACTIVE') return false;
        if (statusFilter === 'INACTIVE' && p.status === 'ACTIVE') return false;
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return (
            String(p.visitorName || p.ownerName || '').toLowerCase().includes(q) ||
            String(p.purpose || '').toLowerCase().includes(q)
        );
    });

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
                        <View style={styles.heroTextCol}>
                            <Text style={styles.heroEyebrow}>{t('GATE & VISITORS • GUEST ACCESS')}</Text>
                            <Text style={styles.heroTitle}>{t('Visitor Passes & QR')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Create temporary QR passes for guests and deliveries, share invite links, and track gate entry.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.createHeroBtn}
                            activeOpacity={0.85}
                            onPress={() => setCreateModalVisible(true)}
                        >
                            <MaterialCommunityIcons name="plus" size={17} color="#1E3A8A" />
                            <Text style={styles.createHeroBtnText}>{t('Create Visitor Pass')}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.statsGrid}>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{myPasses.length}</Text>
                            <Text style={styles.statLabel}>{t('Total Passes')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{activePasses.length}</Text>
                            <Text style={styles.statLabel}>{t('Active Passes')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{guestsInsideTotal}</Text>
                            <Text style={styles.statLabel}>{t('Guests Inside')}</Text>
                        </View>
                    </View>
                </View>

                {myPasses.length > 0 ? (
                    <View style={styles.filterPanel}>
                        <View style={styles.searchBox}>
                            <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
                            <TextInput
                                style={styles.searchInput}
                                placeholder={t('Search by visitor name or purpose...')}
                                placeholderTextColor="#94A3B8"
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                            />
                            {searchQuery.length > 0 ? (
                                <TouchableOpacity onPress={() => setSearchQuery('')}>
                                    <MaterialCommunityIcons name="close-circle" size={17} color="#94A3B8" />
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        <View style={styles.filterPillsRow}>
                            {[
                                { key: 'ALL', label: t('All ({{count}})', { count: myPasses.length }) },
                                { key: 'ACTIVE', label: t('Active ({{count}})', { count: activePasses.length }) },
                                { key: 'INACTIVE', label: t('Expired / Revoked') },
                            ].map((pill) => {
                                const active = statusFilter === pill.key;
                                return (
                                    <TouchableOpacity
                                        key={pill.key}
                                        style={[styles.filterPill, active && styles.filterPillActive]}
                                        onPress={() => setStatusFilter(pill.key)}
                                    >
                                        <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                                            {pill.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                ) : null}

                {loading ? (
                    <View style={styles.emptyCard}>
                        <ActivityIndicator size="large" color="#1E3A8A" />
                    </View>
                ) : filteredPasses.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <View style={styles.emptyIconWrap}>
                            <MaterialCommunityIcons name="qrcode-plus" size={32} color="#1E3A8A" />
                        </View>
                        <Text style={styles.emptyTitle}>
                            {myPasses.length === 0 ? t('No Visitor Passes Yet') : t('No Matching Passes')}
                        </Text>
                        <Text style={styles.emptyText}>
                            {myPasses.length === 0
                                ? t('Create a visitor pass to share a QR code and gate link with your guests.')
                                : t('Try clearing your search or switching filter tabs.')}
                        </Text>
                        {myPasses.length === 0 ? (
                            <TouchableOpacity
                                style={styles.emptyActionBtn}
                                activeOpacity={0.85}
                                onPress={() => setCreateModalVisible(true)}
                            >
                                <MaterialCommunityIcons name="plus" size={17} color="#FFFFFF" />
                                <Text style={styles.emptyActionText}>{t('Create Visitor Pass')}</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : (
                    <View style={styles.cardsGrid}>
                        {filteredPasses.map((p) => {
                            const pid = p._id || p.id;
                            const isActive = p.status === 'ACTIVE';
                            const enteredCount = p.peopleEnteredTotal ?? p.people_entered_total ?? 0;
                            const exitedCount = p.peopleExitedTotal ?? p.people_exited_total ?? 0;
                            const insideCount = p.peopleCurrentlyInside ?? p.people_currently_inside ?? 0;
                            const personsCount = p.expectedPeople ?? p.expected_people ?? 1;

                            return (
                                <View
                                    key={pid}
                                    style={[
                                        styles.passCard,
                                        { borderLeftColor: isActive ? '#16A34A' : '#94A3B8' },
                                    ]}
                                >
                                    <View style={styles.passHeader}>
                                        <View style={styles.visitorIdentity}>
                                            <View
                                                style={[
                                                    styles.avatarCircle,
                                                    { backgroundColor: isActive ? '#DCFCE7' : '#F1F5F9' },
                                                ]}
                                            >
                                                <MaterialCommunityIcons
                                                    name="account-check-outline"
                                                    size={20}
                                                    color={isActive ? '#15803D' : '#64748B'}
                                                />
                                            </View>
                                            <View style={styles.visitorTitleCol}>
                                                <Text style={styles.passName} numberOfLines={1}>
                                                    {p.visitorName || p.ownerName}
                                                </Text>
                                                <Text style={styles.passMeta} numberOfLines={1}>
                                                    {p.purpose || t('Guest Visit')} • {personsCount}{' '}
                                                    {personsCount > 1 ? t('Persons') : t('Person')}
                                                </Text>
                                            </View>
                                        </View>
                                        <View
                                            style={[
                                                styles.statusBadge,
                                                { backgroundColor: isActive ? '#DCFCE7' : '#F1F5F9' },
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.statusText,
                                                    { color: isActive ? '#15803D' : '#64748B' },
                                                ]}
                                            >
                                                {p.status}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.miniStatsRow}>
                                        <View style={styles.miniStat}>
                                            <Text style={styles.miniStatVal}>{enteredCount}</Text>
                                            <Text style={styles.miniStatLabel}>{t('Entered')}</Text>
                                        </View>
                                        <View style={styles.miniStat}>
                                            <Text style={styles.miniStatVal}>{exitedCount}</Text>
                                            <Text style={styles.miniStatLabel}>{t('Exited')}</Text>
                                        </View>
                                        <View style={[styles.miniStat, insideCount > 0 && styles.miniStatHighlight]}>
                                            <Text style={[styles.miniStatVal, insideCount > 0 && { color: '#15803D' }]}>
                                                {insideCount}
                                            </Text>
                                            <Text style={styles.miniStatLabel}>{t('Inside')}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.validRow}>
                                        <MaterialCommunityIcons name="clock-outline" size={14} color="#64748B" />
                                        <Text style={styles.validText}>
                                            {t('Valid till')}:{' '}
                                            {new Date(p.validUntil).toLocaleDateString([], {
                                                month: 'short',
                                                day: 'numeric',
                                                hour: '2-digit',
                                                minute: '2-digit',
                                            })}
                                        </Text>
                                    </View>

                                    <View style={styles.passActions}>
                                        <TouchableOpacity
                                            style={styles.shareBtn}
                                            activeOpacity={0.85}
                                            onPress={() => setSharePass(p)}
                                        >
                                            <MaterialCommunityIcons name="share-variant" size={16} color="#1E3A8A" />
                                            <Text style={styles.shareBtnText}>{t('Share Link / QR')}</Text>
                                        </TouchableOpacity>

                                        {isActive ? (
                                            <TouchableOpacity
                                                style={styles.revokeBtn}
                                                activeOpacity={0.85}
                                                onPress={() => handleRevokePass(p)}
                                            >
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

                <Modal visible={createModalVisible} transparent animationType="fade" onRequestClose={() => setCreateModalVisible(false)}>
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalContent}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>{t('Create Visitor Pass')}</Text>
                                <TouchableOpacity onPress={() => setCreateModalVisible(false)}>
                                    <MaterialCommunityIcons name="close" size={22} color="#64748B" />
                                </TouchableOpacity>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>{t('Visitor Name *')}</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder={t('e.g. Rahul Sharma')}
                                    placeholderTextColor="#94A3B8"
                                    value={visitorName}
                                    onChangeText={setVisitorName}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>{t('Visitor Mobile (Optional)')}</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder={t('10-digit number')}
                                    placeholderTextColor="#94A3B8"
                                    keyboardType="phone-pad"
                                    value={visitorPhone}
                                    onChangeText={setVisitorPhone}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>{t('Purpose of Visit')}</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder={t('e.g. Dinner, Family gathering')}
                                    placeholderTextColor="#94A3B8"
                                    value={purpose}
                                    onChangeText={setPurpose}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>{t('Expected Number of People')}</Text>
                                <View style={styles.counterWrap}>
                                    <TouchableOpacity
                                        style={styles.cBtn}
                                        onPress={() => setExpectedPeople((p) => Math.max(1, p - 1))}
                                    >
                                        <MaterialCommunityIcons name="minus" size={18} color="#1E3A8A" />
                                    </TouchableOpacity>
                                    <Text style={styles.cVal}>{expectedPeople}</Text>
                                    <TouchableOpacity
                                        style={styles.cBtn}
                                        onPress={() => setExpectedPeople((p) => p + 1)}
                                    >
                                        <MaterialCommunityIcons name="plus" size={18} color="#1E3A8A" />
                                    </TouchableOpacity>
                                </View>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>{t('Validity Duration')}</Text>
                                <View style={styles.chipRow}>
                                    {[
                                        { label: t('24 Hours (1 Day)'), days: 1 },
                                        { label: t('3 Days'), days: 3 },
                                        { label: t('7 Days'), days: 7 },
                                    ].map((item) => (
                                        <TouchableOpacity
                                            key={item.days}
                                            style={[styles.dayChip, validDays === item.days && styles.dayChipActive]}
                                            onPress={() => setValidDays(item.days)}
                                        >
                                            <Text
                                                style={[
                                                    styles.dayChipText,
                                                    validDays === item.days && styles.dayChipTextActive,
                                                ]}
                                            >
                                                {item.label}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>

                            <TouchableOpacity
                                style={[styles.submitCreateBtn, creating && { opacity: 0.65 }]}
                                onPress={handleCreatePass}
                                disabled={creating}
                            >
                                {creating ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.submitCreateText}>{t('Generate Pass & Share Link')}</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>

                <Modal visible={!!sharePass} transparent animationType="fade" onRequestClose={() => setSharePass(null)}>
                    <View style={styles.modalOverlay}>
                        <View style={[styles.modalContent, { alignItems: 'center' }]}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>{t('Share Visitor Pass')}</Text>
                                <TouchableOpacity onPress={() => setSharePass(null)}>
                                    <MaterialCommunityIcons name="close" size={22} color="#64748B" />
                                </TouchableOpacity>
                            </View>

                            {sharePass ? (
                                <>
                                    <Text style={styles.shareSubtitle}>
                                        {t('For {{visitorName}} • Valid for {{count}} person(s)', {
                                            visitorName: sharePass.visitorName,
                                            count: sharePass.expectedPeople ?? sharePass.expected_people ?? 1,
                                        })}
                                    </Text>

                                    <QrCodeDisplay
                                        code={sharePass.passCode}
                                        size={160}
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
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 60 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#1E3A8A',
        shadowOpacity: 0.16,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' },
    heroTextCol: { flex: 1, minWidth: 220 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 0.8, marginBottom: 4 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginBottom: 4 },
    heroSub: { fontSize: 13, color: '#DBEAFE', lineHeight: 19 },
    createHeroBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
    },
    createHeroBtnText: { fontSize: 12, fontWeight: '800', color: '#1E3A8A' },

    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    statTile: {
        flex: 1,
        minWidth: 140,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 11,
        paddingHorizontal: 14,
    },
    statValue: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    statLabel: { fontSize: 11, fontWeight: '600', color: '#DBEAFE', marginTop: 2 },

    filterPanel: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    searchInput: { flex: 1, fontSize: 13, color: '#0F172A', paddingVertical: 2 },
    filterPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterPillActive: { backgroundColor: '#EFF6FF', borderColor: '#1E3A8A' },
    filterPillText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    filterPillTextActive: { color: '#1E3A8A', fontWeight: '700' },

    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyIconWrap: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#EFF6FF',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    emptyText: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 420 },
    emptyActionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#1E3A8A',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
        marginTop: 6,
    },
    emptyActionText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    passCard: {
        flexGrow: 1,
        flexBasis: 360,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        gap: 12,
    },
    passHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    visitorIdentity: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 },
    avatarCircle: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    visitorTitleCol: { flex: 1, gap: 2 },
    passName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    passMeta: { fontSize: 12, color: '#64748B' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusText: { fontSize: 11, fontWeight: '800' },

    miniStatsRow: { flexDirection: 'row', gap: 8 },
    miniStat: {
        flex: 1,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 10,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    miniStatHighlight: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
    miniStatVal: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    miniStatLabel: { fontSize: 10, fontWeight: '600', color: '#64748B', marginTop: 1 },

    validRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    validText: { fontSize: 12, color: '#64748B', fontWeight: '500' },

    passActions: {
        flexDirection: 'row',
        gap: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    shareBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        paddingVertical: 10,
        borderRadius: 10,
    },
    shareBtnText: { fontSize: 13, fontWeight: '700', color: '#1E3A8A' },
    revokeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
    },
    revokeBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },

    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.52)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalContent: {
        width: '100%',
        maxWidth: 460,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 22,
        gap: 12,
    },
    modalHeader: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    inputGroup: { width: '100%', gap: 5 },
    inputLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
    input: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: '#0F172A',
    },
    counterWrap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    cBtn: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#EFF6FF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    cVal: { fontSize: 16, fontWeight: '800', color: '#0F172A', minWidth: 24, textAlign: 'center' },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    dayChip: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    dayChipActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    dayChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    dayChipTextActive: { color: '#FFFFFF', fontWeight: '700' },
    submitCreateBtn: {
        width: '100%',
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        marginTop: 4,
    },
    submitCreateText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },

    shareSubtitle: { fontSize: 13, color: '#475569', textAlign: 'center' },
    linkBox: {
        width: '100%',
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        padding: 11,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 3,
    },
    linkLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
    linkText: { fontSize: 12, color: '#1E3A8A', fontWeight: '600' },
    copiedText: { color: '#15803D', fontWeight: '700', fontSize: 13 },
    whatsappBtn: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 12,
    },
    whatsappBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});
