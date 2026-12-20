import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    StyleSheet,
    ScrollView,
    RefreshControl,
    Image,
    Alert,
    TouchableOpacity,
} from 'react-native';
import {
    Text,
    Card,
    Chip,
    Button,
    SegmentedButtons,
    ActivityIndicator,
    Portal,
    Dialog,
    TextInput,
    Divider,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime, translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';
import { useAuthStore } from '../../../src/store/auth';
import { authService } from '../../../src/services/auth';
import { getWorkerDashboard, acceptWorkerRequest, rejectWorkerRequest } from '../../../src/services/complaints';
import { getSocket } from '../../../src/services/socket';

const ROLE_META = {
    plumber: { title: 'Plumber Dashboard', category: 'Plumbing', icon: 'pipe-wrench', color: '#0284C7', bg: '#E0F2FE' },
    electrician: { title: 'Electrician Dashboard', category: 'Electrical', icon: 'lightning-bolt', color: '#D97706', bg: '#FEF3C7' },
    security: { title: 'Security Dashboard', category: 'Security', icon: 'shield-account', color: '#4F46E5', bg: '#EEF2FF' },
    housekeeping: { title: 'Housekeeping Dashboard', category: 'Housekeeping', icon: 'broom', color: '#059669', bg: '#D1FAE5' },
    other: { title: 'Maintenance Dashboard', category: 'Other', icon: 'wrench', color: '#475569', bg: '#F1F5F9' },
};

function fmtDate(val) {
    if (!val)
        return '-';
    const d = new Date(val);
    if (isNaN(d.getTime()))
        return '-';
    return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function getSeverityBadge(sev, t) {
    const s = Number(sev) || 3;
    if (s >= 5)
        return { label: t('Critical (5/5)'), color: '#B91C1C', bg: '#FEE2E2' };
    if (s === 4)
        return { label: t('High (4/5)'), color: '#B45309', bg: '#FEF3C7' };
    if (s === 3)
        return { label: t('Medium (3/5)'), color: '#1D4ED8', bg: '#DBEAFE' };
    return { label: t('Low ({{sev}}/5)', { sev: s }), color: '#475569', bg: '#F1F5F9' };
}

export default function WorkerDashboardScreen() {
    const { t, i18n } = useTranslation();
    const fmtDate = (val) => {
        if (!val)
            return '-';
        return formatLocaleDateTime(val, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, i18n.language) || '-';
    };
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const selectedSociety = useAuthStore((s) => s.selectedSociety);
    const clearAuth = useAuthStore((s) => s.clearAuth);
    const meta = ROLE_META[user?.role] || ROLE_META.other;

    const handleLogout = async () => {
        try {
            await authService.logout();
        } catch {
            // Proceed to clear local session even if server logout call fails
        }
        await clearAuth();
        router.replace('/(auth)/login');
    };
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [data, setData] = useState(null);
    const [tab, setTab] = useState('pending');
    const [actingId, setActingId] = useState(null);
    const [rejectTarget, setRejectTarget] = useState(null);
    const [rejectReason, setRejectReason] = useState('');

    const fetchDashboard = useCallback(async () => {
        try {
            const res = await getWorkerDashboard();
            setData(res.data);
        } catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to load worker dashboard.'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [t]);

    useEffect(() => {
        fetchDashboard();
    }, [fetchDashboard]);

    // Real-time Socket.IO updates
    useEffect(() => {
        let socket;
        try {
            socket = getSocket();
            const onRefresh = () => fetchDashboard();
            socket.on('complaint:new_request', onRefresh);
            socket.on('complaint:taken', onRefresh);
            socket.on('complaint:assigned', onRefresh);
            return () => {
                socket?.off('complaint:new_request', onRefresh);
                socket?.off('complaint:taken', onRefresh);
                socket?.off('complaint:assigned', onRefresh);
            };
        } catch {
            return undefined;
        }
    }, [fetchDashboard]);

    const handleAccept = async (item) => {
        setActingId(item.clusterId);
        try {
            await acceptWorkerRequest(item.clusterId);
            Alert.alert(
                t('Request Accepted!'),
                t('You are now assigned to "{{title}}". Step 1 (Contact) has been automatically completed for the President.', { title: item.title })
            );
            setTab('active');
            fetchDashboard();
        } catch (err) {
            const msg = err.response?.data?.error || t('Could not accept request.');
            Alert.alert(err.response?.status === 409 ? t('Already Assigned') : t('Error'), msg);
            fetchDashboard();
        } finally {
            setActingId(null);
        }
    };

    const handleConfirmReject = async () => {
        if (!rejectTarget)
            return;
        if (!rejectReason.trim()) {
            Alert.alert(t('Reason Required'), t('Please enter a reason for rejecting this request.'));
            return;
        }
        setActingId(rejectTarget.clusterId);
        try {
            await rejectWorkerRequest(rejectTarget.clusterId, rejectReason.trim());
            setRejectTarget(null);
            setRejectReason('');
            Alert.alert(t('Request Rejected'), t('Your rejection reason has been recorded. The complaint remains available to other workers.'));
            fetchDashboard();
        } catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Could not reject request.'));
        } finally {
            setActingId(null);
        }
    };

    const summary = data?.summary || { pendingCount: 0, activeCount: 0, completedCount: 0, rejectedCount: 0, avgRating: null };
    const list =
        tab === 'pending'
            ? (data?.pendingRequests || [])
            : tab === 'active'
                ? (data?.acceptedJobs || [])
                : (data?.history || []);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchDashboard(); }} />}
            >
                <View style={[styles.heroCard, { backgroundColor: meta.color }]}>
                    <View style={styles.heroIcon}>
                        <MaterialCommunityIcons name={meta.icon} size={28} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroTag}>{t('CATEGORY-BASED SERVICE PORTAL')}</Text>
                        <Text variant="headlineSmall" style={styles.heroTitle}>{t(meta.title)}</Text>
                        <Text style={styles.heroSub}>
                            <TranslatedText>{user?.fullName || user?.username}</TranslatedText> • {t('{{category}} Specialist', { category: t(meta.category) })}
                        </Text>
                        {selectedSociety?.name ? (
                            <TranslatedText style={styles.heroSociety}>{selectedSociety.name}</TranslatedText>
                        ) : null}
                    </View>
                    <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn} activeOpacity={0.8}>
                        <MaterialCommunityIcons name="logout" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                </View>

                <View style={styles.kpiRow}>
                    <View style={[styles.kpiCard, { backgroundColor: '#EEF2FF' }]}>
                        <Text style={styles.kpiVal}>{summary.pendingCount}</Text>
                        <Text style={styles.kpiLabel}>{t('Pending')}</Text>
                    </View>
                    <View style={[styles.kpiCard, { backgroundColor: '#FEF3C7' }]}>
                        <Text style={styles.kpiVal}>{summary.activeCount}</Text>
                        <Text style={styles.kpiLabel}>{t('Active')}</Text>
                    </View>
                    <View style={[styles.kpiCard, { backgroundColor: '#DCFCE7' }]}>
                        <Text style={styles.kpiVal}>{summary.completedCount}</Text>
                        <Text style={styles.kpiLabel}>{t('Completed')}</Text>
                    </View>
                    <View style={[styles.kpiCard, { backgroundColor: '#FFFBEB' }]}>
                        <Text style={styles.kpiVal}>{summary.avgRating !== null ? `★ ${summary.avgRating}` : '—'}</Text>
                        <Text style={styles.kpiLabel}>{t('Rating')}</Text>
                    </View>
                </View>

                <SegmentedButtons
                    value={tab}
                    onValueChange={setTab}
                    buttons={[
                        { value: 'pending', label: `${t('Pending')} (${data?.pendingRequests?.length || 0})` },
                        { value: 'active', label: `${t('My Jobs')} (${data?.acceptedJobs?.length || 0})` },
                        { value: 'history', label: `${t('History')} (${data?.history?.length || 0})` },
                    ]}
                    style={{ marginVertical: 4 }}
                />

                {loading ? (
                    <ActivityIndicator size="large" color={meta.color} style={{ marginTop: 32 }} />
                ) : list.length === 0 ? (
                    <Card style={styles.emptyCard} mode="contained">
                        <Card.Content style={{ alignItems: 'center', paddingVertical: 28 }}>
                            <MaterialCommunityIcons name="clipboard-check-outline" size={38} color="#94A3B8" />
                            <Text style={styles.emptyTitle}>
                                {tab === 'pending'
                                    ? t('No pending {{category}} requests', { category: t(meta.category) })
                                    : tab === 'active'
                                        ? t('No assigned jobs yet')
                                        : t('No past request history')}
                            </Text>
                            <Text style={styles.emptySub}>
                                {t('Only complaints matching your registered category ({{category}}) appear here.', { category: t(meta.category) })}
                            </Text>
                        </Card.Content>
                    </Card>
                ) : (
                    list.map((item) => {
                        const sev = getSeverityBadge(item.severity, t);
                        const isPending = tab === 'pending' && item.requestStatus === 'PENDING' && !item.assignedProviderName;
                        const busy = actingId === item.clusterId;
                        return (
                            <Card key={item.requestId} style={styles.card} mode="elevated">
                                <Card.Content style={{ gap: 8 }}>
                                    <View style={styles.cardHeader}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                            <Text style={styles.idText}>#{item.complaintNumber}</Text>
                                            <Chip compact style={{ backgroundColor: meta.bg }} textStyle={{ color: meta.color, fontSize: 11, fontWeight: '700' }}>
                                                {translateIfKnown(item.category, t(item.category))}
                                            </Chip>
                                            <Chip compact style={{ backgroundColor: sev.bg }} textStyle={{ color: sev.color, fontSize: 11, fontWeight: '700' }}>
                                                {sev.label}
                                            </Chip>
                                        </View>
                                        <Chip compact style={styles.statusChip}>
                                            {item.requestStatus === 'PENDING' && item.assignedProviderName
                                                ? t('ALREADY ASSIGNED')
                                                : translateIfKnown(item.requestStatus, t(item.requestStatus))}
                                        </Chip>
                                    </View>

                                    <TranslatedText style={styles.title}>{item.title}</TranslatedText>
                                    <TranslatedText style={styles.desc}>{item.description}</TranslatedText>

                                    {item.photos && item.photos.length > 0 && (
                                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                                            {item.photos.map((uri, idx) => (
                                                <Image key={idx} source={{ uri }} style={styles.photo} resizeMode="cover" />
                                            ))}
                                        </ScrollView>
                                    )}

                                    <View style={styles.metaGrid}>
                                        <Text style={styles.metaLine}>👤 {t('Resident:')}{' '}<TranslatedText style={styles.metaBold}>{item.residentName}</TranslatedText></Text>
                                        <Text style={styles.metaLine}>🏠 {t('Flat:')}{' '}<Text style={styles.metaBold}>{item.flatNumber}</Text></Text>
                                        <Text style={styles.metaLine}>🕒 {t('Submitted:')} {fmtDate(item.submittedAt)}</Text>
                                        {item.slaDeadlineAt && (
                                            <Text style={styles.metaLine}>⏱️ {t('SLA Deadline:')} {fmtDate(item.slaDeadlineAt)}</Text>
                                        )}
                                        {item.acceptedAt && (
                                            <Text style={[styles.metaLine, { color: '#15803D', fontWeight: '700' }]}>
                                                ✅ {t('Accepted:')} {fmtDate(item.acceptedAt)} • {t('Status:')} {translateIfKnown(item.complaintStatus, t(item.complaintStatus))}
                                            </Text>
                                        )}
                                        {item.requestStatus === 'TAKEN_BY_OTHER' && item.assignedProviderName && (
                                            <Text style={[styles.metaLine, { color: '#64748B', fontStyle: 'italic' }]}>
                                                {t('Assigned to')} <TranslatedText>{item.assignedProviderName}</TranslatedText>
                                            </Text>
                                        )}
                                        {item.requestStatus === 'REJECTED' && item.rejectionReason && (
                                            <Text style={[styles.metaLine, { color: '#B91C1C' }]}>
                                                {t('Rejection Reason:')} <TranslatedText>{item.rejectionReason}</TranslatedText>
                                            </Text>
                                        )}
                                        {item.residentRating !== null && (
                                            <Text style={[styles.metaLine, { color: '#B45309', fontWeight: '700' }]}>
                                                ⭐ {t('Resident Rating:')} {item.residentRating}/5 {item.residentReview ? <>— "<TranslatedText>{item.residentReview}</TranslatedText>"</> : ''}
                                            </Text>
                                        )}
                                    </View>

                                    {isPending && (
                                        <>
                                            <Divider style={{ marginVertical: 4 }} />
                                            <View style={styles.actionRow}>
                                                <TouchableOpacity
                                                    activeOpacity={0.85}
                                                    disabled={busy}
                                                    style={[styles.acceptBtn, busy && { opacity: 0.6 }]}
                                                    onPress={() => handleAccept(item)}
                                                >
                                                    <MaterialCommunityIcons name="check-circle-outline" size={18} color="#FFFFFF" />
                                                    <Text style={styles.acceptText}>{busy ? t('Assigning...') : t('Accept Request')}</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    activeOpacity={0.85}
                                                    disabled={busy}
                                                    style={styles.rejectBtn}
                                                    onPress={() => { setRejectTarget(item); setRejectReason(''); }}
                                                >
                                                    <MaterialCommunityIcons name="close-circle-outline" size={18} color="#DC2626" />
                                                    <Text style={styles.rejectText}>{t('Reject')}</Text>
                                                </TouchableOpacity>
                                            </View>
                                        </>
                                    )}
                                </Card.Content>
                            </Card>
                        );
                    })
                )}
            </ScrollView>

            <Portal>
                <Dialog visible={!!rejectTarget} onDismiss={() => setRejectTarget(null)}>
                    <Dialog.Title>{t('Reject Complaint Request')}</Dialog.Title>
                    <Dialog.Content>
                        <Text style={{ fontSize: 13, color: '#475569', marginBottom: 10 }}>
                            {t('Request:')} <TranslatedText>{rejectTarget?.title}</TranslatedText>. {t('Other eligible {{category}} workers will still be able to accept it.', { category: t(meta.category) })}
                        </Text>
                        <TextInput
                            label={t('Rejection Reason *')}
                            value={rejectReason}
                            onChangeText={setRejectReason}
                            mode="outlined"
                            multiline
                            numberOfLines={3}
                            placeholder={t('e.g. Unavailable today, outside tool scope')}
                        />
                    </Dialog.Content>
                    <Dialog.Actions>
                        <Button onPress={() => setRejectTarget(null)}>{t('Cancel')}</Button>
                        <Button mode="contained" buttonColor="#DC2626" onPress={handleConfirmReject} loading={!!actingId}>
                            {t('Confirm Reject')}
                        </Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 14, paddingBottom: 32, gap: 12 },
    heroCard: { borderRadius: 18, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
    heroIcon: { width: 52, height: 52, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
    heroTag: { fontSize: 10, fontWeight: '800', color: 'rgba(255,255,255,0.85)', letterSpacing: 0.7 },
    heroTitle: { fontWeight: '900', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: 'rgba(255,255,255,0.9)', marginTop: 2 },
    heroSociety: { fontSize: 11, color: 'rgba(255,255,255,0.8)', marginTop: 2, fontWeight: '600' },
    logoutBtn: { width: 38, height: 38, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.18)', justifyContent: 'center', alignItems: 'center' },
    kpiRow: { flexDirection: 'row', gap: 8 },
    kpiCard: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
    kpiVal: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
    kpiLabel: { fontSize: 11, color: '#475569', fontWeight: '700' },
    emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 14 },
    emptyTitle: { fontSize: 15, fontWeight: '800', color: '#334155', marginTop: 8 },
    emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 4 },
    card: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0' },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6, flexWrap: 'wrap' },
    idText: { fontSize: 12, fontWeight: '800', color: '#64748B' },
    statusChip: { backgroundColor: '#F1F5F9', height: 24 },
    title: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    desc: { fontSize: 13, color: '#334155', lineHeight: 19 },
    photo: { width: 96, height: 96, borderRadius: 10, backgroundColor: '#F1F5F9' },
    metaGrid: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, gap: 3 },
    metaLine: { fontSize: 12, color: '#475569' },
    metaBold: { fontWeight: '700', color: '#0F172A' },
    actionRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
    acceptBtn: {
        flex: 1.5,
        height: 42,
        borderRadius: 10,
        backgroundColor: '#16A34A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    acceptText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    rejectBtn: {
        flex: 1,
        height: 42,
        borderRadius: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    rejectText: { color: '#DC2626', fontWeight: '800', fontSize: 13 },
});
