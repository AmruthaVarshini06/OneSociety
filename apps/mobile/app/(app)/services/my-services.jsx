import React, { useState, useMemo } from 'react';
import {
    StyleSheet,
    ScrollView,
    View,
    RefreshControl,
    Alert,
    TouchableOpacity,
    Platform,
} from 'react-native';
import { Text, ActivityIndicator, Avatar } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getSeekerRequests, cancelRequest } from '../../../src/services/service-hub-requests';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';
import {
    formatLocaleDate,
    formatLocaleNumber,
    translateIfKnown,
    translateServiceCategory,
    translateServiceOption,
} from '../../../src/i18n';

const STATUS_META = {
    REQUESTED: { bg: '#DBEAFE', text: '#1D4ED8', border: '#2563EB', label: 'Requested' },
    PENDING: { bg: '#FEF3C7', text: '#B45309', border: '#D97706', label: 'Pending' },
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D', border: '#16A34A', label: 'Accepted' },
    IN_PROGRESS: { bg: '#E0F2FE', text: '#0369A1', border: '#0284C7', label: 'In Progress' },
    UNDER_DISCUSSION: { bg: '#FFEDD5', text: '#C2410C', border: '#EA580C', label: 'Under Discussion' },
    AGREED: { bg: '#DCFCE7', text: '#15803D', border: '#16A34A', label: 'Agreed' },
    ACTIVE: { bg: '#CCFBF1', text: '#0F766E', border: '#0D9488', label: 'Active' },
    COMPLETED: { bg: '#F1F5F9', text: '#334155', border: '#64748B', label: 'Completed' },
    REJECTED: { bg: '#FEE2E2', text: '#B91C1C', border: '#DC2626', label: 'Rejected' },
    DECLINED: { bg: '#FEE2E2', text: '#B91C1C', border: '#DC2626', label: 'Declined' },
    EXPIRED: { bg: '#F1F5F9', text: '#64748B', border: '#94A3B8', label: 'Expired' },
    CANCELLED: { bg: '#F1F5F9', text: '#64748B', border: '#94A3B8', label: 'Cancelled' },
    TERMINATED: { bg: '#FEE2E2', text: '#991B1B', border: '#DC2626', label: 'Terminated' },
};

const ACTIVE_STATUSES = ['ACCEPTED', 'IN_PROGRESS', 'ACTIVE', 'AGREED'];
const PENDING_STATUSES = ['PENDING', 'REQUESTED', 'UNDER_DISCUSSION'];

function formatTitleCase(text) {
    return String(text || '')
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
}

