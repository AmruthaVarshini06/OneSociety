import React, { useState, useCallback, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TextInput,
    TouchableOpacity,
    RefreshControl,
    ActivityIndicator,
    Alert,
    Modal,
    Platform,
} from 'react-native';
import { Snackbar } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../src/store/auth';
import {
    listVisitorRequests,
    approveVisitorRequest,
    rejectVisitorRequest,
} from '../../../src/services/society-help';
import { getSocket } from '../../../src/services/socket';
import { VisitorRequestCard } from '../../../src/components/VisitorRequestCard';

const TABS = [
    { key: 'PENDING', label: 'Pending Requests' },
    { key: 'APPROVED', label: 'Approved Visitors' },
    { key: 'REJECTED', label: 'Rejected Visitors' },
    { key: 'CURRENTLY_INSIDE', label: 'Currently Inside' },
    { key: 'HISTORY', label: 'Visitor History' },
];

export default function ResidentVisitorManagementScreen() {
    const { t } = useTranslation();
    const user = useAuthStore((s) => s.user);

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
    const [errorMessage, setErrorMessage] = useState('');
    const [toastMessage, setToastMessage] = useState('');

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
            setErrorMessage('');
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
        catch (err) {
            setErrorMessage(err.response?.data?.error || err.response?.data?.message || t('Unable to load visitor requests.'));
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [activeTab, searchQuery, dateFilter, t]);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    useEffect(() => {
        const poll = setInterval(() => {
            loadData();
        }, 3000);
        let socket;
        const onUpdate = () => loadData();
        try {
            socket = getSocket();
            socket.on('visitor:request:new', onUpdate);
            socket.on('visitor:request:updated', onUpdate);
            socket.on('notification:new', onUpdate);
        }
        catch {
        }
        return () => {
            clearInterval(poll);
            if (socket) {
                socket.off('visitor:request:new', onUpdate);
                socket.off('visitor:request:updated', onUpdate);
                socket.off('notification:new', onUpdate);
            }
        };
    }, [loadData]);

    const handleApprove = async (item) => {
        try {
            setActionLoadingId(item.id);
            await approveVisitorRequest(item.id);
            const msg = `${item.visitorName} ${t('has been approved. The security guard has been notified immediately.')}`;
            setToastMessage(msg);
            if (Platform.OS !== 'web') {
                Alert.alert(t('Visitor Approved'), msg);
            }
            loadData();
        }
        catch (err) {
            const errMsg = err.response?.data?.error || err.response?.data?.message || t('Could not approve visitor request.');
            setErrorMessage(errMsg);
            if (Platform.OS !== 'web') {
                Alert.alert(t('Action Failed'), errMsg);
            }
        }
        finally {
            setActionLoadingId(null);
        }
    };

    const submitReject = async () => {
        if (!rejectTarget)
            return;
        try {
            setActionLoadingId(rejectTarget.id);
            await rejectVisitorRequest(rejectTarget.id, rejectNotes.trim() || undefined);
            setRejectTarget(null);
            setRejectNotes('');
            const msg = t('The security guard has been notified not to allow entry.');
            setToastMessage(msg);
            if (Platform.OS !== 'web') {
                Alert.alert(t('Visitor Rejected'), msg);
            }
            loadData();
        }
        catch (err) {
            const errMsg = err.response?.data?.error || err.response?.data?.message || t('Could not reject visitor request.');
            setErrorMessage(errMsg);
            if (Platform.OS !== 'web') {
                Alert.alert(t('Action Failed'), errMsg);
            }
        }
        finally {
            setActionLoadingId(null);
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
        <View style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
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
                />
            }
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroIconWrap}>
                            <MaterialCommunityIcons name="shield-account-outline" size={26} color="#FFFFFF" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.heroEyebrow}>
                                {t('FLAT')} {user?.flatCode || user?.flatNumber || '-'} • {t('VISITOR MANAGEMENT')}
                            </Text>
                            <Text style={styles.heroTitle}>{t('Visitor Approvals & History')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Verify gate visitors with live photo, approve or reject entry, and review family visitor history.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={{ backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 10, padding: 8 }}
                            onPress={() => {
                                setRefreshing(true);
                                loadData();
                            }}
                            accessibilityLabel={t('Refresh')}
                        >
                            <MaterialCommunityIcons name="refresh" size={20} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>
                </View>

                {errorMessage ? (
                    <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5', borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B91C1C" />
                        <Text style={{ flex: 1, color: '#B91C1C', fontSize: 13, fontWeight: '700' }}>{errorMessage}</Text>
                    </View>
                ) : null}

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
                    <ActivityIndicator size="large" color="#1E3A8A" style={{ marginTop: 30 }} />
                ) : requests.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <MaterialCommunityIcons name="door-closed-lock" size={38} color="#94A3B8" />
                        <Text style={styles.emptyTitle}>{t('No visitor records in this category')}</Text>
                        <Text style={styles.emptySub}>
                            {activeTab === 'PENDING'
                                ? t('When a security guard sends a visitor approval request for your flat, it will appear here within seconds.')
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

            <Modal
                visible={!!rejectTarget}
                transparent
                animationType="fade"
                onRequestClose={() => setRejectTarget(null)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>{t('Reject Visitor Entry')}</Text>
                        <Text style={styles.modalSub}>
                            {`${t('Reject')} ${rejectTarget?.visitorName || t('this visitor')} ${t('at the gate? Optional note for security guard:')}`}
                        </Text>
                        <TextInput
                            style={styles.rejectInput}
                            placeholder={t('e.g. Not expecting anyone, ask to leave parcel at gate...')}
                            value={rejectNotes}
                            onChangeText={setRejectNotes}
                            multiline
                        />
                        <View style={styles.modalBtnsRow}>
                            <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setRejectTarget(null)}>
                                <Text style={styles.modalCancelText}>{t('Cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.modalConfirmBtn} onPress={submitReject}>
                                <Text style={styles.modalConfirmText}>{t('Confirm Reject')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </ScrollView>
        <Snackbar
            visible={!!toastMessage}
            onDismiss={() => setToastMessage('')}
            duration={4000}
            style={{ backgroundColor: '#1E3A8A' }}
        >
            {toastMessage}
        </Snackbar>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: 12 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 18,
        gap: 14,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    heroIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 0.8 },
    heroTitle: { fontSize: 21, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 12.5, color: '#DBEAFE', marginTop: 2 },
    quickActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    heroBtn: {
        flex: 1,
        minWidth: 170,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 11,
    },
    heroBtnText: { color: '#1E3A8A', fontWeight: '800', fontSize: 13 },
    heroBtnSecondary: {
        flex: 1,
        minWidth: 170,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.3)',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 11,
    },
    heroBtnSecondaryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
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
        borderRadius: 10,
        paddingHorizontal: 10,
        height: 40,
    },
    searchInput: { flex: 1, fontSize: 13.5, color: '#0F172A' },
    dateInput: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingHorizontal: 10,
        height: 40,
        fontSize: 13,
        color: '#0F172A',
    },
    tabsRow: { flexDirection: 'row', gap: 8 },
    tabPill: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
    },
    tabPillActive: { backgroundColor: '#1E3A8A' },
    tabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    tabTextActive: { color: '#FFFFFF' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 420 },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', padding: 16 },
    modalCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 18, maxWidth: 460, width: '100%', alignSelf: 'center', gap: 12 },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#DC2626' },
    modalSub: { fontSize: 13, color: '#475569' },
    rejectInput: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        padding: 10,
        minHeight: 75,
        textAlignVertical: 'top',
        color: '#0F172A',
    },
    modalBtnsRow: { flexDirection: 'row', gap: 10 },
    modalCancelBtn: { flex: 1, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
    modalCancelText: { fontWeight: '700', color: '#475569' },
    modalConfirmBtn: { flex: 1, backgroundColor: '#DC2626', borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
    modalConfirmText: { fontWeight: '800', color: '#FFFFFF' },
});
