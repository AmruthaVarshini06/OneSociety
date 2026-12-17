import React from 'react';
import { StyleSheet, ScrollView, View, Alert, Platform } from 'react-native';
import { Card, Text, Button, Divider, ActivityIndicator, Avatar, Chip } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getRequest, respondToRequest, cancelRequest } from '../../../../src/services/service-hub-requests';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber, translateIfKnown, translateServiceCategory, translateServiceOption } from '../../../../src/i18n';
const STATUS_COLORS = {
    REQUESTED: { bg: '#DBEAFE', text: '#1D4ED8' },
    PENDING: { bg: '#FEF3C7', text: '#B45309' },
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D' },
    IN_PROGRESS: { bg: '#E0F2FE', text: '#0369A1' },
    REJECTED: { bg: '#FEE2E2', text: '#B91C1C' },
    UNDER_DISCUSSION: { bg: '#FFEDD5', text: '#C2410C' },
    AGREED: { bg: '#DCFCE7', text: '#15803D' },
    ACTIVE: { bg: '#CCFBF1', text: '#0F766E' },
    COMPLETED: { bg: '#F1F5F9', text: '#334155' },
    DECLINED: { bg: '#FEE2E2', text: '#B91C1C' },
    EXPIRED: { bg: '#F1F5F9', text: '#64748B' },
    CANCELLED: { bg: '#F1F5F9', text: '#64748B' },
    TERMINATED: { bg: '#FEE2E2', text: '#991B1B' },
};
export default function ServiceRequestDetailScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const currentUser = useAuthStore((s) => s.user);
    const { data: request, isLoading } = useQuery({
        queryKey: ['service-request', id],
        queryFn: async () => {
            const res = await getRequest(id);
            return res.data;
        },
        enabled: !!id,
    });
    const acceptMutation = useMutation({
        mutationFn: async () => {
            return respondToRequest(id, { action: 'ACCEPT' });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['service-request', id] });
            router.push(`/(app)/services/chat/${id}`);
        },
    });
    const declineMutation = useMutation({
        mutationFn: async (reason) => {
            return respondToRequest(id, { action: 'DECLINE', declineReason: reason });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['service-request', id] });
            Alert.alert(t('Declined'), t('Request has been declined.'));
        },
    });
    const cancelMutation = useMutation({
        mutationFn: async () => {
            return cancelRequest(id);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['service-request', id] });
            Alert.alert(t('Cancelled'), t('Your request has been cancelled.'));
        },
    });
    if (isLoading) {
        return (<View style={styles.center}>
        <ActivityIndicator animating={true} size="large"/>
      </View>);
    }
    if (!request) {
        return (<View style={styles.center}>
        <Text variant="titleMedium">{t('Request not found')}</Text>
      </View>);
    }
    const isSeeker = (request.seekerId || request.seeker_id)?.toString() === currentUser?.userId;
    const isProvider = (request.providerUserId || request.provider_user_id)?.toString() === currentUser?.userId;
    const color = STATUS_COLORS[request.status] || { bg: '#F1F5F9', text: '#334155' };
    const providerName = request.provider_name || request.providerProfileId?.name || t('Service Provider');
    const isNeighbour = (request.provider_type || request.providerProfileId?.providerType) === 'INTERNAL';
    const rawCat = request.category || request.categorySlug || '-';
    const categoryLabel = translateServiceCategory(rawCat);
    const rawOpt = request.optionSlug || request.category || '-';
    const optionLabel = request.optionSlug
        ? translateServiceOption(request.optionSlug)
        : translateServiceCategory(rawOpt);
    const rawDur = request.workType || request.frequency || 'MONTHLY';
    const durationLabel = translateIfKnown(rawDur, rawDur);
    const schedule = request.schedule || {};
    const slotText = schedule.time || (request.dailyTimeSlot?.from ? `${request.dailyTimeSlot.from} - ${request.dailyTimeSlot.to}` : '-');
    const daysText = Array.isArray(schedule.days) && schedule.days.length > 0 ? schedule.days.map((day) => t(day)).join(', ') : '';
    const rawDate = request.startDate || request.created_at || request.createdAt;
    const dateText = rawDate && !Number.isNaN(new Date(rawDate).getTime()) ? formatLocaleDate(rawDate) : '-';
    const flatLabel = request.flat_code || request.flatNumber || request.seekerFlatCode || '-';
    const ratePaise = request.rate_paise || request.proposedBudgetPaise;
    const rateRs = ratePaise ? Math.round(Number(ratePaise) / 100) : null;
    const scopeText = request.requirementsText || request.details || t('Standard service scope as agreed.');
    const initials = String(providerName).trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'SP';
    const showPhones = Boolean(request.phoneNumbersRevealed || (['UNDER_DISCUSSION', 'AGREED', 'ACTIVE'].includes(request.status) && (request.provider_phone || request.seekerPhone)));
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.innerWrap}>
        <Card style={styles.card} mode="elevated">
          <Card.Content style={{ gap: 12 }}>
            <View style={styles.topRow}>
              <Avatar.Text size={48} label={initials} style={{ backgroundColor: isNeighbour ? '#15803D' : '#1E3A8A' }} color="#FFFFFF"/>
              <View style={{ flex: 1 }}>
                <Text variant="titleLarge" style={styles.providerTitle}>{providerName}</Text>
                <Text variant="bodySmall" style={{ color: isNeighbour ? '#15803D' : '#1D4ED8', fontWeight: '700' }}>
                  {isNeighbour ? t('🏡 Neighbour') : t('👤 External Professional')}
                </Text>
              </View>
              <Chip style={{ backgroundColor: color.bg }} textStyle={{ color: color.text, fontWeight: '800', fontSize: 12 }}>
                {t('STATUS: {{status}}', { status: t(String(request.status || 'ACTIVE').replace(/_/g, ' ')) })}
              </Chip>
            </View>
            {(request.status === 'REQUESTED' || request.status === 'PENDING') && (<Text variant="bodySmall" style={{ color: color.text }}>
                {t('⏳ Awaiting provider response. Request expires in 24 hours if unaccepted.')}
              </Text>)}
            {(request.declineReason || request.rejectionReason) && (<Text variant="bodySmall" style={{ color: '#B91C1C' }}>
                {t('Reason: {{reason}}', { reason: request.declineReason || request.rejectionReason })}
              </Text>)}
          </Card.Content>
        </Card>

        {showPhones ? (<Card style={[styles.card, styles.phoneCard]} mode="elevated">
            <Card.Content>
              <Text variant="titleSmall" style={styles.phoneTitle}>{t('📞 Contact Phone Numbers Unlocked')}</Text>
              <View style={styles.phoneRow}>
                {request.provider_phone ? (<Text variant="bodyMedium" style={{ fontWeight: '700', color: '#14532D' }}>
                    {providerName}: {request.provider_phone}
                  </Text>) : null}
                {(request.seekerName || request.seeker_name) && (request.seekerPhone || request.seeker_phone) ? (<Text variant="bodyMedium" style={{ color: '#166534' }}>
                    {t('Seeker ({{name}}): {{phone}}', { name: request.seekerName || request.seeker_name, phone: request.seekerPhone || request.seeker_phone })}
                  </Text>) : null}
              </View>
              <Text variant="labelSmall" style={{ color: '#166534', marginTop: 4 }}>
                {t('Numbers are unlocked during negotiation and active work, and hidden 3 days after completion.')}
              </Text>
            </Card.Content>
          </Card>) : (<Card style={styles.privacyCard} mode="outlined">
            <Card.Content>
              <Text variant="labelSmall" style={{ color: '#64748B' }}>
                {t('🔒 Phone numbers are masked for privacy until terms are opened for negotiation.')}
              </Text>
            </Card.Content>
          </Card>)}

        <Card style={styles.card} mode="elevated">
          <Card.Content style={{ gap: 14 }}>
            <Text variant="titleMedium" style={styles.sectionTitle}>{t('Service Details')}</Text>

            <View style={styles.detailsGrid}>
              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="tag-outline" size={18} color="#1E3A8A"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Category:')}</Text>
                  <Text style={styles.detailVal}>{categoryLabel}</Text>
                </View>
              </View>

              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="wrench-outline" size={18} color="#1E3A8A"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Service Option:')}</Text>
                  <Text style={[styles.detailVal, { color: '#1565C0' }]}>{optionLabel}</Text>
                </View>
              </View>

              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="repeat" size={18} color="#1E3A8A"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Duration Type:')}</Text>
                  <Text style={styles.detailVal}>{durationLabel}</Text>
                </View>
              </View>

              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="clock-outline" size={18} color="#1E3A8A"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Schedule Slot:')}</Text>
                  <Text style={styles.detailVal}>{slotText}{daysText ? ` • ${daysText}` : ''}</Text>
                </View>
              </View>

              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="calendar-outline" size={18} color="#1E3A8A"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Dates:')}</Text>
                  <Text style={styles.detailVal}>
                    {dateText}{request.endDate ? ` ${t('to')} ${formatLocaleDate(request.endDate)}` : ` ${t('(Ongoing)')}`}
                  </Text>
                </View>
              </View>

              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="home-outline" size={18} color="#1E3A8A"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Flat Number:')}</Text>
                  <Text style={styles.detailVal}>{flatLabel}</Text>
                </View>
              </View>

              {rateRs !== null ? (<View style={styles.detailItem}>
                  <MaterialCommunityIcons name="currency-inr" size={18} color="#15803D"/>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.detailKey}>{t('Agreed Rate')}</Text>
                    <Text style={[styles.detailVal, { color: '#15803D' }]}>
                      ₹{formatLocaleNumber(rateRs)} / {translateIfKnown(request.frequency || 'MONTHLY', request.frequency || 'MONTHLY')}
                    </Text>
                  </View>
                </View>) : null}
            </View>

            <Divider />

            <View>
              <Text style={styles.detailKey}>{t('Requirements / Scope:')}</Text>
              <Text style={styles.scopeText}>{scopeText}</Text>
            </View>
          </Card.Content>
        </Card>

        <View style={styles.actionWrap}>
          {isProvider && (request.status === 'REQUESTED' || request.status === 'PENDING') && (<View style={{ gap: 10 }}>
              <Button mode="contained" buttonColor="#2E7D32" loading={acceptMutation.isPending} onPress={() => acceptMutation.mutate()}>
                {t('Accept & Start Chat')}
              </Button>
              <Button mode="outlined" textColor="#C62828" onPress={() => {
                Alert.prompt
                    ? Alert.prompt(t('Decline Request'), t('Enter reason for declining:'), (reason) => declineMutation.mutate(reason || t('Unavailable for this time slot')))
                    : declineMutation.mutate(t('Unavailable for this time slot'));
            }}>
                {t('Decline (1-tap)')}
              </Button>
            </View>)}

          {!['REJECTED', 'DECLINED', 'CANCELLED'].includes(request.status) && (<Button mode="contained" icon="chat" buttonColor="#1565C0" style={styles.primaryAction} onPress={() => router.push(`/(app)/services/chat/${id}`)}>
              {t('Open Negotiation Chat & Offer')}
            </Button>)}

          {request.agreedAgreementId && (<Button mode="outlined" icon="file-document" style={{ marginTop: 8 }} onPress={() => router.push(`/(app)/services/agreements/${request.agreedAgreementId}`)}>
              {t('View Locked Agreement')}
            </Button>)}

          {isSeeker && ['REQUESTED', 'UNDER_DISCUSSION'].includes(request.status) && (<Button mode="text" textColor="#D32F2F" style={{ marginTop: 8 }} onPress={() => {
                if (Platform.OS === 'web') {
                    cancelMutation.mutate();
                } else {
                    Alert.alert(t('Cancel Request'), t('Are you sure you want to cancel this service request?'), [
                        { text: t('No') },
                        { text: t('Yes, Cancel'), style: 'destructive', onPress: () => cancelMutation.mutate() },
                    ]);
                }
            }}>
              {t('Cancel Request')}
            </Button>)}
        </View>
      </View>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    card: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
    providerTitle: { fontWeight: '800', color: '#0F172A' },
    privacyCard: { borderRadius: 14, backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
    phoneCard: { backgroundColor: '#F0FDF4', borderColor: '#86EFAC' },
    phoneTitle: { fontWeight: '800', color: '#15803D' },
    phoneRow: { marginTop: 6, gap: 4 },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, backgroundColor: '#F8FAFC', padding: 14, borderRadius: 12 },
    detailItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minWidth: 220, flex: 1 },
    detailKey: { fontSize: 11, color: '#64748B', fontWeight: '700' },
    detailVal: { fontSize: 14, color: '#0F172A', fontWeight: '700', marginTop: 1 },
    scopeText: { fontSize: 14, color: '#334155', marginTop: 4, lineHeight: 20 },
    actionWrap: { paddingVertical: 4 },
    primaryAction: { borderRadius: 12, paddingVertical: 4 },
});
