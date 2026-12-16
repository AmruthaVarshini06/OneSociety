import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { Text, ActivityIndicator, Divider } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getGroupOrder } from '../../../src/services/group-orders';
import { getMyCommitment, initiatePayment, confirmPayment, } from '../../../src/services/commitments';

function formatPaise(paise) {
    const num = Number(paise);
    if (!Number.isFinite(num))
        return '₹0.00';
    return `₹${(num / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

const STATUS_STYLE = {
    PAID: { bg: '#DCFCE7', text: '#15803D', icon: 'check-decagram' },
    PENDING: { bg: '#FEF3C7', text: '#B45309', icon: 'clock-outline' },
    REFUNDED: { bg: '#E0F2FE', text: '#0369A1', icon: 'cash-refund' },
    CANCELLED: { bg: '#FEE2E2', text: '#DC2626', icon: 'close-circle-outline' },
};

export default function GroupOrderPaymentScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [isProcessing, setIsProcessing] = useState(false);
    const [payError, setPayError] = useState('');

    const { data: orderData, isLoading: isOrderLoading } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const { data: commitmentData, isLoading: isCommitmentLoading, isError, refetch, } = useQuery({
        queryKey: ['my-commitment', id],
        queryFn: () => getMyCommitment(id),
        enabled: !!id,
    });

    const order = orderData?.order;
    const commitment = commitmentData?.commitment;

    const payMutation = useMutation({
        mutationFn: async () => {
            setPayError('');
            setIsProcessing(true);
            const initResult = await initiatePayment(id);
            const mockPaymentId = `pay_mock_${Date.now()}`;
            const mockSignature = `MOCK_SIG_${initResult.razorpayOrderId}`;
            return confirmPayment(id, {
                razorpayOrderId: initResult.razorpayOrderId,
                razorpayPaymentId: mockPaymentId,
                signature: mockSignature,
            });
        },
        onSuccess: () => {
            setIsProcessing(false);
            queryClient.invalidateQueries({ queryKey: ['my-commitment', id] });
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            Alert.alert(t('Payment Successful!'), t('Your payment is now safely held in society escrow.'));
        },
        onError: (err) => {
            setIsProcessing(false);
            const msg = err?.response?.data?.message ?? err.message ?? t('Payment failed');
            setPayError(msg);
        },
    });

    if (isOrderLoading || isCommitmentLoading) {
        return (
          <SafeAreaView style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
            <Text style={styles.subtext}>{t('Loading payment details...')}</Text>
          </SafeAreaView>
        );
    }

    if (isError || !order) {
        return (
          <SafeAreaView style={styles.center}>
            <MaterialCommunityIcons name="alert-circle-outline" size={40} color="#DC2626"/>
            <Text style={styles.errorText}>{t('Failed to load order details.')}</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => refetch()}>
              <Text style={styles.primaryBtnText}>{t('Retry')}</Text>
            </TouchableOpacity>
          </SafeAreaView>
        );
    }

    if (!commitment) {
        return (
          <SafeAreaView style={styles.center}>
            <View style={styles.emptyCard}>
              <MaterialCommunityIcons name="receipt-text-outline" size={40} color="#64748B"/>
              <Text variant="titleMedium" style={styles.emptyTitle}>{t('No Commitment Found')}</Text>
              <Text style={[styles.subtext, { textAlign: 'center' }]}>
                {t('You do not have a registered commitment for this group order.')}
              </Text>
              <TouchableOpacity style={styles.outlineBtn} onPress={() => router.back()}>
                <Text style={styles.outlineBtnText}>{t('Go Back')}</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        );
    }

    const isPaid = commitment.status === 'PAID';
    const isPending = commitment.status === 'PENDING';
    const isCancelled = commitment.status === 'CANCELLED';
    const isRefunded = commitment.status === 'REFUNDED';
    const st = STATUS_STYLE[commitment.status] || { bg: '#F1F5F9', text: '#475569', icon: 'tag-outline' };

    const qty = Number(commitment.quantityWanted || 0);
    const totalPaise = Number(commitment.totalAmountPaise || 0);
    const unitPricePaise = Number(commitment.pricePerUnit || commitment.lockedPricePerUnit || (qty > 0 ? Math.round(totalPaise / qty) : 0));

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.heroEyebrow}>{t('GROUP BUY ESCROW CHECKOUT')}</Text>
                  <Text variant="headlineSmall" style={styles.heroTitle}>{order.productName}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                  <MaterialCommunityIcons name={st.icon} size={14} color={st.text}/>
                  <Text style={[styles.statusBadgeText, { color: st.text }]}>{commitment.status}</Text>
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('Order Summary')}</Text>

              <View style={styles.summaryRow}>
                <Text style={styles.label}>{t('Quantity Ordered')}</Text>
                <Text style={styles.value}>{qty} × {order.unit}</Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.label}>{t('Locked Unit Price')}</Text>
                <Text style={styles.value}>{formatPaise(unitPricePaise)}</Text>
              </View>

              <Divider style={styles.divider}/>

              <View style={styles.summaryRow}>
                <Text style={styles.totalLabel}>{t('Total Payable')}</Text>
                <Text style={styles.totalAmount}>{formatPaise(totalPaise)}</Text>
              </View>
            </View>

            {isPaid && (
              <View style={styles.paidCard}>
                <View style={styles.statusHeader}>
                  <View style={styles.paidIconCircle}>
                    <MaterialCommunityIcons name="shield-check" size={22} color="#15803D"/>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.paidTitle}>{t('Payment Received & Held in Escrow')}</Text>
                    {commitment.paidAt && (
                      <Text style={styles.paidDate}>
                        {t('Paid on {{date}}', { date: new Date(commitment.paidAt).toLocaleString('en-IN') })}
                      </Text>
                    )}
                  </View>
                </View>

                <Text style={styles.paidBody}>
                  {t('Your payment of {{amount}} is securely held in the society escrow ledger. It is released to the supplier only after gate delivery is confirmed.', { amount: formatPaise(totalPaise) })}
                </Text>

                <View style={styles.nextStepBox}>
                  <MaterialCommunityIcons name="qrcode-scan" size={18} color="#15803D"/>
                  <Text style={styles.nextStepText}>
                    {t('Next: Once the supplier dispatches the bulk shipment, your QR Delivery Pass will unlock in Order Details.')}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.backToOrderBtn}
                  onPress={() => router.replace(`/(app)/group-orders/${id}`)}
                >
                  <Text style={styles.backToOrderText}>{t('Back to Order Details')}</Text>
                  <MaterialCommunityIcons name="arrow-right" size={16} color="#15803D"/>
                </TouchableOpacity>
              </View>
            )}

            {isRefunded && (
              <View style={[styles.infoBanner, { backgroundColor: '#E0F2FE', borderColor: '#BAE6FD' }]}>
                <MaterialCommunityIcons name="cash-refund" size={22} color="#0369A1"/>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.infoTitle, { color: '#0369A1' }]}>{t('Refund Issued')}</Text>
                  <Text style={styles.subtext}>
                    {t('The group order did not meet the required minimum quantity. Your payment has been fully refunded.')}
                  </Text>
                </View>
              </View>
            )}

            {isCancelled && (
              <View style={[styles.infoBanner, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
                <MaterialCommunityIcons name="close-circle-outline" size={22} color="#DC2626"/>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.infoTitle, { color: '#DC2626' }]}>{t('Commitment Cancelled')}</Text>
                  <Text style={styles.subtext}>
                    {t('Payment window closed before payment was completed.')}
                  </Text>
                </View>
              </View>
            )}

            {isPending && (
              <View style={styles.card}>
                <View style={styles.escrowRow}>
                  <View style={styles.escrowIcon}>
                    <MaterialCommunityIcons name="shield-lock-outline" size={20} color="#1D4ED8"/>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.escrowTitle}>{t('Escrow Payment Protection')}</Text>
                    <Text style={styles.subtext}>
                      {t('Funds are held safely by OneSociety Escrow and never released until you verify delivery.')}
                    </Text>
                  </View>
                </View>

                {!!payError && (
                  <View style={styles.errBanner}>
                    <MaterialCommunityIcons name="alert-circle" size={16} color="#DC2626"/>
                    <Text style={styles.errText}>{payError}</Text>
                  </View>
                )}

                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={isProcessing || payMutation.isPending}
                  style={[styles.payButton, (isProcessing || payMutation.isPending) && { opacity: 0.7 }]}
                  onPress={() => payMutation.mutate()}
                >
                  {isProcessing || payMutation.isPending ? (
                    <ActivityIndicator size="small" color="#FFFFFF"/>
                  ) : (
                    <>
                      <MaterialCommunityIcons name="lock-check-outline" size={18} color="#FFFFFF"/>
                      <Text style={styles.payButtonText}>
                        {t('Pay {{amount}} via Razorpay', { amount: formatPaise(totalPaise) })}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                <Text style={styles.testNote}>
                  {t('Test mode: simulates instant approval and escrow hold.')}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F1F5F9', gap: 10 },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        maxWidth: 420,
        gap: 10,
    },
    emptyTitle: { fontWeight: '800', color: '#0F172A' },
    heroCard: {
        backgroundColor: '#1E40AF',
        borderRadius: 18,
        padding: 18,
        shadowColor: '#1E3A8A',
        shadowOpacity: 0.16,
        shadowRadius: 10,
        elevation: 3,
    },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 0.6 },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { fontSize: 14, color: '#64748B', fontWeight: '600' },
    value: { fontSize: 14, color: '#0F172A', fontWeight: '700' },
    divider: { backgroundColor: '#E2E8F0' },
    totalLabel: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    totalAmount: { fontSize: 20, fontWeight: '800', color: '#15803D' },
    paidCard: {
        backgroundColor: '#F0FDF4',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#BBF7D0',
        gap: 12,
    },
    statusHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    paidIconCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    paidTitle: { fontSize: 15, fontWeight: '800', color: '#15803D' },
    paidDate: { fontSize: 12, color: '#166534', marginTop: 2 },
    paidBody: { fontSize: 13, color: '#166534', lineHeight: 19 },
    nextStepBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#DCFCE7',
        borderRadius: 10,
        padding: 10,
    },
    nextStepText: { flex: 1, fontSize: 12, color: '#14532D', fontWeight: '600', lineHeight: 17 },
    backToOrderBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#86EFAC',
        paddingVertical: 11,
        borderRadius: 10,
    },
    backToOrderText: { fontSize: 13, fontWeight: '700', color: '#15803D' },
    infoBanner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
    },
    infoTitle: { fontSize: 15, fontWeight: '800' },
    escrowRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    escrowIcon: {
        width: 38,
        height: 38,
        borderRadius: 10,
        backgroundColor: '#EFF6FF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    escrowTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 2 },
    subtext: { color: '#475569', fontSize: 13, lineHeight: 18 },
    errBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 10,
        padding: 10,
    },
    errText: { flex: 1, fontSize: 12, color: '#DC2626', fontWeight: '600' },
    errorText: { color: '#DC2626', fontSize: 15, fontWeight: '700' },
    payButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1D4ED8',
        paddingVertical: 14,
        borderRadius: 12,
    },
    payButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
    testNote: { textAlign: 'center', fontSize: 11, color: '#64748B' },
    primaryBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '700' },
    outlineBtn: { borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, marginTop: 6 },
    outlineBtnText: { color: '#334155', fontWeight: '700' },
});
