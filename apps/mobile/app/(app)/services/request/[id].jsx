import React from 'react';
import {
    StyleSheet,
    ScrollView,
    View,
    Alert,
    Platform,
    TouchableOpacity,
    RefreshControl,
} from 'react-native';
import { Text, ActivityIndicator, Avatar } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getRequest, respondToRequest, cancelRequest } from '../../../../src/services/service-hub-requests';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import {
    formatLocaleDate,
    formatLocaleNumber,
    translateIfKnown,
    translateServiceCategory,
    translateServiceOption,
} from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';

const STATUS_META = {
    REQUESTED: { bg: '#DBEAFE', text: '#1D4ED8', label: 'Requested' },
    PENDING: { bg: '#FEF3C7', text: '#B45309', label: 'Pending' },
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D', label: 'Accepted' },
    IN_PROGRESS: { bg: '#E0F2FE', text: '#0369A1', label: 'In Progress' },
    REJECTED: { bg: '#FEE2E2', text: '#B91C1C', label: 'Rejected' },
    UNDER_DISCUSSION: { bg: '#FFEDD5', text: '#C2410C', label: 'Under Discussion' },
    AGREED: { bg: '#DCFCE7', text: '#15803D', label: 'Agreed' },
    ACTIVE: { bg: '#CCFBF1', text: '#0F766E', label: 'Active' },
    COMPLETED: { bg: '#F1F5F9', text: '#334155', label: 'Completed' },
    DECLINED: { bg: '#FEE2E2', text: '#B91C1C', label: 'Declined' },
    EXPIRED: { bg: '#F1F5F9', text: '#64748B', label: 'Expired' },
    CANCELLED: { bg: '#F1F5F9', text: '#64748B', label: 'Cancelled' },
    TERMINATED: { bg: '#FEE2E2', text: '#991B1B', label: 'Terminated' },
};