export default function MyActiveServicesScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [filter, setFilter] = useState('ALL');

    const { data: requests = [], isLoading, refetch, isFetching } = useQuery({
        queryKey: ['my-seeker-requests'],
        queryFn: async () => {
            const res = await getSeekerRequests();
            return Array.isArray(res.data) ? res.data : [];
        },
        refetchInterval: 10000,
    });

    const cancelMutation = useMutation({
        mutationFn: async (id) => cancelRequest(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['my-seeker-requests'] });
            if (Platform.OS !== 'web') {
                Alert.alert(t('Cancelled'), t('Your service request has been cancelled.'));
            }
        },
        onError: (err) => {
            const msg = err?.response?.data?.error || err?.message || t('Failed to cancel request');
            if (Platform.OS === 'web') window.alert(msg);
            else Alert.alert(t('Error'), msg);
        },
    });

    const stats = useMemo(() => {
        const active = requests.filter((r) => ACTIVE_STATUSES.includes(r.status)).length;
        const pending = requests.filter((r) => PENDING_STATUSES.includes(r.status)).length;
        const closed = requests.length - active - pending;
        return { total: requests.length, active, pending, closed };
    }, [requests]);

    const filteredRequests = useMemo(() => {
        if (filter === 'ACTIVE') return requests.filter((r) => ACTIVE_STATUSES.includes(r.status));
        if (filter === 'PENDING') return requests.filter((r) => PENDING_STATUSES.includes(r.status));
        if (filter === 'CLOSED') {
            return requests.filter(
                (r) => !ACTIVE_STATUSES.includes(r.status) && !PENDING_STATUSES.includes(r.status)
            );
        }
        return requests;
    }, [requests, filter]);

    const filterTabs = [
        { key: 'ALL', label: t('All'), count: stats.total },
        { key: 'ACTIVE', label: t('Active'), count: stats.active },
        { key: 'PENDING', label: t('Pending'), count: stats.pending },
        { key: 'CLOSED', label: t('Closed'), count: stats.closed },
    ];

    return (
        <View style={styles.screen}>
            <Stack.Screen options={{ title: t('My Booked Services') }} />
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={isFetching && !isLoading}
                        onRefresh={refetch}
                        colors={['#1E3A8A']}
                    />
                }
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroTextCol}>
                                <Text style={styles.heroEyebrow}>{t('SERVICEHUB • MY BOOKINGS')}</Text>
                                <Text style={styles.heroTitle}>{t('My Booked Services')}</Text>
                                <Text style={styles.heroSub}>
                                    {t('Track your active service requests, negotiations, and locked agreements.')}
                                </Text>
                            </View>
                            <View style={styles.heroActions}>
                                <TouchableOpacity
                                    style={styles.refreshBtn}
                                    activeOpacity={0.8}
                                    onPress={refetch}
                                >
                                    <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiValue}>{stats.total}</Text>
                                <Text style={styles.kpiLabel}>{t('Total')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiValue}>{stats.active}</Text>
                                <Text style={styles.kpiLabel}>{t('Active')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiValue}>{stats.pending}</Text>
                                <Text style={styles.kpiLabel}>{t('Pending')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiValue}>{stats.closed}</Text>
                                <Text style={styles.kpiLabel}>{t('Closed')}</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.filterBar}>
                        {filterTabs.map((tab) => {
                            const active = filter === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    style={[styles.filterPill, active && styles.filterPillActive]}
                                    activeOpacity={0.85}
                                    onPress={() => setFilter(tab.key)}
                                >
                                    <Text style={[styles.filterText, active && styles.filterTextActive]}>
                                        {tab.label} ({tab.count})
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {isLoading ? (
                        <View style={styles.stateCard}>
                            <ActivityIndicator animating size="large" color="#1E3A8A" />
                            <Text style={styles.stateSub}>{t('Loading service bookings...')}</Text>
                        </View>
                    ) : filteredRequests.length === 0 ? (
                        <View style={styles.stateCard}>
                            <View style={styles.emptyIconWrap}>
                                <MaterialCommunityIcons name="calendar-blank-outline" size={32} color="#1E3A8A" />
                            </View>
                            <Text style={styles.stateTitle}>
                                {requests.length === 0
                                    ? t('No active service bookings')
                                    : t('No bookings in this filter')}
                            </Text>
                            <Text style={styles.stateSub}>
                                {requests.length === 0
                                    ? t('Browse categories and request help from verified neighbours and external experts.')
                                    : t('Try switching to All or another status tab above.')}
                            </Text>
                            {requests.length === 0 ? (
                                <TouchableOpacity
                                    style={styles.emptyCtaBtn}
                                    activeOpacity={0.85}
                                    onPress={() => router.push('/(app)/services')}
                                >
                                    <Text style={styles.emptyCtaText}>{t('Browse Services')}</Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    ) : (
                        <View style={styles.cardsGrid}>
                            {filteredRequests.map((req, idx) => {
                                const reqId = req.id || req._id;
                                const st = STATUS_META[req.status] || {
                                    bg: '#F1F5F9',
                                    text: '#334155',
                                    border: '#94A3B8',
                                    label: String(req.status || 'ACTIVE').replace(/_/g, ' '),
                                };
                                const providerName =
                                    req.provider_name || req.providerProfileId?.name || t('Service Provider');
                                const isNeighbour =
                                    (req.provider_type || req.providerProfileId?.providerType) === 'INTERNAL';
                                const rawService = req.category
                                    ? translateServiceCategory(req.category)
                                    : req.optionSlug
                                    ? translateServiceOption(req.optionSlug)
                                    : '-';
                                const serviceLabel = formatTitleCase(rawService);
                                const schedule = req.schedule || {};
                                const slotText =
                                    schedule.time ||
                                    (req.dailyTimeSlot?.from
                                        ? `${req.dailyTimeSlot.from} – ${req.dailyTimeSlot.to}`
                                        : '—');
                                const daysText =
                                    Array.isArray(schedule.days) && schedule.days.length > 0
                                        ? schedule.days.map((day) => t(day)).join(', ')
                                        : '';
                                const rawDate = req.startDate || req.created_at || req.createdAt;
                                const dateText =
                                    rawDate && !Number.isNaN(new Date(rawDate).getTime())
                                        ? formatLocaleDate(rawDate)
                                        : '';
                                const preferredDateLabel =
                                    req.preferredDate ||
                                    `${dateText || '—'}${
                                        req.endDate
                                            ? ` ${t('to')} ${formatLocaleDate(req.endDate)}`
                                            : ` ${t('(Ongoing)')}`
                                    }`;
                                const rateRs = req.rate_paise ? Math.round(Number(req.rate_paise) / 100) : 0;
                                const initials =
                                    String(providerName)
                                        .trim()
                                        .split(/\s+/)
                                        .slice(0, 2)
                                        .map((w) => w[0])
                                        .join('')
                                        .toUpperCase() || 'SP';
                                const rejectionReason = req.rejectionReason || req.rejection_reason;

                                return (
                                    <View
                                        key={reqId || idx}
                                        style={[styles.card, { borderLeftColor: st.border }]}
                                    >
                                        <View style={styles.cardHeader}>
                                            <Avatar.Text
                                                size={42}
                                                label={initials}
                                                style={{ backgroundColor: isNeighbour ? '#15803D' : '#1E3A8A' }}
                                                color="#FFFFFF"
                                            />
                                            <View style={styles.headerMeta}>
                                                <TranslatedText style={styles.providerName}>
                                                    {providerName}
                                                </TranslatedText>
                                                <View style={styles.subBadgeRow}>
                                                    <MaterialCommunityIcons
                                                        name={isNeighbour ? 'home-heart' : 'briefcase-check-outline'}
                                                        size={13}
                                                        color={isNeighbour ? '#15803D' : '#1D4ED8'}
                                                    />
                                                    <Text
                                                        style={[
                                                            styles.roleText,
                                                            { color: isNeighbour ? '#15803D' : '#1D4ED8' },
                                                        ]}
                                                    >
                                                        {isNeighbour ? t('Neighbour') : t('External Professional')}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                                                <Text style={[styles.statusText, { color: st.text }]}>
                                                    {t(st.label)}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.detailsBox}>
                                            <View style={styles.detailRow}>
                                                <MaterialCommunityIcons name="wrench-outline" size={15} color="#1E3A8A" />
                                                <Text style={styles.detailLabel}>{t('Service')}:</Text>
                                                <Text style={styles.detailValue}>
                                                    {serviceLabel}
                                                </Text>
                                            </View>
                                            <View style={styles.detailRow}>
                                                <MaterialCommunityIcons name="clock-outline" size={15} color="#475569" />
                                                <Text style={styles.detailLabel}>{t('Slot')}:</Text>
                                                <Text style={styles.detailValue}>
                                                    {slotText}
                                                    {daysText ? ` • ${daysText}` : ''}
                                                </Text>
                                            </View>
                                            <View style={styles.detailRow}>
                                                <MaterialCommunityIcons name="calendar-outline" size={15} color="#475569" />
                                                <Text style={styles.detailLabel}>{t('Date')}:</Text>
                                                <Text style={styles.detailValue}>
                                                    {preferredDateLabel}
                                                </Text>
                                            </View>
                                            {rateRs > 0 ? (
                                                <View style={styles.detailRow}>
                                                    <MaterialCommunityIcons name="currency-inr" size={15} color="#15803D" />
                                                    <Text style={styles.detailLabel}>{t('Rate')}:</Text>
                                                    <Text style={[styles.detailValue, { color: '#15803D' }]}>
                                                        ₹{formatLocaleNumber(rateRs)} /{' '}
                                                        {translateIfKnown(
                                                            req.frequency || 'MONTHLY',
                                                            req.frequency || 'MONTHLY'
                                                        )}
                                                    </Text>
                                                </View>
                                            ) : null}
                                        </View>

                                        {rejectionReason ? (
                                            <View style={styles.rejectBox}>
                                                <MaterialCommunityIcons
                                                    name="alert-circle-outline"
                                                    size={15}
                                                    color="#B91C1C"
                                                />
                                                <Text style={styles.rejectText}>
                                                    {t('Rejection Reason: {{reason}}', { reason: rejectionReason })}
                                                </Text>
                                            </View>
                                        ) : null}

                                        <View style={styles.btnRow}>
                                            <TouchableOpacity
                                                style={styles.outlineBtn}
                                                activeOpacity={0.85}
                                                onPress={() => router.push(`/(app)/services/request/${reqId}`)}
                                            >
                                                <MaterialCommunityIcons
                                                    name="information-outline"
                                                    size={15}
                                                    color="#1E3A8A"
                                                />
                                                <Text style={styles.outlineBtnText}>{t('Details')}</Text>
                                            </TouchableOpacity>

                                            {!['REJECTED', 'DECLINED', 'CANCELLED'].includes(req.status) ? (
                                                <TouchableOpacity
                                                    style={styles.primaryBtn}
                                                    activeOpacity={0.85}
                                                    onPress={() => router.push(`/(app)/services/chat/${reqId}`)}
                                                >
                                                    <MaterialCommunityIcons name="chat-outline" size={15} color="#FFFFFF" />
                                                    <Text style={styles.primaryBtnText}>
                                                        {req.unreadChatCount > 0
                                                            ? t('Chat ({{count}})', { count: req.unreadChatCount })
                                                            : t('Chat')}
                                                    </Text>
                                                </TouchableOpacity>
                                            ) : null}

                                            {req.agreedAgreementId ? (
                                                <TouchableOpacity
                                                    style={styles.outlineBtn}
                                                    activeOpacity={0.85}
                                                    onPress={() =>
                                                        router.push(`/(app)/services/agreements/${req.agreedAgreementId}`)
                                                    }
                                                >
                                                    <MaterialCommunityIcons
                                                        name="file-document-outline"
                                                        size={15}
                                                        color="#1E3A8A"
                                                    />
                                                    <Text style={styles.outlineBtnText}>{t('Agreement')}</Text>
                                                </TouchableOpacity>
                                            ) : null}

                                            {['PENDING', 'REQUESTED'].includes(req.status) ? (
                                                <TouchableOpacity
                                                    style={styles.dangerBtn}
                                                    activeOpacity={0.85}
                                                    disabled={cancelMutation.isPending}
                                                    onPress={() => cancelMutation.mutate(reqId)}
                                                >
                                                    <MaterialCommunityIcons
                                                        name="close-circle-outline"
                                                        size={15}
                                                        color="#DC2626"
                                                    />
                                                    <Text style={styles.dangerBtnText}>{t('Cancel')}</Text>
                                                </TouchableOpacity>
                                            ) : null}

                                            {['ACTIVE', 'COMPLETED'].includes(req.status) ? (
                                                <TouchableOpacity
                                                    style={styles.rateBtn}
                                                    activeOpacity={0.85}
                                                    onPress={() =>
                                                        router.push({
                                                            pathname: `/(app)/services/reviews/${reqId}`,
                                                            params: { agreementId: req.agreedAgreementId },
                                                        })
                                                    }
                                                >
                                                    <MaterialCommunityIcons name="star-outline" size={15} color="#FFFFFF" />
                                                    <Text style={styles.primaryBtnText}>{t('Rate')}</Text>
                                                </TouchableOpacity>
                                            ) : null}
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: '#F1F5F9' },
    container: { flex: 1 },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 12,
    },
    heroTextCol: { flex: 1, minWidth: 220 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1 },
    heroTitle: { fontSize: 23, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 4, lineHeight: 19 },
    heroActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    browseBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 13,
        paddingVertical: 9,
        borderRadius: 10,
    },
    browseBtnText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
    refreshBtn: {
        width: 38,
        height: 38,
        borderRadius: 10,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flexGrow: 1,
        flexBasis: 120,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 11,
        paddingHorizontal: 14,
    },
    kpiValue: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    kpiLabel: { fontSize: 12, color: '#DBEAFE', fontWeight: '600', marginTop: 2 },

    filterBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 6,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    filterPill: {
        flexGrow: 1,
        flexBasis: 90,
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderRadius: 10,
        alignItems: 'center',
    },
    filterPillActive: { backgroundColor: '#1E3A8A' },
    filterText: { fontSize: 12, fontWeight: '700', color: '#64748B', textAlign: 'center' },
    filterTextActive: { color: '#FFFFFF', fontWeight: '800' },

    stateCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 36,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyIconWrap: {
        width: 58,
        height: 58,
        borderRadius: 16,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    stateTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    stateSub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 380, lineHeight: 19 },
    emptyCtaBtn: {
        backgroundColor: '#1E3A8A',
        paddingHorizontal: 18,
        paddingVertical: 11,
        borderRadius: 11,
        marginTop: 8,
    },
    emptyCtaText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },

    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    card: {
        flexGrow: 1,
        flexShrink: 1,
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
    },
    cardHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
    headerMeta: { flex: 1, minWidth: 150, gap: 2 },
    providerName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    subBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    roleText: { fontSize: 12, fontWeight: '700' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusText: { fontSize: 11, fontWeight: '800' },

    detailsBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 7,
    },
    detailRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    detailLabel: { fontSize: 12, fontWeight: '700', color: '#64748B' },
    detailValue: { flex: 1, fontSize: 13, fontWeight: '700', color: '#0F172A' },

    rejectBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: '#FEF2F2',
        borderColor: '#FECACA',
        borderWidth: 1,
        borderRadius: 10,
        padding: 10,
    },
    rejectText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#B91C1C' },

    btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 'auto' },
    outlineBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    outlineBtnText: { fontSize: 12, fontWeight: '800', color: '#1E3A8A' },
    primaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#1E3A8A',
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 10,
    },
    primaryBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
    dangerBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    dangerBtnText: { fontSize: 12, fontWeight: '800', color: '#DC2626' },
    rateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#16A34A',
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 10,
    },
});
