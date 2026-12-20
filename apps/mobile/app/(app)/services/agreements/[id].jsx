import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert } from 'react-native';
import { Card, Text, Button, Chip, Divider, TextInput, Dialog, Portal, ActivityIndicator } from 'react-native-paper';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getAgreement, proposeRevision, respondToRevision, terminateAgreement } from '../../../../src/services/service-hub-agreements';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, translateServiceOption } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';
const DAYS_MAP = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export default function ServiceAgreementScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const currentUser = useAuthStore((s) => s.user);
    const [revisionVisible, setRevisionVisible] = useState(false);
    const [newPriceRs, setNewPriceRs] = useState('');
    const [revisionReason, setRevisionReason] = useState('');
    const [terminateVisible, setTerminateVisible] = useState(false);
    const [terminateReason, setTerminateReason] = useState('');
    const { data: agreement, isLoading } = useQuery({
        queryKey: ['service-agreement', id],
        queryFn: async () => {
            const res = await getAgreement(id);
            return res.data;
        },
        enabled: !!id,
    });
    const proposeMutation = useMutation({
        mutationFn: async () => {
            const paise = Math.round(parseFloat(newPriceRs) * 100);
            return proposeRevision(id, paise, revisionReason);
        },
        onSuccess: () => {
            setRevisionVisible(false);
            queryClient.invalidateQueries({ queryKey: ['service-agreement', id] });
            Alert.alert(t('Revision Proposed'), t('The other party will be notified to accept or reject the revised terms.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message || err.message);
        },
    });
    const respondRevisionMutation = useMutation({
        mutationFn: async (action) => {
            return respondToRevision(id, action);
        },
        onSuccess: (_, action) => {
            queryClient.invalidateQueries({ queryKey: ['service-agreement', id] });
            Alert.alert(t('Revision Responded'), action === 'ACCEPT' ? t('You accepted the proposed revision.') : t('You rejected the proposed revision.'));
        },
    });
    const terminateMutation = useMutation({
        mutationFn: async () => {
            return terminateAgreement(id, terminateReason);
        },
        onSuccess: () => {
            setTerminateVisible(false);
            queryClient.invalidateQueries({ queryKey: ['service-agreement', id] });
            Alert.alert(t('Terminated'), t('The agreement has been marked for termination with notice period.'));
        },
    });
    if (isLoading) {
        return (<View style={styles.center}>
        <ActivityIndicator animating={true} size="large"/>
      </View>);
    }
    if (!agreement) {
        return (<View style={styles.center}>
        <Text variant="titleMedium">{t('Agreement not found')}</Text>
      </View>);
    }
    const isSeeker = agreement.seekerId?.toString() === currentUser?.userId;
    const isProvider = agreement.providerUserId?.toString() === currentUser?.userId;
    const priceRs = (agreement.pricePaise / 100).toFixed(0);
    const scheduleDays = agreement.schedule?.daysOfWeek
        ?.map((d) => {
        const dayKey = typeof d === 'number' ? DAYS_MAP[d] : (DAYS_MAP[d] || String(d));
        return t(dayKey);
    })
        .filter(Boolean)
        .join(', ');
    const pw = agreement.paymentWindow;
    const paymentWindowDesc = pw?.type === 'SAME_DAY_HOURS'
        ? t('Same Day: {{from}} - {{to}}', { from: pw.sameDayHours?.from, to: pw.sameDayHours?.to })
        : pw?.type === 'MONTHLY_DATE_RANGE'
            ? t('Monthly: {{from}}th to {{to}}th', { from: pw.monthlyDateRange?.fromDay, to: pw.monthlyDateRange?.toDay })
            : t('Within {{days}} days of completion', { days: pw?.daysAfterJob ?? 2 });
    const pendingRevision = agreement.revisionProposal;
    const isProposer = pendingRevision?.proposedBy?.toString() === currentUser?.userId;
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      
      <Card style={styles.statusCard} mode="elevated">
        <Card.Content>
          <View style={styles.statusRow}>
            <Text variant="titleMedium" style={styles.agreementTitle}>{t('SERVICE AGREEMENT')}</Text>
            <Chip compact style={styles.statusChip}>
              {t(agreement.status)}
            </Chip>
          </View>
          <Text variant="bodySmall" style={{ color: '#37474F', marginTop: 4 }}>
            {t('Binding terms agreed between Seeker (Flat {{flatCode}}) and Provider.', { flatCode: agreement.seekerFlatCode })}
          </Text>
        </Card.Content>
      </Card>

      
      {pendingRevision && pendingRevision.status === 'PENDING' && (<Card style={styles.revisionCard} mode="elevated">
          <Card.Content style={{ gap: 6 }}>
            <Text variant="titleSmall" style={{ color: '#E65100', fontWeight: '700' }}>
              {t('⚠️ Proposed Terms Revision')}
            </Text>
            <Text variant="bodyMedium">
              {t('New Price Proposed: ₹{{price}}', { price: (pendingRevision.newPricePaise / 100).toFixed(0) })}
            </Text>
            <Text variant="bodySmall" style={{ color: '#616161' }}>
              {t('Reason: {{reason}}', { reason: pendingRevision.reason })}
            </Text>

            {!isProposer && (<View style={styles.revisionBtnRow}>
                <Button mode="contained" buttonColor="#2E7D32" compact onPress={() => respondRevisionMutation.mutate('ACCEPT')}>
                  {t('Accept New Price')}
                </Button>
                <Button mode="outlined" textColor="#D32F2F" compact onPress={() => respondRevisionMutation.mutate('REJECT')}>
                  {t('Reject')}
                </Button>
              </View>)}
            {isProposer && (<Text variant="labelSmall" style={{ color: '#78909C' }}>
                {t('Waiting for the other party to approve your revision request.')}
              </Text>)}
          </Card.Content>
        </Card>)}

      
      <Card style={styles.card} mode="elevated">
        <Card.Title title={t('Locked Terms')}/>
        <Card.Content style={{ gap: 10 }}>
          <View style={styles.detailRow}>
            <Text variant="labelMedium" style={styles.detailKey}>{t('Agreed Price:')}</Text>
            <Text variant="titleMedium" style={styles.priceHighlight}>
              ₹{priceRs} / {translateServiceOption(agreement.billingUnit)}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text variant="labelMedium" style={styles.detailKey}>{t('Payment Window:')}</Text>
            <Text variant="bodyMedium" style={{ fontWeight: '600', color: '#1565C0' }}>
              {paymentWindowDesc}
            </Text>
          </View>

          <Divider />

          <View style={styles.detailRow}>
            <Text variant="labelMedium" style={styles.detailKey}>{t('Schedule Slot:')}</Text>
            <Text variant="bodyMedium">
              {agreement.schedule?.dailyTimeSlot?.from} - {agreement.schedule?.dailyTimeSlot?.to}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text variant="labelMedium" style={styles.detailKey}>{t('Days of Week:')}</Text>
            <Text variant="bodyMedium">{scheduleDays}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text variant="labelMedium" style={styles.detailKey}>{t('Work Duration:')}</Text>
            <Text variant="bodyMedium">
              {formatLocaleDate(agreement.schedule?.startDate)}
              {agreement.schedule?.isOngoing
            ? ` ${t('(Ongoing Monthly)')}`
            : agreement.schedule?.endDate
                ? ` ${t('to')} ${formatLocaleDate(agreement.schedule.endDate)}`
                : ''}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text variant="labelMedium" style={styles.detailKey}>{t('Notice Period:')}</Text>
            <Text variant="bodyMedium">{t('{{days}} days', { days: agreement.noticePeriodDays || 7 })}</Text>
          </View>

          <Divider />

          <Text variant="labelMedium" style={styles.detailKey}>{t('Requirements / Scope:')}</Text>
          <TranslatedText variant="bodyMedium" style={{ color: '#424242' }}>
            {agreement.requirementsSummary}
          </TranslatedText>
        </Card.Content>
      </Card>

      
      <View style={{ gap: 10, marginTop: 4 }}>
        <Button mode="contained" icon="credit-card" buttonColor="#1565C0" onPress={() => router.push('/(app)/services/payments')}>
          {t('View Payments & Pay')}
        </Button>

        {agreement.status === 'LOCKED' && (<Button mode="outlined" icon="pencil" onPress={() => setRevisionVisible(true)}>
            {t('Propose Terms Revision')}
          </Button>)}

        {agreement.status !== 'TERMINATED' && agreement.status !== 'COMPLETED' && (<Button mode="text" textColor="#D32F2F" icon="cancel" onPress={() => setTerminateVisible(true)}>
            {t('End / Terminate Agreement ({{days}} Days Notice)', { days: agreement.noticePeriodDays || 7 })}
          </Button>)}
      </View>

      
      <Portal>
        <Dialog visible={revisionVisible} onDismiss={() => setRevisionVisible(false)}>
          <Dialog.Title>{t('Propose Price Revision')}</Dialog.Title>
          <Dialog.Content style={{ gap: 12 }}>
            <Text variant="bodySmall">
              {t('Both seeker and provider must agree before the revision takes effect.')}
            </Text>
            <TextInput label={t('New Price (₹)')} value={newPriceRs} onChangeText={setNewPriceRs} keyboardType="numeric" mode="outlined" left={<TextInput.Affix text="₹"/>}/>
            <TextInput label={t('Reason for Revision')} value={revisionReason} onChangeText={setRevisionReason} mode="outlined" placeholder={t('e.g. Scope increase, additional room, schedule change...')}/>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setRevisionVisible(false)}>{t('Cancel')}</Button>
            <Button mode="contained" loading={proposeMutation.isPending} disabled={!newPriceRs || !revisionReason} onPress={() => proposeMutation.mutate()}>
              {t('Submit Proposal')}
            </Button>
          </Dialog.Actions>
        </Dialog>

        
        <Dialog visible={terminateVisible} onDismiss={() => setTerminateVisible(false)}>
          <Dialog.Title>{t('Terminate Agreement')}</Dialog.Title>
          <Dialog.Content style={{ gap: 10 }}>
            <Text variant="bodySmall" style={{ color: '#D32F2F' }}>
              {t('Notice period of {{days}} days will apply before services formally end.', { days: agreement.noticePeriodDays || 7 })}
            </Text>
            <TextInput label={t('Reason for Termination')} value={terminateReason} onChangeText={setTerminateReason} mode="outlined" placeholder={t('e.g. Moving out, schedule conflict, requirements ended...')}/>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setTerminateVisible(false)}>{t('Cancel')}</Button>
            <Button mode="contained" buttonColor="#D32F2F" loading={terminateMutation.isPending} disabled={!terminateReason} onPress={() => terminateMutation.mutate()}>
              {t('Confirm Termination')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, gap: 12 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    statusCard: { backgroundColor: '#E8EAF6', borderRadius: 12 },
    statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    agreementTitle: { fontWeight: '700', color: '#1A237E' },
    statusChip: { backgroundColor: '#C5CAE9' },
    card: { borderRadius: 12, backgroundColor: '#ffffff', elevation: 2 },
    revisionCard: { backgroundColor: '#FFF3E0', borderRadius: 12, borderWidth: 1, borderColor: '#FFE082' },
    revisionBtnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
    detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    detailKey: { color: '#616161', fontWeight: '500' },
    priceHighlight: { fontWeight: '700', color: '#1B5E20' },
});
