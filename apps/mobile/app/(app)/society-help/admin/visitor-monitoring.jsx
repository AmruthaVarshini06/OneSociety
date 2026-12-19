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
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
    listVisitorRequests,
    approveVisitorRequest,
    rejectVisitorRequest,
} from '../../../../src/services/society-help';
import { getSocket } from '../../../../src/services/socket';
import { VisitorRequestCard } from '../../../../src/components/VisitorRequestCard';

const STATUS_FILTERS = [
    { key: 'ESCALATED_QUEUE', label: 'Escalated Queue' },
    { key: 'ALL', label: 'All Monitoring' },
    { key: 'PENDING_APPROVAL', label: 'Pending' },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
    { key: 'CURRENTLY_INSIDE', label: 'Inside' },
    { key: 'ENTRY_COMPLETED', label: 'Exited' },
];

export default function PresidentVisitorMonitoringScreen() {
    const { t } = useTranslation();
    const [activeFilter, setActiveFilter] = useState('ESCALATED_QUEUE');
    const [searchQuery, setSearchQuery] = useState('');
    const [flatFilter, setFlatFilter] = useState('');
    const [dateFilter, setDateFilter] = useState('');
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [actionLoadingId, setActionLoadingId] = useState(null);
    const [rejectTarget, setRejectTarget] = useState(null);
    const [rejectNotes, setRejectNotes] = useState('');

    const loadData = useCallback(async () => {
        try {
            const params = {
                search: searchQuery.trim() || undefined,
                flatCode: flatFilter.trim() || undefined,
                date: dateFilter.trim() || undefined,
            };
            if (activeFilter === 'ESCALATED_QUEUE') {
                params.scope = 'ESCALATED';
                params.status = 'ESCALATED';
            }
            else {
                params.status = activeFilter;
            }
            const res = await listVisitorRequests(params);
            setRequests(res.data?.requests || []);
        }
        catch {
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [activeFilter, searchQuery, flatFilter, dateFilter]);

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
            await approveVisitorRequest(item.id, 'Approved by Society Committee / President');
            Alert.alert(t('Approved'), t('Escalated visitor request approved. Guard notified immediately.'));
            loadData();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to approve request.'));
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
            await rejectVisitorRequest(rejectTarget.id, rejectNotes.trim() || 'Rejected by Society Committee / President');
            setRejectTarget(null);
            setRejectNotes('');
            Alert.alert(t('Rejected'), t('Escalated visitor request rejected. Guard notified immediately.'));
            loadData();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to reject request.'));
        }
        finally {
            setActionLoadingId(null);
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
                />
            }
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <Text style={styles.heroEyebrow}>{t('SOCIETY COMMITTEE • ESCALATIONS & GATE MONITORING')}</Text>
                    <Text style={styles.heroTitle}>{t('Escalated Visitors & Gate Log')}</Text>
                    <Text style={styles.heroSub}>
                        {t('Approve or reject visitor requests escalated when residents are unavailable, and monitor society-wide gate activity.')}
                    </Text>
                </View>

                <View style={styles.controlsCard}>
                    <TextInput
                        style={styles.input}
                        placeholder={t('Search visitor name, phone, or code...')}
                        placeholderTextColor="#94A3B8"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                            style={[styles.input, { flex: 1 }]}
                            placeholder={t('Flat (e.g. A-102)')}
                            placeholderTextColor="#94A3B8"
                            autoCapitalize="characters"
                            value={flatFilter}
                            onChangeText={setFlatFilter}
                        />
                        <TextInput
                            style={[styles.input, { flex: 1 }]}
                            placeholder={t('Date (YYYY-MM-DD)')}
                            placeholderTextColor="#94A3B8"
                            value={dateFilter}
                            onChangeText={setDateFilter}
                        />
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
                        {STATUS_FILTERS.map((tab) => {
                            const active = activeFilter === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    style={[styles.tabPill, active && styles.tabPillActive]}
                                    onPress={() => setActiveFilter(tab.key)}
                                >
                                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                                        {t(tab.label)}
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
                        <MaterialCommunityIcons name="shield-check-outline" size={38} color="#94A3B8" />
                        <Text style={styles.emptyTitle}>{t('No visitor requests matching filter')}</Text>
                        <Text style={styles.emptySub}>
                            {activeFilter === 'ESCALATED_QUEUE'
                                ? t('No requests are currently escalated to the committee.')
                                : t('Try adjusting search filters above.')}
                        </Text>
                    </View>
                ) : (
                    requests.map((item) => {
                        const canCommitteeDecide =
                            (item.status === 'ESCALATED' || item.status === 'PENDING_APPROVAL') &&
                            item.escalationStage === 'COMMITTEE';
                        return (
                            <VisitorRequestCard
                                key={item.id}
                                item={item}
                                actionLoadingId={actionLoadingId}
                                onApprove={canCommitteeDecide ? handleApprove : undefined}
                                onReject={
                                    canCommitteeDecide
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

            <Modal visible={!!rejectTarget} transparent animationType="fade" onRequestClose={() => setRejectTarget(null)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>{t('Reject Escalated Visitor')}</Text>
                        <Text style={styles.modalSub}>
                            {`${t('Optional reason for rejecting')} ${rejectTarget?.visitorName || t('this visitor')}:`}
                        </Text>
                        <TextInput
                            style={styles.rejectInput}
                            placeholder={t('Reason...')}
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
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: 12 },
    heroCard: { backgroundColor: '#1E3A8A', borderRadius: 18, padding: 18, gap: 4 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 0.9 },
    heroTitle: { fontSize: 21, fontWeight: '900', color: '#FFFFFF' },
    heroSub: { fontSize: 12.5, color: '#DBEAFE' },
    controlsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    input: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingHorizontal: 10,
        height: 40,
        fontSize: 13.5,
        color: '#0F172A',
    },
    tabsRow: { flexDirection: 'row', gap: 8, paddingTop: 2 },
    tabPill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#F1F5F9' },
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
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },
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
