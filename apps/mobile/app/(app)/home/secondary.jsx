import React, { useState, useCallback, useEffect } from 'react';
import {
    StyleSheet,
    ScrollView,
    View,
    TextInput,
    TouchableOpacity,
    RefreshControl,
    ActivityIndicator,
    Alert,
    Modal,
} from 'react-native';
import { Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../src/store/auth';
import { authService } from '../../../src/services/auth';
import {
    listVisitorRequests,
    approveVisitorRequest,
    rejectVisitorRequest,
} from '../../../src/services/society-help';
import { getSocket, disconnectSocket } from '../../../src/services/socket';
import { VisitorRequestCard } from '../../../src/components/VisitorRequestCard';
import { setAppLanguage } from '../../../src/i18n';
import SpeakButton from '../../../src/components/SpeakButton';
import OnboardingModal, { hasCompletedOnboarding } from '../../../src/components/OnboardingModal';
import TranslatedText from '../../../src/components/TranslatedText';
import { stopSpeaking } from '../../../src/utils/voice';

const TABS = [
    { key: 'PENDING', label: 'Pending Requests' },
    { key: 'APPROVED', label: 'Approved Visitors' },
    { key: 'REJECTED', label: 'Rejected Visitors' },
    { key: 'CURRENTLY_INSIDE', label: 'Currently Inside' },
    { key: 'HISTORY', label: 'Visitor History' },
];

export default function SecondaryMemberVisitorScreen() {
    const { t, i18n } = useTranslation();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const clearAuth = useAuthStore((s) => s.clearAuth);
    const [guideVisible, setGuideVisible] = useState(false);

    useEffect(() => {
        let active = true;
        hasCompletedOnboarding(user?.userId).then((done) => {
            if (active && !done) {
                setGuideVisible(true);
            }
        });
        return () => {
            active = false;
        };
    }, [user?.userId]);

    const [activeTab, setActiveTab] = useState('PENDING');
    const [searchQuery, setSearchQuery] = useState('');
    const [dateFilter, setDateFilter] = useState('');
    const [requests, setRequests] = useState([]);
    const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0, inside: 0, history: 0 });
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [actionLoadingId, setActionLoadingId] = useState(null);
    const [rejectTarget, setRejectTarget] = useState(null);
    const [rejectNotes, setRejectNotes] = useState('');
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    useEffect(() => {
        if (user?.role && user.role !== 'secondary_member') {
            router.replace('/(app)/home');
        }
    }, [user?.role]);

    const loadData = useCallback(async () => {
        try {
            const [tabRes, allRes] = await Promise.all([
                listVisitorRequests({
                    status: activeTab,
                    search: searchQuery.trim() || undefined,
                    date: dateFilter.trim() || undefined,
                }),
                listVisitorRequests({ status: 'ALL', limit: 200 }),
            ]);
            setRequests(tabRes.data?.requests || []);
            const all = allRes.data?.requests || [];
            setCounts({
                pending: all.filter((r) => r.status === 'PENDING_APPROVAL' || r.status === 'ESCALATED').length,
                approved: all.filter((r) => r.status === 'APPROVED').length,
                rejected: all.filter((r) => r.status === 'REJECTED').length,
                inside: all.filter((r) => r.status === 'CURRENTLY_INSIDE').length,
                history: all.filter((r) => ['APPROVED', 'REJECTED', 'CURRENTLY_INSIDE', 'EXITED', 'EXPIRED'].includes(r.status)).length,
            });
        }
        catch {
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [activeTab, searchQuery, dateFilter]);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    useEffect(() => {
        const poll = setInterval(() => loadData(), 5000);
        let socket;
        const onUpdate = () => loadData();
        try {
            socket = getSocket();
            socket.on('visitor:request:new', onUpdate);
            socket.on('visitor:request:updated', onUpdate);
        }
        catch {
        }
        return () => {
            clearInterval(poll);
            if (socket) {
                socket.off('visitor:request:new', onUpdate);
                socket.off('visitor:request:updated', onUpdate);
            }
        };
    }, [loadData]);

    const handleApprove = async (item) => {
        try {
            setActionLoadingId(item.id);
            await approveVisitorRequest(item.id);
            Alert.alert(
                t('Approved'),
                `${t('Visitor')} ${item.visitorName} ${t('approved. Guard and primary resident have been notified.')}`
            );
            loadData();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || err.response?.data?.message || t('Could not approve visitor.'));
        }
        finally {
            setActionLoadingId(null);
        }
    };

    const handleConfirmReject = async () => {
        if (!rejectTarget)
            return;
        try {
            setActionLoadingId(rejectTarget.id);
            await rejectVisitorRequest(rejectTarget.id, rejectNotes.trim() || undefined);
            setRejectTarget(null);
            setRejectNotes('');
            Alert.alert(
                t('Rejected'),
                t('Visitor entry rejected. Guard and primary resident have been notified.')
            );
            loadData();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || err.response?.data?.message || t('Could not reject visitor.'));
        }
        finally {
            setActionLoadingId(null);
        }
    };

    const handleLogout = async () => {
        setIsLoggingOut(true);
        try {
            await authService.logout();
        }
        catch {
        }
        finally {
            disconnectSocket();
            queryClient.clear();
            await clearAuth();
            setIsLoggingOut(false);
            router.replace('/(auth)/login');
        }
    };

    const getTabCount = (key) => {
        switch (key) {
            case 'PENDING': return counts.pending;
            case 'APPROVED': return counts.approved;
            case 'REJECTED': return counts.rejected;
            case 'CURRENTLY_INSIDE': return counts.inside;
            case 'HISTORY': return counts.history;
            default: return 0;
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            loadData();
                        }}
                    />
                }
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.heroEyebrow}>
                                    {t('FLAT')} {user?.flatCode || user?.flatNumber || '-'} • {t('VISITOR MANAGEMENT')}
                                </Text>
                                <TranslatedText style={styles.heroName}>{user?.fullName || user?.username || ''}</TranslatedText>
                                <View style={styles.badgeRow}>
                                    <View style={styles.flatPill}>
                                        <MaterialCommunityIcons name="home-outline" size={14} color="#DBEAFE" />
                                        <Text style={styles.flatPillText}>
                                            {t('Flat')} {user?.flatCode || user?.flatNumber || '-'}
                                        </Text>
                                    </View>
                                    <View style={styles.rolePill}>
                                        <MaterialCommunityIcons name="shield-account" size={14} color="#15803D" />
                                        <Text style={styles.rolePillText}>{t('Secondary Family Approver')}</Text>
                                    </View>
                                </View>
                            </View>

                            <View style={styles.headerActions}>
                                <TouchableOpacity
                                    style={styles.headerIconBtn}
                                    onPress={() => router.push('/(app)/notifications')}
                                    accessibilityLabel={t('Notifications')}
                                >
                                    <MaterialCommunityIcons name="bell-ring-outline" size={20} color="#FFFFFF" />
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.logoutBtn}
                                    onPress={handleLogout}
                                    disabled={isLoggingOut}
                                >
                                    {isLoggingOut ? (
                                        <ActivityIndicator size="small" color="#FFFFFF" />
                                    ) : (
                                        <>
                                            <MaterialCommunityIcons name="logout" size={16} color="#FFFFFF" />
                                            <Text style={styles.logoutText}>{t('Logout')}</Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </View>
                        <Text style={styles.heroSub}>
                            {t('Synced with your primary resident flat visitor log. Review live photos and approve or reject gate entry.')}
                        </Text>

                        <View style={styles.accessToolbar}>
                            <View style={styles.langSwitchGroup}>
                                {[
                                    { code: 'en', label: 'EN' },
                                    { code: 'te', label: 'తెలుగు' },
                                    { code: 'hi', label: 'हिन्दी' },
                                ].map((item) => {
                                    const currentLang = (i18n.language || 'en').split('-')[0];
                                    const active = currentLang === item.code;
                                    return (
                                        <TouchableOpacity
                                            key={item.code}
                                            accessibilityRole="button"
                                            accessibilityLabel={item.label}
                                            onPress={() => {
                                                stopSpeaking();
                                                setAppLanguage(item.code);
                                            }}
                                            style={[styles.langChip, active && styles.langChipActive]}
                                        >
                                            <Text style={[styles.langChipText, active && styles.langChipTextActive]}>
                                                {item.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <View style={styles.accessActionsGroup}>
                                <SpeakButton
                                    text={
                                        counts.pending > 0 && requests[0]?.visitorName
                                            ? `${t('Pending Requests')}: ${counts.pending}. ${requests[0].visitorName}.`
                                            : `${t('Visitor Management')}. ${t('Pending Requests')}: ${counts.pending}. ${t('Currently Inside')}: ${counts.inside}.`
                                    }
                                    label={t('Listen')}
                                    variant="dark"
                                    compact
                                />
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel={t('Replay Guide')}
                                    onPress={() => setGuideVisible(true)}
                                    style={styles.guideBtn}
                                >
                                    <MaterialCommunityIcons name="help-circle-outline" size={16} color="#FFFFFF" />
                                    <Text style={styles.guideBtnText}>{t('Replay Guide')}</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>

                    <View style={styles.controlsCard}>
                        <View style={styles.searchRow}>
                            <View style={[styles.searchWrap, { flex: 1.4 }]}>
                                <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
                                <TextInput
                                    style={styles.searchInput}
                                    placeholder={t('Search visitor name...')}
                                    placeholderTextColor="#94A3B8"
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                />
                            </View>
                            <TextInput
                                style={[styles.dateInput, { flex: 1 }]}
                                placeholder={t('YYYY-MM-DD')}
                                placeholderTextColor="#94A3B8"
                                value={dateFilter}
                                onChangeText={setDateFilter}
                            />
                        </View>

                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
                            {TABS.map((tab) => {
                                const active = activeTab === tab.key;
                                return (
                                    <TouchableOpacity
                                        key={tab.key}
                                        style={[styles.tabPill, active && styles.tabPillActive]}
                                        onPress={() => setActiveTab(tab.key)}
                                    >
                                        <Text style={[styles.tabText, active && styles.tabTextActive]}>
                                            {t(tab.label)} ({getTabCount(tab.key)})
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>
                    </View>

                    {loading ? (
                        <ActivityIndicator size="large" color="#1E3A8A" style={{ marginTop: 28 }} />
                    ) : requests.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <MaterialCommunityIcons name="door-closed-lock" size={38} color="#64748B" />
                            <Text style={styles.emptyTitle}>{t('No visitor records in this category')}</Text>
                            <Text style={styles.emptySub}>
                                {activeTab === 'PENDING'
                                    ? t('When the security guard registers a visitor for your flat, it appears here immediately alongside your primary resident.')
                                    : t('Try switching tabs or clearing the search/date filter.')}
                            </Text>
                        </View>
                    ) : (
                        requests.map((item) => {
                            const canDecide = item.status === 'PENDING_APPROVAL' || item.status === 'ESCALATED';
                            return (
                                <VisitorRequestCard
                                    key={item.id}
                                    item={item}
                                    actionLoadingId={actionLoadingId}
                                    onApprove={canDecide ? handleApprove : undefined}
                                    onReject={
                                        canDecide
                                            ? (reqItem) => {
                                                  setRejectTarget(reqItem);
                                                  setRejectNotes('');
                                              }
                                            : undefined
                                    }
                                />
                            );
                        })
                    )}
                </View>
            </ScrollView>

            <Modal
                visible={!!rejectTarget}
                transparent
                animationType="fade"
                onRequestClose={() => setRejectTarget(null)}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>{t('Reject Visitor Request')}</Text>
                        <Text style={styles.modalSub}>
                            {`${t('Reject entry for')} ${rejectTarget?.visitorName || t('this visitor')}? ${t('Optional reason:')}`}
                        </Text>
                        <TextInput
                            style={styles.modalInput}
                            value={rejectNotes}
                            onChangeText={setRejectNotes}
                            placeholder={t('e.g. Not expecting delivery / Wrong flat')}
                            placeholderTextColor="#94A3B8"
                            multiline
                        />
                        <View style={styles.modalBtnRow}>
                            <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setRejectTarget(null)}>
                                <Text style={styles.modalCancelText}>{t('Cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.modalConfirmBtn} onPress={handleConfirmReject}>
                                <Text style={styles.modalConfirmText}>{t('Confirm Reject')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <OnboardingModal
                visible={guideVisible}
                onClose={() => setGuideVisible(false)}
                userId={user?.userId}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 18,
        gap: 10,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    heroEyebrow: { color: '#93C5FD', fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
    heroName: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', marginTop: 4 },
    heroSub: { color: '#DBEAFE', fontSize: 12, lineHeight: 17 },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
    flatPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.14)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    flatPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
    rolePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    rolePillText: { color: '#15803D', fontSize: 12, fontWeight: '800' },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    headerIconBtn: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
    },
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#DC2626',
        borderRadius: 12,
        paddingHorizontal: 11,
        paddingVertical: 8,
    },
    logoutText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    controlsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    searchRow: { flexDirection: 'row', gap: 8 },
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingHorizontal: 10,
    },
    searchInput: { flex: 1, paddingVertical: 8, fontSize: 13, color: '#0F172A' },
    dateInput: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 8,
        fontSize: 12,
        color: '#0F172A',
    },
    tabsRow: { gap: 8 },
    tabPill: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
    },
    tabPillActive: { backgroundColor: '#1E3A8A' },
    tabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    tabTextActive: { color: '#FFFFFF' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.5)',
        justifyContent: 'center',
        padding: 20,
    },
    modalCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        gap: 10,
        maxWidth: 460,
        width: '100%',
        alignSelf: 'center',
    },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    modalSub: { fontSize: 13, color: '#475569' },
    modalInput: {
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        padding: 10,
        minHeight: 74,
        textAlignVertical: 'top',
        color: '#0F172A',
    },
    modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
    modalCancelBtn: {
        flex: 1,
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        paddingVertical: 11,
        alignItems: 'center',
    },
    modalCancelText: { color: '#334155', fontWeight: '700' },
    modalConfirmBtn: {
        flex: 1,
        backgroundColor: '#DC2626',
        borderRadius: 12,
        paddingVertical: 11,
        alignItems: 'center',
    },
    modalConfirmText: { color: '#FFFFFF', fontWeight: '800' },
    accessToolbar: {
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.16)',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    langSwitchGroup: {
        flexDirection: 'row',
        gap: 6,
        flexWrap: 'wrap',
    },
    langChip: {
        minHeight: 44,
        paddingHorizontal: 12,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    langChipActive: {
        backgroundColor: '#FFFFFF',
        borderColor: '#FFFFFF',
    },
    langChipText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    langChipTextActive: {
        color: '#1E3A8A',
    },
    accessActionsGroup: {
        flexDirection: 'row',
        gap: 8,
        flexWrap: 'wrap',
        alignItems: 'center',
    },
    guideBtn: {
        minHeight: 44,
        paddingHorizontal: 12,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.35)',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    guideBtnText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#FFFFFF',
    },
});
