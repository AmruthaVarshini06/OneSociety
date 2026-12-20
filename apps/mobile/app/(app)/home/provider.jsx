import React, { useState, useEffect, useMemo } from 'react';
import {
    StyleSheet,
    ScrollView,
    View,
    Modal,
    TouchableOpacity,
    RefreshControl,
    Alert,
} from 'react-native';
import { Text, Button, Avatar, TextInput, ActivityIndicator } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../../src/store/auth';
import { getMyProviderDashboard } from '../../../src/services/service-hub-providers';
import { getProviderRequests, respondToRequest } from '../../../src/services/service-hub-requests';
import { getSocket } from '../../../src/services/socket';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';
import { translateIfKnown } from '../../../src/i18n';

const STATUS_STYLE = {
    PENDING: { bg: '#FEF3C7', text: '#B45309', accent: '#D97706' },
    NEGOTIATING: { bg: '#FFEDD5', text: '#C2410C', accent: '#EA580C' },
    REQUESTED: { bg: '#FEF3C7', text: '#B45309', accent: '#D97706' },
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D', accent: '#16A34A' },
    ACTIVE: { bg: '#DCFCE7', text: '#15803D', accent: '#16A34A' },
    IN_PROGRESS: { bg: '#DBEAFE', text: '#1D4ED8', accent: '#2563EB' },
    COMPLETED: { bg: '#F1F5F9', text: '#334155', accent: '#64748B' },
    REJECTED: { bg: '#FEE2E2', text: '#B91C1C', accent: '#DC2626' },
    DECLINED: { bg: '#FEE2E2', text: '#B91C1C', accent: '#DC2626' },
    CANCELLED: { bg: '#F1F5F9', text: '#64748B', accent: '#94A3B8' },
};