function formatTitleCase(text) {
    return String(text || '')
        .replace(/_/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
}

export default function ServiceRequestDetailScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const currentUser = useAuthStore((s) => s.user);

    const { data: request, isLoading, refetch, isFetching } = useQuery({
        queryKey: ['service-request', id],
        queryFn: async () => {
            const res = await getRequest(id);
            return res.data;
        },
        enabled: !!id,
    });

    const acceptMutation = useMutation({
        mutationFn: async () => respondToRequest(id, { action: 'ACCEPT' }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['service-request', id] });
            router.push(`/(app)/services/chat/${id}`);
        },
    });

    const declineMutation = useMutation({
        mutationFn: async (reason) => respondToRequest(id, { action: 'DECLINE', declineReason: reason }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['service-request', id] });
            if (Platform.OS !== 'web') Alert.alert(t('Declined'), t('Request has been declined.'));
        },
    });

    const cancelMutation = useMutation({
        mutationFn: async () => cancelRequest(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['service-request', id] });
            queryClient.invalidateQueries({ queryKey: ['my-seeker-requests'] });
            if (Platform.OS !== 'web') Alert.alert(t('Cancelled'), t('Your request has been cancelled.'));
        },
    });

    if (isLoading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator animating size="large" color="#1E3A8A" />
                <Text style={styles.loadingText}>{t('Loading request details...')}</Text>
            </View>
        );
    }

    if (!request) {
        return (
            <View style={styles.center}>
                <View style={styles.emptyCard}>
                    <MaterialCommunityIcons name="file-alert-outline" size={32} color="#64748B" />
                    <Text style={styles.emptyTitle}>{t('Request not found')}</Text>
                </View>
            </View>
        );
    }

    const isSeeker = (request.seekerId || request.seeker_id)?.toString() === currentUser?.userId;
    const isProvider = (request.providerUserId || request.provider_user_id)?.toString() === currentUser?.userId;
    const st = STATUS_META[request.status] || {
        bg: '#F1F5F9',
        text: '#334155',
        label: formatTitleCase(request.status || 'ACTIVE'),
    };
    const providerName = request.provider_name || request.providerProfileId?.name || t('Service Provider');
    const isNeighbour = (request.provider_type || request.providerProfileId?.providerType) === 'INTERNAL';

    const rawCat = request.category || request.categorySlug || '-';
    const categoryLabel = formatTitleCase(translateServiceCategory(rawCat));
    const rawOpt = request.optionSlug || request.category || '-';
    const optionLabel = formatTitleCase(
        request.optionSlug
            ? translateServiceOption(request.optionSlug)
            : translateServiceCategory(rawOpt)
    );
    const rawDur = request.workType || request.frequency || 'MONTHLY';
    const durationLabel = formatTitleCase(translateIfKnown(rawDur, rawDur));

    const schedule = request.schedule || {};
    const slotText =
        schedule.time ||
        (request.dailyTimeSlot?.from ? `${request.dailyTimeSlot.from} – ${request.dailyTimeSlot.to}` : '—');
    const daysText =
        Array.isArray(schedule.days) && schedule.days.length > 0
            ? schedule.days.map((day) => t(day)).join(', ')
            : '';

    const rawDate = request.startDate || request.created_at || request.createdAt;
    const dateText =
        rawDate && !Number.isNaN(new Date(rawDate).getTime()) ? formatLocaleDate(rawDate) : '—';
    const flatLabel = request.flat_code || request.flatNumber || request.seekerFlatCode || '—';
    const ratePaise = request.rate_paise || request.proposedBudgetPaise;
    const rateRs = ratePaise ? Math.round(Number(ratePaise) / 100) : 0;
    const scopeText = request.requirementsText || request.details || t('Standard service scope as agreed.');
    const initials =
        String(providerName)
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join('')
            .toUpperCase() || 'SP';
    const showPhones = Boolean(
        request.phoneNumbersRevealed ||
            (['UNDER_DISCUSSION', 'AGREED', 'ACTIVE'].includes(request.status) &&
                (request.provider_phone || request.seekerPhone))
    );
    const rejectReason = request.declineReason || request.rejectionReason || request.rejection_reason;

    const detailTiles = [
        { icon: 'tag-outline', label: t('Category'), value: categoryLabel },
        { icon: 'wrench-outline', label: t('Service Option'), value: optionLabel, highlight: '#1D4ED8' },
        { icon: 'repeat', label: t('Duration Type'), value: durationLabel },
        {
            icon: 'clock-outline',
            label: t('Schedule Slot'),
            value: `${slotText}${daysText ? ` • ${daysText}` : ''}`,
        },
        {
            icon: 'calendar-outline',
            label: t('Dates'),
            value: `${dateText}${request.endDate ? ` ${t('to')} ${formatLocaleDate(request.endDate)}` : ` ${t('(Ongoing)')}`}`,
        },
        { icon: 'home-outline', label: t('Flat Number'), value: flatLabel },
    ];

    if (rateRs > 0) {
        detailTiles.push({
            icon: 'currency-inr',
            label: t('Agreed Rate'),
            value: `₹${formatLocaleNumber(rateRs)} / ${formatTitleCase(
                translateIfKnown(request.frequency || 'MONTHLY', request.frequency || 'MONTHLY')
            )}`,
            highlight: '#15803D',
        });
    }

    return (
        <View style={styles.screen}>
            <Stack.Screen options={{ title: t('Request Details') }} />
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} colors={['#1E3A8A']} />
                }
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <Avatar.Text
                                size={50}
                                label={initials}
                                style={{ backgroundColor: isNeighbour ? '#15803D' : 'rgba(255,255,255,0.18)' }}
                                color="#FFFFFF"
                            />
                            <View style={styles.heroTextCol}>
                                <Text style={styles.heroEyebrow}>{t('SERVICEHUB • REQUEST DETAILS')}</Text>
                                <TranslatedText style={styles.heroTitle}>{providerName}</TranslatedText>
                                <View style={styles.roleRow}>
                                    <MaterialCommunityIcons
                                        name={isNeighbour ? 'home-heart' : 'briefcase-check-outline'}
                                        size={14}
                                        color="#DBEAFE"
                                    />
                                    <Text style={styles.heroSub}>
                                        {isNeighbour ? t('Neighbour') : t('External Professional')}
                                    </Text>
                                </View>
                            </View>
                            <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                                <Text style={[styles.statusBadgeText, { color: st.text }]}>
                                    {t(st.label)}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {request.status === 'REQUESTED' || request.status === 'PENDING' ? (
                        <View style={styles.pendingBanner}>
                            <MaterialCommunityIcons name="timer-sand" size={18} color="#B45309" />
                            <Text style={styles.pendingBannerText}>
                                {t('Awaiting provider response. Request expires in 24 hours if unaccepted.')}
                            </Text>
                        </View>
                    ) : null}

                    {rejectReason ? (
                        <View style={styles.rejectBanner}>
                            <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B91C1C" />
                            <Text style={styles.rejectBannerText}>
                                {t('Reason: {{reason}}', { reason: rejectReason })}
                            </Text>
                        </View>
                    ) : null}

                    {showPhones ? (
                        <View style={styles.phoneCard}>
                            <View style={styles.phoneHeaderRow}>
                                <MaterialCommunityIcons name="phone-check-outline" size={18} color="#15803D" />
                                <Text style={styles.phoneTitle}>{t('Contact Phone Numbers Unlocked')}</Text>
                            </View>
                            <View style={styles.phoneList}>
                                {request.provider_phone ? (
                                    <Text style={styles.phoneItem}>
                                        <TranslatedText style={styles.phoneItem}>{providerName}</TranslatedText>: {request.provider_phone}
                                    </Text>
                                ) : null}
                                {(request.seekerName || request.seeker_name) &&
                                (request.seekerPhone || request.seeker_phone) ? (
                                    <Text style={styles.phoneItem}>
                                        {t('Seeker')}: <TranslatedText style={styles.phoneItem}>{request.seekerName || request.seeker_name}</TranslatedText> ({request.seekerPhone || request.seeker_phone})
                                    </Text>
                                ) : null}
                            </View>
                            <Text style={styles.phoneHint}>
                                {t('Numbers are unlocked during negotiation and active work, and hidden 3 days after completion.')}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.privacyBanner}>
                            <MaterialCommunityIcons name="shield-lock-outline" size={17} color="#475569" />
                            <Text style={styles.privacyText}>
                                {t('Phone numbers are masked for privacy until terms are opened for negotiation.')}
                            </Text>
                        </View>
                    )}

                    <View style={styles.card}>
                        <View style={styles.sectionHeader}>
                            <MaterialCommunityIcons name="clipboard-text-outline" size={19} color="#1E3A8A" />
                            <Text style={styles.sectionTitle}>{t('Service Details')}</Text>
                        </View>

                        <View style={styles.detailsGrid}>
                            {detailTiles.map((item) => (
                                <View key={item.label} style={styles.detailTile}>
                                    <View style={styles.tileTopRow}>
                                        <MaterialCommunityIcons
                                            name={item.icon}
                                            size={15}
                                            color={item.highlight || '#1E3A8A'}
                                        />
                                        <Text style={styles.detailKey}>{item.label}</Text>
                                    </View>
                                    <Text
                                        style={[
                                            styles.detailVal,
                                            item.highlight ? { color: item.highlight } : null,
                                        ]}
                                    >
                                        {item.value}
                                    </Text>
                                </View>
                            ))}
                        </View>

                        <View style={styles.scopeBox}>
                            <Text style={styles.detailKey}>{t('Requirements / Scope')}</Text>
                            <TranslatedText style={styles.scopeText}>{scopeText}</TranslatedText>
                        </View>
                    </View>

                    <View style={styles.actionWrap}>
                        {isProvider && (request.status === 'REQUESTED' || request.status === 'PENDING') ? (
                            <View style={styles.providerActionsRow}>
                                <TouchableOpacity
                                    style={[styles.acceptBtn, acceptMutation.isPending && { opacity: 0.7 }]}
                                    activeOpacity={0.85}
                                    disabled={acceptMutation.isPending}
                                    onPress={() => acceptMutation.mutate()}
                                >
                                    <MaterialCommunityIcons name="check-circle-outline" size={18} color="#FFFFFF" />
                                    <Text style={styles.primaryBtnText}>{t('Accept & Start Chat')}</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.declineBtn}
                                    activeOpacity={0.85}
                                    onPress={() => {
                                        if (Alert.prompt) {
                                            Alert.prompt(t('Decline Request'), t('Enter reason for declining:'), (reason) =>
                                                declineMutation.mutate(reason || t('Unavailable for this time slot'))
                                            );
                                        } else {
                                            declineMutation.mutate(t('Unavailable for this time slot'));
                                        }
                                    }}
                                >
                                    <MaterialCommunityIcons name="close-circle-outline" size={18} color="#DC2626" />
                                    <Text style={styles.declineBtnText}>{t('Decline')}</Text>
                                </TouchableOpacity>
                            </View>
                        ) : null}

                        {!['REJECTED', 'DECLINED', 'CANCELLED'].includes(request.status) ? (
                            <TouchableOpacity
                                style={styles.chatBtn}
                                activeOpacity={0.85}
                                onPress={() => router.push(`/(app)/services/chat/${id}`)}
                            >
                                <MaterialCommunityIcons name="chat-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('Open Negotiation Chat & Offer')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {request.agreedAgreementId ? (
                            <TouchableOpacity
                                style={styles.agreementBtn}
                                activeOpacity={0.85}
                                onPress={() =>
                                    router.push(`/(app)/services/agreements/${request.agreedAgreementId}`)
                                }
                            >
                                <MaterialCommunityIcons name="file-document-outline" size={18} color="#1E3A8A" />
                                <Text style={styles.agreementBtnText}>{t('View Locked Agreement')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {isSeeker && ['REQUESTED', 'UNDER_DISCUSSION'].includes(request.status) ? (
                            <TouchableOpacity
                                style={styles.cancelBtn}
                                activeOpacity={0.85}
                                onPress={() => {
                                    if (Platform.OS === 'web') {
                                        cancelMutation.mutate();
                                    } else {
                                        Alert.alert(
                                            t('Cancel Request'),
                                            t('Are you sure you want to cancel this service request?'),
                                            [
                                                { text: t('No') },
                                                {
                                                    text: t('Yes, Cancel'),
                                                    style: 'destructive',
                                                    onPress: () => cancelMutation.mutate(),
                                                },
                                            ]
                                        );
                                    }
                                }}
                            >
                                <MaterialCommunityIcons name="close-circle-outline" size={17} color="#DC2626" />
                                <Text style={styles.declineBtnText}>{t('Cancel Request')}</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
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
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9', padding: 24 },
    loadingText: { marginTop: 12, color: '#64748B', fontWeight: '600' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14 },
    heroTextCol: { flex: 1, minWidth: 180 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1 },
    heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    roleRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
    heroSub: { fontSize: 13, color: '#DBEAFE', fontWeight: '600' },
    statusBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
    statusBadgeText: { fontSize: 12, fontWeight: '800' },

    pendingBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 13,
        padding: 13,
    },
    pendingBannerText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#92400E' },

    rejectBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 13,
        padding: 13,
    },
    rejectBannerText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#B91C1C' },

    phoneCard: {
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#86EFAC',
        borderRadius: 14,
        padding: 14,
        gap: 6,
    },
    phoneHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    phoneTitle: { fontSize: 14, fontWeight: '800', color: '#15803D' },
    phoneList: { gap: 3, marginTop: 2 },
    phoneItem: { fontSize: 13, fontWeight: '700', color: '#14532D' },
    phoneHint: { fontSize: 12, color: '#166534', marginTop: 2 },

    privacyBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 13,
        padding: 13,
    },
    privacyText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#64748B' },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    detailTile: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 230,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
        gap: 4,
    },
    tileTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    detailKey: {
        fontSize: 11,
        fontWeight: '800',
        color: '#64748B',
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    detailVal: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    scopeBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 13,
        gap: 5,
    },
    scopeText: { fontSize: 14, color: '#1E293B', lineHeight: 20 },

    actionWrap: { gap: 10 },
    providerActionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    acceptBtn: {
        flexGrow: 1,
        flexBasis: 200,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#16A34A',
        paddingVertical: 13,
        borderRadius: 12,
    },
    declineBtn: {
        flexGrow: 1,
        flexBasis: 140,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingVertical: 13,
        borderRadius: 12,
    },
    declineBtnText: { fontSize: 14, fontWeight: '800', color: '#DC2626' },
    chatBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        paddingVertical: 13,
        borderRadius: 12,
    },
    primaryBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
    agreementBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingVertical: 12,
        borderRadius: 12,
    },
    agreementBtnText: { fontSize: 14, fontWeight: '800', color: '#1E3A8A' },
    cancelBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingVertical: 12,
        borderRadius: 12,
    },
});
