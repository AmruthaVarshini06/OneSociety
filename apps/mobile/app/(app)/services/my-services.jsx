import React from 'react';
import { StyleSheet, ScrollView, View, RefreshControl, Alert } from 'react-native';
import { Card, Text, Button, Chip, Divider, ActivityIndicator, Avatar } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getSeekerRequests, cancelRequest } from '../../../src/services/service-hub-requests';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber, translateIfKnown, translateServiceCategory, translateServiceOption } from '../../../src/i18n';
const STATUS_COLORS = {
    REQUESTED: { bg: '#DBEAFE', text: '#1D4ED8' },
    PENDING: { bg: '#FEF3C7', text: '#B45309' },
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D' },
    IN_PROGRESS: { bg: '#E0F2FE', text: '#0369A1' },
    UNDER_DISCUSSION: { bg: '#FFEDD5', text: '#C2410C' },
    AGREED: { bg: '#DCFCE7', text: '#15803D' },
    ACTIVE: { bg: '#CCFBF1', text: '#0F766E' },
    COMPLETED: { bg: '#F1F5F9', text: '#334155' },
    REJECTED: { bg: '#FEE2E2', text: '#B91C1C' },
    DECLINED: { bg: '#FEE2E2', text: '#B91C1C' },
    EXPIRED: { bg: '#F1F5F9', text: '#64748B' },
    CANCELLED: { bg: '#F1F5F9', text: '#64748B' },
    TERMINATED: { bg: '#FEE2E2', text: '#991B1B' },
};
export default function MyActiveServicesScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const { data: requests = [], isLoading, refetch } = useQuery({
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
            Alert.alert(t('Cancelled'), t('Your service request has been cancelled.'));
        },
    });
    const activeCount = requests.filter((r) => ['ACCEPTED', 'IN_PROGRESS', 'ACTIVE', 'AGREED'].includes(r.status)).length;
    const pendingCount = requests.filter((r) => ['PENDING', 'REQUESTED', 'UNDER_DISCUSSION'].includes(r.status)).length;
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch}/>}>
      <View style={styles.innerWrap}>
        <View style={styles.headerBanner}>
          <View style={{ flex: 1 }}>
            <Text variant="headlineSmall" style={styles.title}>{t('My Booked Services')}</Text>
            <Text variant="bodySmall" style={styles.subtitle}>
              {t('Track your active service requests, negotiations, and locked agreements')}
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statNum}>{requests.length}</Text>
            <Text style={styles.statLabel}>{t('Total')}</Text>
          </View>
          <View style={[styles.statCard, { borderColor: '#99F6E4', backgroundColor: '#F0FDFA' }]}>
            <Text style={[styles.statNum, { color: '#0F766E' }]}>{activeCount}</Text>
            <Text style={styles.statLabel}>{t('Active')}</Text>
          </View>
          <View style={[styles.statCard, { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' }]}>
            <Text style={[styles.statNum, { color: '#B45309' }]}>{pendingCount}</Text>
            <Text style={styles.statLabel}>{t('Pending')}</Text>
          </View>
        </View>

        {isLoading && <ActivityIndicator animating={true} style={{ marginTop: 24 }}/>}

        {!isLoading && requests.length === 0 && (<Card style={styles.emptyCard} mode="outlined">
            <Card.Content style={{ alignItems: 'center', paddingVertical: 36 }}>
              <MaterialCommunityIcons name="calendar-blank-outline" size={48} color="#94A3B8"/>
              <Text variant="titleMedium" style={{ fontWeight: '700', color: '#475569', marginTop: 10 }}>
                {t('No active service bookings')}
              </Text>
              <Text variant="bodySmall" style={{ color: '#64748B', textAlign: 'center', marginTop: 4 }}>
                {t('Browse categories and request help from verified neighbours and external experts.')}
              </Text>
              <Button mode="contained" buttonColor="#1E3A8A" style={{ marginTop: 16 }} onPress={() => router.push('/(app)/services')}>
                {t('Browse Services')}
              </Button>
            </Card.Content>
          </Card>)}

        {requests.map((req, idx) => {
            const reqId = req.id || req._id;
            const color = STATUS_COLORS[req.status] || { bg: '#F1F5F9', text: '#334155' };
            const providerName = req.provider_name || req.providerProfileId?.name || t('Service Provider');
            const isNeighbour = (req.provider_type || req.providerProfileId?.providerType) === 'INTERNAL';
            const serviceLabel = req.category
                ? translateServiceCategory(req.category)
                : req.optionSlug
                    ? translateServiceOption(req.optionSlug)
                    : '-';
            const schedule = req.schedule || {};
            const slotText = schedule.time || (req.dailyTimeSlot?.from ? `${req.dailyTimeSlot.from} - ${req.dailyTimeSlot.to}` : '-');
            const daysText = Array.isArray(schedule.days) && schedule.days.length > 0 ? schedule.days.map((day) => t(day)).join(', ') : '';
            const rawDate = req.startDate || req.created_at || req.createdAt;
            const dateText = rawDate && !Number.isNaN(new Date(rawDate).getTime()) ? formatLocaleDate(rawDate) : '';
            const rateRs = req.rate_paise ? Math.round(Number(req.rate_paise) / 100) : null;
            const initials = String(providerName).trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'SP';
            return (<Card key={reqId || idx} style={styles.card} mode="elevated">
              <Card.Content style={{ gap: 12 }}>
                <View style={styles.cardHeader}>
                  <Avatar.Text size={44} label={initials} style={{ backgroundColor: isNeighbour ? '#15803D' : '#1E3A8A' }} color="#FFFFFF"/>
                  <View style={{ flex: 1 }}>
                    <Text variant="titleMedium" style={styles.providerName}>{providerName}</Text>
                    <View style={styles.subBadgeRow}>
                      <MaterialCommunityIcons name={isNeighbour ? 'home-heart' : 'briefcase-check'} size={14} color={isNeighbour ? '#15803D' : '#1D4ED8'}/>
                      <Text variant="labelSmall" style={isNeighbour ? styles.neighbourText : styles.externalText}>
                        {isNeighbour ? t('🏡 Neighbour') : t('👤 External Professional')}
                      </Text>
                    </View>
                  </View>
                  <Chip compact style={{ backgroundColor: color.bg }} textStyle={{ color: color.text, fontSize: 11, fontWeight: '800' }}>
                    {t(String(req.status || 'ACTIVE').replace(/_/g, ' '))}
                  </Chip>
                </View>

                <Divider />

                <View style={styles.detailsGrid}>
                  <View style={styles.detailItem}>
                    <MaterialCommunityIcons name="wrench-outline" size={16} color="#64748B"/>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.detailLabel}>{t('Service:')}</Text>
                      <Text style={styles.detailValue}>{serviceLabel}</Text>
                    </View>
                  </View>

                  <View style={styles.detailItem}>
                    <MaterialCommunityIcons name="clock-outline" size={16} color="#64748B"/>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.detailLabel}>{t('Slot:')}</Text>
                      <Text style={styles.detailValue}>{slotText}{daysText ? ` • ${daysText}` : ''}</Text>
                    </View>
                  </View>

                  {rateRs !== null ? (<View style={styles.detailItem}>
                      <MaterialCommunityIcons name="currency-inr" size={16} color="#64748B"/>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.detailLabel}>{t('Agreed Rate')}</Text>
                        <Text style={styles.detailValue}>₹{formatLocaleNumber(rateRs)} / {translateIfKnown(req.frequency || 'MONTHLY', req.frequency || 'MONTHLY')}</Text>
                      </View>
                    </View>) : null}

                  <View style={styles.detailItem}>
                    <MaterialCommunityIcons name="calendar-outline" size={16} color="#64748B"/>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.detailLabel}>{t('Preferred Date:')}</Text>
                      <Text style={styles.detailValue}>
                        {req.preferredDate || `${dateText || '-'}${req.endDate ? ` ${t('to')} ${formatLocaleDate(req.endDate)}` : ` ${t('(Ongoing)')}`}`}
                      </Text>
                    </View>
                  </View>
                </View>

                {!!(req.rejectionReason || req.rejection_reason) && (
                  <View style={{ backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 10, padding: 10 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#B91C1C' }}>
                      {t('Rejection Reason: {{reason}}', { reason: req.rejectionReason || req.rejection_reason })}
                    </Text>
                  </View>
                )}

                <View style={styles.btnRow}>
                  <Button mode="outlined" icon="information-outline" compact onPress={() => router.push(`/(app)/services/request/${reqId}`)}>
                    {t('Details')}
                  </Button>

                  {!['REJECTED', 'DECLINED', 'CANCELLED'].includes(req.status) && (<Button mode="contained" icon="chat-outline" compact buttonColor="#1565C0" onPress={() => router.push(`/(app)/services/chat/${reqId}`)}>
                      {req.unreadChatCount > 0 ? t('Chat ({{count}})', { count: req.unreadChatCount }) : t('Chat')}
                    </Button>)}

                  {['PENDING', 'REQUESTED'].includes(req.status) && (<Button mode="outlined" textColor="#DC2626" icon="close-circle-outline" compact loading={cancelMutation.isPending} onPress={() => cancelMutation.mutate(reqId)}>
                      {t('Cancel')}
                    </Button>)}

                  {req.agreedAgreementId && (<Button mode="outlined" icon="file-document-outline" compact onPress={() => router.push(`/(app)/services/agreements/${req.agreedAgreementId}`)}>
                      {t('Agreement')}
                    </Button>)}

                  {['ACTIVE', 'COMPLETED'].includes(req.status) && (<Button mode="contained" icon="star-outline" compact buttonColor="#15803D" onPress={() => router.push({
                        pathname: `/(app)/services/reviews/${reqId}`,
                        params: { agreementId: req.agreedAgreementId },
                    })}>
                      {t('Rate')}
                    </Button>)}
                </View>
              </Card.Content>
            </Card>);
        })}
      </View>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    headerBanner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        backgroundColor: '#FFFFFF',
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    title: { fontWeight: '800', color: '#0F172A' },
    subtitle: { color: '#64748B', marginTop: 2 },
    statsRow: { flexDirection: 'row', gap: 10 },
    statCard: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 12,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    statNum: { fontSize: 20, fontWeight: '900', color: '#1E3A8A' },
    statLabel: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 2 },
    emptyCard: { borderRadius: 16, backgroundColor: '#FFFFFF', borderColor: '#E2E8F0' },
    card: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    providerName: { fontWeight: '800', color: '#0F172A' },
    subBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
    neighbourText: { color: '#15803D', fontWeight: '700' },
    externalText: { color: '#1D4ED8', fontWeight: '700' },
    detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, backgroundColor: '#F8FAFC', padding: 12, borderRadius: 12 },
    detailItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, minWidth: 220, flex: 1 },
    detailLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
    detailValue: { fontSize: 13, fontWeight: '700', color: '#0F172A', marginTop: 1 },
    btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