function formatServiceLabel(raw) {
    if (!raw) return 'Service Request';
    return String(raw)
        .replace(/-+/g, ' ')
        .replace(/\s*\/\s*/g, ' / ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function ProviderHomeScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const [reqFilter, setReqFilter] = useState('ALL');
    const [rejectModalId, setRejectModalId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');

    const { data: dashboard } = useQuery({
        queryKey: ['external-provider-dashboard', user?.userId],
        queryFn: async () => {
            const res = await getMyProviderDashboard();
            return res.data;
        },
    });

    const { data: requests = [], isLoading, refetch: refetchReqs } = useQuery({
        queryKey: ['provider-inbox-requests'],
        queryFn: async () => {
            const res = await getProviderRequests();
            return Array.isArray(res.data) ? res.data : [];
        },
        refetchInterval: 8000,
    });

    useEffect(() => {
        try {
            const s = getSocket();
            const onUpdate = () => {
                refetchReqs();
            };
            s.on('notification:new', onUpdate);
            s.on('service:chat:message', onUpdate);
            return () => {
                s.off('notification:new', onUpdate);
                s.off('service:chat:message', onUpdate);
            };
        } catch {
            return undefined;
        }
    }, [refetchReqs]);

    const acceptMutation = useMutation({
        mutationFn: async (requestId) => respondToRequest(requestId, { action: 'ACCEPT' }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
            queryClient.invalidateQueries({ queryKey: ['provider-notifications'] });
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const rejectMutation = useMutation({
        mutationFn: async ({ requestId, reason }) =>
            respondToRequest(requestId, { action: 'REJECT', rejectionReason: reason }),
        onSuccess: () => {
            setRejectModalId(null);
            setRejectReason('');
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
            queryClient.invalidateQueries({ queryKey: ['provider-notifications'] });
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const profile = dashboard?.profile;
    const isTutor = profile?.serviceCategory === 'TUTOR';
    const displayName = profile?.name || user?.fullName || user?.username || 'Provider';
    const initials = String(displayName)
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase();

    const needsActionCount = useMemo(
        () =>
            requests.filter((r) =>
                ['PENDING', 'NEGOTIATING', 'REQUESTED'].includes(String(r.status || 'PENDING').toUpperCase())
            ).length,
        [requests]
    );
    const activeCount = useMemo(
        () =>
            requests.filter((r) =>
                ['ACCEPTED', 'ACTIVE', 'IN_PROGRESS'].includes(String(r.status || '').toUpperCase())
            ).length,
        [requests]
    );

    const filteredRequests = useMemo(() => {
        if (reqFilter === 'ALL') return requests;
        if (reqFilter === 'ACTION') {
            return requests.filter((r) =>
                ['PENDING', 'NEGOTIATING', 'REQUESTED'].includes(String(r.status || 'PENDING').toUpperCase())
            );
        }
        if (reqFilter === 'ACTIVE') {
            return requests.filter((r) =>
                ['ACCEPTED', 'ACTIVE', 'IN_PROGRESS'].includes(String(r.status || '').toUpperCase())
            );
        }
        return requests.filter((r) =>
            ['COMPLETED', 'REJECTED', 'DECLINED', 'CANCELLED'].includes(String(r.status || '').toUpperCase())
        );
    }, [requests, reqFilter]);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={
                    <RefreshControl
                        refreshing={isLoading}
                        onRefresh={() => {
                            refetchReqs();
                        }}
                    />
                }
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            {profile?.profilePhotoUrl ? (
                                <Avatar.Image size={52} source={{ uri: profile.profilePhotoUrl }} />
                            ) : (
                                <Avatar.Text
                                    size={52}
                                    label={initials}
                                    style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}
                                    color="#FFFFFF"
                                />
                            )}
                            <View style={{ flex: 1 }}>
                                <Text style={styles.heroEyebrow}>
                                    {isTutor ? t('SERVICEHUB • EXTERNAL TUTOR') : t('SERVICEHUB • EXTERNAL HOUSEMAID')}
                                </Text>
                                <TranslatedText style={styles.heroTitle}>
                                    {displayName}
                                </TranslatedText>
                                <Text style={styles.heroSub}>
                                    {t('Manage resident booking requests, chats, and your verified profile.')}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{requests.length}</Text>
                                <Text style={styles.kpiLbl}>{t('Total Requests')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{needsActionCount}</Text>
                                <Text style={styles.kpiLbl}>{t('Needs Action')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{activeCount}</Text>
                                <Text style={styles.kpiLbl}>{t('Active / Accepted')}</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.sectionHeaderRow}>
                                <Text style={styles.sectionTitle}>
                                    {`${t('Resident Booking Requests')} (${filteredRequests.length})`}
                                </Text>
                                <View style={styles.filterPills}>
                                    {[
                                        { key: 'ALL', label: t('All') },
                                        { key: 'ACTION', label: t('Pending') },
                                        { key: 'ACTIVE', label: t('Active') },
                                        { key: 'CLOSED', label: t('Closed') },
                                    ].map((f) => {
                                        const active = reqFilter === f.key;
                                        return (
                                            <TouchableOpacity
                                                key={f.key}
                                                style={[styles.filterPill, active && styles.filterPillActive]}
                                                onPress={() => setReqFilter(f.key)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.filterPillText,
                                                        active && styles.filterPillTextActive,
                                                    ]}
                                                >
                                                    {f.label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>

                            {isLoading ? (
                                <View style={styles.emptyCard}>
                                    <ActivityIndicator animating color="#1E3A8A" />
                                    <Text style={styles.emptySub}>{t('Loading booking requests...')}</Text>
                                </View>
                            ) : filteredRequests.length === 0 ? (
                                <View style={styles.emptyCard}>
                                    <View style={styles.emptyIconCircle}>
                                        <MaterialCommunityIcons name="inbox-outline" size={30} color="#1E3A8A" />
                                    </View>
                                    <Text style={styles.emptyTitle}>{t('No booking requests found')}</Text>
                                    <Text style={styles.emptySub}>
                                        {t('New resident service requests will appear here.')}
                                    </Text>
                                </View>
                            ) : (
                                <View style={styles.cardsGrid}>
                                    {filteredRequests.map((r) => {
                                        const reqId = r._id || r.id;
                                        const status = String(r.status || 'PENDING').toUpperCase();
                                        const canDecide = ['PENDING', 'NEGOTIATING', 'REQUESTED'].includes(status);
                                        const canChat = !['REJECTED', 'DECLINED', 'CANCELLED'].includes(status);
                                        const st = STATUS_STYLE[status] || {
                                            bg: '#F1F5F9',
                                            text: '#334155',
                                            accent: '#64748B',
                                        };
                                        return (
                                            <View
                                                key={reqId}
                                                style={[styles.requestCard, { borderLeftColor: st.accent }]}
                                            >
                                                <View style={styles.cardTopRow}>
                                                    <View style={styles.flatPill}>
                                                        <MaterialCommunityIcons
                                                            name="home-outline"
                                                            size={14}
                                                            color="#1E3A8A"
                                                        />
                                                        <Text style={styles.flatPillText}>
                                                            {`${t('Flat')} ${r.flatNumber || '-'}`}
                                                        </Text>
                                                    </View>
                                                    <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                                                        <Text style={[styles.statusBadgeText, { color: st.text }]}>
                                                            {translateIfKnown(status, t(status.replace(/_/g, ' ')))}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <View>
                                                    {r.seekerName ? (
                                                        <TranslatedText style={styles.residentName}>{r.seekerName}</TranslatedText>
                                                    ) : (
                                                        <Text style={styles.residentName}>{t('Resident')}</Text>
                                                    )}
                                                    <TranslatedText style={styles.serviceLabel}>
                                                        {translateIfKnown(r.optionSlug || r.category, formatServiceLabel(r.optionSlug || r.category))}
                                                    </TranslatedText>
                                                </View>

                                                <View style={styles.infoBox}>
                                                    {!!(r.description || r.requirementsText) && (
                                                        <View style={styles.infoRow}>
                                                            <MaterialCommunityIcons
                                                                name="text-box-outline"
                                                                size={15}
                                                                color="#64748B"
                                                            />
                                                            <TranslatedText style={styles.infoText}>
                                                                {r.description || r.requirementsText}
                                                            </TranslatedText>
                                                        </View>
                                                    )}
                                                    <View style={styles.infoRow}>
                                                        <MaterialCommunityIcons
                                                            name="calendar-clock-outline"
                                                            size={15}
                                                            color="#64748B"
                                                        />
                                                        <Text style={styles.infoText}>
                                                            {`${r.preferredDate || '-'} • ${r.preferredTime || '-'}`}
                                                        </Text>
                                                    </View>
                                                    {!!r.seekerPhone && (
                                                        <View style={styles.infoRow}>
                                                            <MaterialCommunityIcons
                                                                name="phone-outline"
                                                                size={15}
                                                                color="#64748B"
                                                            />
                                                            <Text style={styles.infoText}>{r.seekerPhone}</Text>
                                                        </View>
                                                    )}
                                                </View>

                                                {!!r.rejectionReason && (
                                                    <View style={styles.rejectReasonBox}>
                                                        <Text style={styles.rejectReasonText}>
                                                            {t('Rejection Reason')}: <TranslatedText style={styles.rejectReasonText}>{r.rejectionReason}</TranslatedText>
                                                        </Text>
                                                    </View>
                                                )}

                                                <View style={styles.actionsRow}>
                                                    {canChat ? (
                                                        <TouchableOpacity
                                                            style={styles.chatBtn}
                                                            activeOpacity={0.85}
                                                            onPress={() => router.push(`/(app)/services/chat/${reqId}`)}
                                                        >
                                                            <MaterialCommunityIcons
                                                                name="chat-outline"
                                                                size={16}
                                                                color="#1E3A8A"
                                                            />
                                                            <Text style={styles.chatBtnText}>
                                                                {r.unreadChatCount > 0
                                                                    ? `${t('Chat')} (${r.unreadChatCount})`
                                                                    : t('Chat')}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    ) : null}
                                                    {canDecide ? (
                                                        <>
                                                            <TouchableOpacity
                                                                style={styles.acceptBtn}
                                                                activeOpacity={0.85}
                                                                disabled={acceptMutation.isPending}
                                                                onPress={() => acceptMutation.mutate(reqId)}
                                                            >
                                                                <MaterialCommunityIcons
                                                                    name="check-circle-outline"
                                                                    size={16}
                                                                    color="#FFFFFF"
                                                                />
                                                                <Text style={styles.acceptBtnText}>{t('Accept')}</Text>
                                                            </TouchableOpacity>
                                                            <TouchableOpacity
                                                                style={styles.rejectBtn}
                                                                activeOpacity={0.85}
                                                                onPress={() => {
                                                                    setRejectModalId(reqId);
                                                                    setRejectReason('');
                                                                }}
                                                            >
                                                                <MaterialCommunityIcons
                                                                    name="close-circle-outline"
                                                                    size={16}
                                                                    color="#DC2626"
                                                                />
                                                                <Text style={styles.rejectBtnText}>{t('Reject')}</Text>
                                                            </TouchableOpacity>
                                                        </>
                                                    ) : null}
                                                </View>
                                            </View>
                                        );
                                    })}
                                </View>
                            )}
                </View>
            </ScrollView>

            <Modal
                visible={!!rejectModalId}
                transparent
                animationType="fade"
                onRequestClose={() => setRejectModalId(null)}
            >
                <View style={styles.modalBg}>
                    <View style={styles.modalBox}>
                        <Text style={styles.modalTitle}>{t('Reject Booking Request')}</Text>
                        <TextInput
                            label={t('Reason (Optional)')}
                            value={rejectReason}
                            onChangeText={setRejectReason}
                            mode="outlined"
                            multiline
                            numberOfLines={3}
                            style={{ marginTop: 10, backgroundColor: '#F8FAFC' }}
                        />
                        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
                            <Button onPress={() => setRejectModalId(null)}>{t('Cancel')}</Button>
                            <Button
                                mode="contained"
                                buttonColor="#DC2626"
                                loading={rejectMutation.isPending}
                                onPress={() =>
                                    rejectMutation.mutate({
                                        requestId: rejectModalId,
                                        reason: rejectReason.trim() || 'Unavailable',
                                    })
                                }
                            >
                                {t('Confirm Reject')}
                            </Button>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { flexGrow: 1, padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 920, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 16,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, color: '#BFDBFE', marginBottom: 2 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 2, lineHeight: 18 },
    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flex: 1,
        minWidth: 130,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    kpiVal: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11.5, fontWeight: '700', color: '#DBEAFE', marginTop: 2 },
    tabBar: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 6,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    tabItem: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 10,
    },
    tabItemActive: { backgroundColor: '#1E3A8A' },
    tabText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    tabTextActive: { color: '#FFFFFF', fontWeight: '800' },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
    },
    sectionTitle: { fontSize: 16.5, fontWeight: '800', color: '#0F172A' },
    filterPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#E2E8F0',
    },
    filterPillActive: { backgroundColor: '#1E3A8A' },
    filterPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        paddingVertical: 36,
        paddingHorizontal: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyIconCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },
    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    requestCard: {
        flex: 1,
        minWidth: 250,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        padding: 16,
        gap: 12,
    },
    cardTopRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    flatPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    flatPillText: { fontSize: 12, fontWeight: '800', color: '#1E3A8A' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    residentName: { fontSize: 16.5, fontWeight: '800', color: '#0F172A' },
    serviceLabel: { fontSize: 13, fontWeight: '700', color: '#1D4ED8', marginTop: 2 },
    infoBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        gap: 6,
    },
    infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    infoText: { flex: 1, fontSize: 13, color: '#334155', lineHeight: 18 },
    rejectReasonBox: {
        backgroundColor: '#FEF2F2',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    rejectReasonText: { fontSize: 12.5, color: '#B91C1C', fontWeight: '600' },
    actionsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    chatBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    chatBtnText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
    acceptBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#15803D',
        borderRadius: 10,
        paddingVertical: 10,
    },
    acceptBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
    rejectBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 10,
        paddingVertical: 10,
    },
    rejectBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },
    markReadPill: {
        backgroundColor: '#EFF6FF',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    markReadText: { fontSize: 12.5, fontWeight: '700', color: '#1E3A8A' },
    notifCard: {
        padding: 14,
        borderRadius: 14,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 4,
    },
    notifUnread: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
    notifTitle: { flex: 1, fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
    unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#1D4ED8', marginTop: 5 },
    notifBody: { fontSize: 13, color: '#475569', lineHeight: 18 },
    notifTime: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
    profileSectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    profileHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    profileIconCircle: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    profileCardTitle: { fontSize: 16.5, fontWeight: '800', color: '#0F172A' },
    profileCardSub: { fontSize: 12.5, color: '#64748B', marginTop: 1 },
    verifiedPill: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    verifiedPillText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
    profileRows: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    profileRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
    profileRowLabel: { fontSize: 12.5, fontWeight: '700', color: '#64748B' },
    profileRowVal: { fontSize: 13.5, fontWeight: '700', color: '#0F172A', textAlign: 'right', flex: 1 },
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#DC2626',
        borderRadius: 12,
        paddingVertical: 13,
    },
    logoutBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
    modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 20 },
    modalBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 20,
        maxWidth: 460,
        width: '100%',
        alignSelf: 'center',
    },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
});
