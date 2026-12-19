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
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
    listVisitorRequests,
    confirmVisitorEntry,
    confirmVisitorExit,
    emergencyOverrideVisitor,
} from '../../../src/services/society-help';
import { getSocket } from '../../../src/services/socket';
import { VisitorRequestCard } from '../../../src/components/VisitorRequestCard';

const STATUS_TABS = [
    { key: 'ALL', label: 'All' },
    { key: 'PENDING_APPROVAL', label: 'Pending Approval' },
    { key: 'ESCALATED', label: 'Escalated' },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
    { key: 'CURRENTLY_INSIDE', label: 'Currently Inside' },
    { key: 'ENTRY_COMPLETED', label: 'Entry Completed' },
    { key: 'EXPIRED', label: 'Expired' },
];

export default function GuardVisitorRequestsScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [flatFilter, setFlatFilter] = useState('');
    const [dateFilter, setDateFilter] = useState('');
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [actionLoadingId, setActionLoadingId] = useState(null);
    const [overrideTarget, setOverrideTarget] = useState(null);
    const [overrideReason, setOverrideReason] = useState('');

    const loadRequests = useCallback(async () => {
        try {
            const res = await listVisitorRequests({
                status: statusFilter,
                search: searchQuery.trim() || undefined,
                flatCode: flatFilter.trim() || undefined,
                date: dateFilter.trim() || undefined,
            });
            setRequests(res.data?.requests || []);
        }
        catch {
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [statusFilter, searchQuery, flatFilter, dateFilter]);

    useFocusEffect(
        useCallback(() => {
            loadRequests();
        }, [loadRequests])
    );

    useEffect(() => {
        const poll = setInterval(() => {
            loadRequests();
        }, 5000);
        let socket;
        const onUpdate = () => loadRequests();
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
    }, [loadRequests]);

    const handleConfirmEntry = async (item) => {
        try {
            setActionLoadingId(item.id);
            await confirmVisitorEntry(item.id);
            Alert.alert(t('Entry Confirmed'), `${item.visitorName} ${t('is now marked Currently Inside.')}`);
            loadRequests();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to confirm visitor entry.'));
        }
        finally {
            setActionLoadingId(null);
        }
    };

    const handleRecordExit = async (item) => {
        try {
            setActionLoadingId(item.id);
            await confirmVisitorExit(item.id);
            Alert.alert(t('Exit Recorded'), `${item.visitorName} ${t('marked as Exited.')}`);
            loadRequests();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to record visitor exit.'));
        }
        finally {
            setActionLoadingId(null);
        }
    };

    const submitEmergencyOverride = async () => {
        if (!overrideTarget)
            return;
        if (overrideReason.trim().length < 5) {
            Alert.alert(t('Reason Required'), t('Please enter a valid emergency/authorized override reason (at least 5 characters).'));
            return;
        }
        try {
            setActionLoadingId(overrideTarget.id);
            await emergencyOverrideVisitor(overrideTarget.id, overrideReason.trim());
            setOverrideTarget(null);
            setOverrideReason('');
            Alert.alert(t('Override Recorded'), t('Visitor admitted via emergency override. Resident and President notified.'));
            loadRequests();
        }
        catch (err) {
            Alert.alert(t('Override Failed'), err.response?.data?.error || t('Could not apply override.'));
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
                        loadRequests();
                    }}
                />
            }
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroEyebrow}>{t('GATE SECURITY • LIVE APPROVALS & HISTORY')}</Text>
                        <Text style={styles.heroTitle}>{t('Visitor Requests & History')}</Text>
                        <Text style={styles.heroSub}>
                            {t('Track resident approvals, escalations, entry/exit timestamps, and searchable visitor logs.')}
                        </Text>
                    </View>
                    <TouchableOpacity
                        style={styles.newReqBtn}
                        onPress={() => router.push('/(app)/guard/manual-log')}
                    >
                        <MaterialCommunityIcons name="camera-plus-outline" size={18} color="#1E3A8A" />
                        <Text style={styles.newReqBtnText}>{t('Register Visitor')}</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.controlsCard}>
                    <View style={styles.searchWrap}>
                        <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
                        <TextInput
                            style={styles.searchInput}
                            placeholder={t('Search visitor name, phone, or request code...')}
                            placeholderTextColor="#94A3B8"
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />
                    </View>

                    <View style={styles.filterInputsRow}>
                        <TextInput
                            style={[styles.miniInput, { flex: 1 }]}
                            placeholder={t('Flat (e.g. A-102)')}
                            placeholderTextColor="#94A3B8"
                            autoCapitalize="characters"
                            value={flatFilter}
                            onChangeText={setFlatFilter}
                        />
                        <TextInput
                            style={[styles.miniInput, { flex: 1 }]}
                            placeholder={t('Date (YYYY-MM-DD)')}
                            placeholderTextColor="#94A3B8"
                            value={dateFilter}
                            onChangeText={setDateFilter}
                        />
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
                        {STATUS_TABS.map((tab) => {
                            const active = statusFilter === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    style={[styles.tabPill, active && styles.tabPillActive]}
                                    onPress={() => setStatusFilter(tab.key)}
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
                        <MaterialCommunityIcons name="account-clock-outline" size={38} color="#94A3B8" />
                        <Text style={styles.emptyTitle}>{t('No visitor records found')}</Text>
                        <Text style={styles.emptySub}>
                            {t('Register a visitor with a camera photo to send an approval request.')}
                        </Text>
                    </View>
                ) : (
                    requests.map((item) => {
                        const isPendingOrEsc = item.status === 'PENDING_APPROVAL' || item.status === 'ESCALATED';
                        return (
                            <VisitorRequestCard
                                key={item.id}
                                item={item}
                                actionLoadingId={actionLoadingId}
                                onConfirmEntry={item.status === 'APPROVED' ? handleConfirmEntry : undefined}
                                onRecordExit={item.status === 'CURRENTLY_INSIDE' ? handleRecordExit : undefined}
                                onEmergencyOverride={
                                    isPendingOrEsc
                                        ? (reqItem) => {
                                              setOverrideTarget(reqItem);
                                              setOverrideReason('');
                                          }
                                        : undefined
                                }
                            />
                        );
                    })
                )}
            </View>

            <Modal
                visible={!!overrideTarget}
                transparent
                animationType="fade"
                onRequestClose={() => setOverrideTarget(null)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>{t('Emergency / Authorized Override')}</Text>
                        <Text style={styles.modalSub}>
                            {t('Visitors cannot enter before approval except in verified emergencies. Resident & President will be alerted immediately.')}
                        </Text>
                        <TextInput
                            style={styles.overrideInput}
                            placeholder={t('Enter emergency reason (e.g. Medical emergency, Ambulance, Police)...')}
                            value={overrideReason}
                            onChangeText={setOverrideReason}
                            multiline
                        />
                        <View style={styles.modalBtnsRow}>
                            <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setOverrideTarget(null)}>
                                <Text style={styles.modalCancelText}>{t('Cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.modalConfirmBtn} onPress={submitEmergencyOverride}>
                                <Text style={styles.modalConfirmText}>{t('Confirm Override Entry')}</Text>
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
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 18,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 12,
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 0.9 },
    heroTitle: { fontSize: 21, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 12.5, color: '#DBEAFE', marginTop: 2 },
    newReqBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 11,
    },
    newReqBtnText: { color: '#1E3A8A', fontWeight: '800', fontSize: 13 },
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
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingHorizontal: 12,
        height: 40,
    },
    searchInput: { flex: 1, fontSize: 13.5, color: '#0F172A' },
    filterInputsRow: { flexDirection: 'row', gap: 8 },
    miniInput: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingHorizontal: 10,
        height: 38,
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
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', padding: 16 },
    modalCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 18, maxWidth: 460, width: '100%', alignSelf: 'center', gap: 12 },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#B91C1C' },
    modalSub: { fontSize: 12.5, color: '#475569', lineHeight: 18 },
    overrideInput: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        padding: 10,
        minHeight: 80,
        textAlignVertical: 'top',
        color: '#0F172A',
    },
    modalBtnsRow: { flexDirection: 'row', gap: 10 },
    modalCancelBtn: { flex: 1, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
    modalCancelText: { fontWeight: '700', color: '#475569' },
    modalConfirmBtn: { flex: 1, backgroundColor: '#B91C1C', borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
    modalConfirmText: { fontWeight: '800', color: '#FFFFFF' },
});
