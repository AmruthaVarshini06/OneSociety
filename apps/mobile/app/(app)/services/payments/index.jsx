import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl, Platform } from 'react-native';
import { Card, Text, Button, Chip, SegmentedButtons, Dialog, Portal, TextInput, ActivityIndicator } from 'react-native-paper';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getSeekerPayments, recordPayment, createServicePaymentOrder, downloadServicePaymentReceiptPdf } from '../../../../src/services/service-hub-payments';
import { openRazorpayCheckout } from '../../../../src/utils/razorpayCheckout';
import { downloadAuthenticatedPdf, getActivePdfLanguage } from '../../../../src/utils/downloadPdf';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleDateTime, translateIfKnown, translateServiceOption } from '../../../../src/i18n';
export default function SeekerPaymentsScreen() {
    const { t } = useTranslation();
    const { user } = useAuthStore();
    const queryClient = useQueryClient();
    const [filter, setFilter] = useState('ALL');
    const [payDialogVisible, setPayDialogVisible] = useState(false);
    const [selectedPayment, setSelectedPayment] = useState(null);
    const [paymentMode, setPaymentMode] = useState('IN_APP');
    const [offlineRef, setOfflineRef] = useState('');
    const [downloadingId, setDownloadingId] = useState(null);

    const handleDownloadReceipt = async (paymentId) => {
        try {
            setDownloadingId(paymentId);
            const lang = getActivePdfLanguage();
            await downloadAuthenticatedPdf({
                requestFn: () => downloadServicePaymentReceiptPdf(paymentId, lang),
                fallbackFilename: `service-receipt-${String(paymentId).slice(0, 8)}.pdf`,
                fallbackError: t('Failed to download receipt PDF.'),
            });
        } finally {
            setDownloadingId(null);
        }
    };
    const { data: payments = [], isLoading, refetch } = useQuery({
        queryKey: ['seeker-payments'],
        queryFn: async () => {
            const res = await getSeekerPayments();
            return Array.isArray(res.data) ? res.data : [];
        },
    });
    const payMutation = useMutation({
        mutationFn: async () => {
            if (!selectedPayment)
                return;
            if (paymentMode === 'IN_APP') {
                const orderRes = await createServicePaymentOrder(selectedPayment._id);
                const order = orderRes.data;
                if (Platform.OS === 'web' && order && !order.sandbox && order.keyId && !String(order.orderId).startsWith('mock_')) {
                    setPayDialogVisible(false);
                    const rzpRes = await openRazorpayCheckout({
                        keyId: order.keyId,
                        orderId: order.orderId,
                        amountPaise: order.amountPaise,
                        name: t('OneSociety • Service Hub'),
                        description: selectedPayment.cycleMonth
                            ? t('Service Payment ({{month}})', { month: selectedPayment.cycleMonth })
                            : t('Service Provider Payment'),
                        prefill: {
                            name: user?.fullName || user?.username || 'Resident',
                            email: user?.email || '',
                            contact: user?.phone || '',
                        },
                    });
                    return recordPayment(selectedPayment._id, selectedPayment.amountPaise, 'IN_APP', undefined, rzpRes);
                }
            }
            return recordPayment(selectedPayment._id, selectedPayment.amountPaise, paymentMode, offlineRef);
        },
        onSuccess: () => {
            setPayDialogVisible(false);
            setOfflineRef('');
            setSelectedPayment(null);
            queryClient.invalidateQueries({ queryKey: ['seeker-payments'] });
            Alert.alert(t('Payment Recorded'), paymentMode === 'IN_APP'
                ? t('Payment successful and confirmed in-app.')
                : t('Payment recorded. The provider has been notified to confirm receipt.'));
        },
        onError: (err) => {
            Alert.alert(t('Payment Error'), err.response?.data?.message || err.message);
        },
    });
    const filtered = payments.filter((p) => {
        if (filter === 'ALL')
            return true;
        if (filter === 'PENDING')
            return p.status === 'PENDING' || p.status === 'PAID_PENDING_CONFIRMATION';
        return p.status === filter;
    });
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch}/>}>
      <View style={styles.header}>
        <Text variant="headlineSmall" style={styles.title}>{t('Service Payments')}</Text>
        <Text variant="bodySmall" style={styles.subtitle}>
          {t('Pay providers strictly within their specified expected payment window')}
        </Text>
      </View>

      <SegmentedButtons value={filter} onValueChange={(v) => setFilter(v)} buttons={[
            { value: 'ALL', label: t('All') },
            { value: 'PENDING', label: t('Due / Pending') },
            { value: 'CONFIRMED', label: t('Paid') },
            { value: 'OVERDUE', label: t('Overdue') },
        ]} style={styles.seg}/>

      {isLoading && <ActivityIndicator animating={true} style={{ marginTop: 20 }}/>}

      {!isLoading && filtered.length === 0 && (<Card style={styles.emptyCard} mode="outlined">
          <Card.Content style={{ alignItems: 'center', paddingVertical: 24 }}>
            <Text variant="bodyMedium" style={{ color: '#757575' }}>{t('No payments found in this category.')}</Text>
          </Card.Content>
        </Card>)}

      {filtered.map((p) => {
            const isOverdue = p.status === 'OVERDUE';
            const isPending = p.status === 'PENDING';
            const isWaitingConfirm = p.status === 'PAID_PENDING_CONFIRMATION';
            const isConfirmed = p.status === 'CONFIRMED';
            const amountRs = (p.amountPaise / 100).toFixed(0);
            return (<Card key={p._id} style={[styles.card, isOverdue && styles.overdueCard]} mode="elevated">
            <Card.Content style={{ gap: 8 }}>
              <View style={styles.cardHeader}>
                <Text variant="titleMedium" style={styles.amountText}>₹{amountRs}</Text>
                <Chip compact style={[
                    styles.statusChip,
                    isConfirmed && { backgroundColor: '#C8E6C9' },
                    isOverdue && { backgroundColor: '#FFCDD2' },
                    isPending && { backgroundColor: '#FFF9C4' },
                    isWaitingConfirm && { backgroundColor: '#E1F5FE' },
                ]}>
                  {t(p.status.replace(/_/g, ' '))}
                </Chip>
              </View>

              {p.cycleMonth && (<Text variant="labelSmall" style={{ color: '#616161' }}>
                  {t('Billing Cycle: {{month}}', { month: p.cycleMonth })}
                </Text>)}

              <View style={styles.windowBox}>
                <Text variant="labelSmall" style={styles.windowLabel}>{t('Expected Payment Window:')}</Text>
                <Text variant="bodySmall" style={styles.windowValue}>
                  {formatLocaleDateTime(p.windowStart, { dateStyle: 'short', timeStyle: 'short' })}
                  {'  →  '}
                  {formatLocaleDateTime(p.windowEnd, { dateStyle: 'short', timeStyle: 'short' })}
                </Text>
              </View>

              {isOverdue && (<Text variant="labelSmall" style={styles.overdueAlert}>
                  {t('⚠️ Payment window has expired. Society President is notified for persistent overdue payments.')}
                </Text>)}

              {isWaitingConfirm && (<Text variant="labelSmall" style={{ color: '#0277BD' }}>
                  {t('⏳ Paid via {{mode}}. Waiting for provider to confirm receipt on their device.', { mode: translateIfKnown(`paymentMode.${p.mode}`, translateServiceOption(p.mode)) })}
                </Text>)}

              {isConfirmed && p.paidAt && (<Text variant="labelSmall" style={{ color: '#2E7D32' }}>
                  {t('✓ Paid & confirmed on {{date}}', { date: formatLocaleDate(p.paidAt) })}
                </Text>)}

              {(isConfirmed || isWaitingConfirm) && (<Button
                  mode="outlined"
                  icon="file-pdf-box"
                  loading={downloadingId === p._id}
                  disabled={downloadingId === p._id}
                  style={{ marginTop: 4, borderColor: '#15803D' }}
                  textColor="#15803D"
                  onPress={() => handleDownloadReceipt(p._id)}
                >
                  {t('Download Payment Receipt (PDF)')}
                </Button>)}

              {(isPending || isOverdue) && (<Button mode="contained" buttonColor={isOverdue ? '#D32F2F' : '#1565C0'} style={{ marginTop: 6 }} onPress={() => {
                        setSelectedPayment(p);
                        setPayDialogVisible(true);
                    }}>
                  {t('Pay Now (₹{{amount}})', { amount: amountRs })}
                </Button>)}
            </Card.Content>
          </Card>);
        })}

      
      <Portal>
        <Dialog visible={payDialogVisible} onDismiss={() => setPayDialogVisible(false)}>
          <Dialog.Title>{t('Make Service Payment')}</Dialog.Title>
          <Dialog.Content style={{ gap: 12 }}>
            <Text variant="titleMedium" style={{ fontWeight: '700', color: '#1B5E20' }}>
              {t('Amount: ₹{{amount}}', { amount: selectedPayment ? (selectedPayment.amountPaise / 100).toFixed(0) : '0' })}
            </Text>

            <Text variant="labelMedium">{t('Select Payment Method')}</Text>
            <SegmentedButtons value={paymentMode} onValueChange={(v) => setPaymentMode(v)} buttons={[
            { value: 'IN_APP', label: t('In-App') },
            { value: 'UPI_OFFLINE', label: t('UPI') },
            { value: 'CASH', label: t('Cash') },
        ]}/>

            {paymentMode !== 'IN_APP' && (<TextInput label={t('UPI Ref / Transaction Note (Optional)')} value={offlineRef} onChangeText={setOfflineRef} mode="outlined" placeholder={t('e.g. UPI Ref 12345678')}/>)}

            <Text variant="labelSmall" style={{ color: '#78909C' }}>
              {paymentMode === 'IN_APP'
            ? t('Instant confirmation in society records.')
            : t('Offline payments require the provider to tap Confirm Receipt.')}
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setPayDialogVisible(false)}>{t('Cancel')}</Button>
            <Button mode="contained" loading={payMutation.isPending} onPress={() => payMutation.mutate()}>
              {t('Confirm Payment')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, gap: 12 },
    header: { marginBottom: 2 },
    title: { fontWeight: '700', color: '#1A237E' },
    subtitle: { color: '#546E7A', marginTop: 2 },
    seg: { backgroundColor: '#ffffff' },
    emptyCard: { borderRadius: 12, backgroundColor: '#ffffff' },
    card: { borderRadius: 12, backgroundColor: '#ffffff', elevation: 2 },
    overdueCard: { borderColor: '#EF5350', borderWidth: 1 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    amountText: { fontWeight: '700', color: '#212121', fontSize: 18 },
    statusChip: { backgroundColor: '#ECEFF1' },
    windowBox: { backgroundColor: '#F5F5F5', padding: 8, borderRadius: 6 },
    windowLabel: { color: '#757575', fontWeight: '500' },
    windowValue: { color: '#263238', fontWeight: '600', marginTop: 2 },
    overdueAlert: { color: '#D32F2F', fontWeight: '600' },
});
