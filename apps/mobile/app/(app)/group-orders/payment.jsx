import React, { useState } from 'react';
import {
    View,
    ScrollView,
    StyleSheet,
    Alert,
    TouchableOpacity,
    ActivityIndicator,
    Platform,
} from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getGroupOrder } from '../../../src/services/group-orders';
import { getMyCommitment, initiatePayment, confirmPayment, downloadCommitmentReceiptPdf } from '../../../src/services/commitments';
import { openRazorpayCheckout } from '../../../src/utils/razorpayCheckout';
import { downloadAuthenticatedPdf, getActivePdfLanguage } from '../../../src/utils/downloadPdf';
import { formatLocaleDateTime, formatLocaleNumber, translateIfKnown } from '../../../src/i18n';
import SpeakButton from '../../../src/components/SpeakButton';
import TranslatedText from '../../../src/components/TranslatedText';
import { speakText } from '../../../src/utils/voice';

function formatPaise(paise) {
    return `₹${formatLocaleNumber((paise || 0) / 100, undefined, { minimumFractionDigits: 2 })}`;
}

export default function GroupOrderPaymentScreen() {
    const { t, i18n } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [isProcessing, setIsProcessing] = useState(false);
    const [downloadingReceipt, setDownloadingReceipt] = useState(false);
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    const handleDownloadReceipt = async () => {
        try {
            setDownloadingReceipt(true);
            const lang = getActivePdfLanguage();
            await downloadAuthenticatedPdf({
                requestFn: () => downloadCommitmentReceiptPdf(id, lang),
                fallbackFilename: `group-order-receipt-${String(id).slice(0, 8)}.pdf`,
                fallbackError: t('Failed to download receipt PDF.'),
            });
        } finally {
            setDownloadingReceipt(false);
        }
    };

    const { data: orderData, isLoading: isOrderLoading } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const {
        data: commitmentData,
        isLoading: isCommitmentLoading,
        isError,
        refetch,
    } = useQuery({
        queryKey: ['my-commitment', id],
        queryFn: () => getMyCommitment(id),
        enabled: !!id,
    });

    const order = orderData?.order;
    const commitment = commitmentData?.commitment;

    const payMutation = useMutation({
        mutationFn: async () => {
            setIsProcessing(true);
            setFeedback({ type: '', text: '' });
            const initResult = await initiatePayment(id);
            const keyId = initResult.razorpayKeyId || initResult.keyId;
            if (
                Platform.OS === 'web' &&
                keyId &&
                !String(initResult.razorpayOrderId).startsWith('mock_') &&
                keyId !== 'rzp_test_mock'
            ) {
                const rzpRes = await openRazorpayCheckout({
                    keyId,
                    orderId: initResult.razorpayOrderId,
                    amountPaise: initResult.amountPaise || commitment?.totalAmountPaise || 0,
                    currency: initResult.currency || 'INR',
                    name: 'OneSociety Group Buying',
                    description: order?.productName || 'Group Buy Commitment',
                });
                return confirmPayment(id, {
                    razorpayOrderId: rzpRes.razorpayOrderId,
                    razorpayPaymentId: rzpRes.razorpayPaymentId,
                    signature: rzpRes.razorpaySignature,
                });
            }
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
            const okText = t('Your payment is now safely held in society escrow.');
            speakText(`${t('Payment Successful!')} ${okText}`, i18n.language);
            setFeedback({
                type: 'success',
                text: okText,
            });
            if (Platform.OS !== 'web') {
                Alert.alert(t('Payment Successful!'), okText);
            }
        },
        onError: (err) => {
            setIsProcessing(false);
            const msg = err.response?.data?.message ?? err.message ?? t('Payment failed');
            setFeedback({ type: 'error', text: msg });
            if (Platform.OS !== 'web') {
                Alert.alert(t('Payment Error'), msg);
            }
        },
    });

    if (isOrderLoading || isCommitmentLoading) {
        return (
            <SafeAreaView style={styles.center}>
                <ActivityIndicator size="large" color="#1E3A8A" />
                <Text style={styles.loadingText}>{t('Loading payment details...')}</Text>
            </SafeAreaView>
        );
    }

    if (isError || !order) {
        return (
            <SafeAreaView style={styles.center}>
                <View style={styles.emptyCard}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={34} color="#DC2626" />
                    <Text style={styles.emptyTitle}>{t('Failed to load order details.')}</Text>
                    <TouchableOpacity style={styles.primaryBtn} onPress={() => refetch()}>
                        <Text style={styles.primaryBtnText}>{t('Retry')}</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    if (!commitment) {
        return (
            <SafeAreaView style={styles.center}>
                <View style={styles.emptyCard}>
                    <MaterialCommunityIcons name="receipt-text-outline" size={36} color="#64748B" />
                    <Text style={styles.emptyTitle}>{t('No Commitment Found')}</Text>
                    <Text style={styles.emptySub}>
                        {t('You do not have a registered commitment for this group order.')}
                    </Text>
                    <TouchableOpacity style={styles.secondaryBtn} onPress={() => router.back()}>
                        <Text style={styles.secondaryBtnText}>{t('Go Back')}</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    const isPaid = commitment.status === 'PAID';
    const isPending = commitment.status === 'PENDING';
    const isCancelled = commitment.status === 'CANCELLED';
    const isRefunded = commitment.status === 'REFUNDED';

    const statusBg = isPaid ? '#DCFCE7' : isPending ? '#FEF3C7' : isRefunded ? '#E0F2FE' : '#FEE2E2';
    const statusText = isPaid ? '#15803D' : isPending ? '#B45309' : isRefunded ? '#0369A1' : '#B91C1C';
    const unitLabel = translateIfKnown(`unit.${order.unit}`, order.unit);
    const qty = Number(commitment.quantityWanted || 0);
    const unitPricePaise =
        Number(commitment.pricePerUnit || 0) > 0
            ? Number(commitment.pricePerUnit)
            : qty > 0
              ? Math.round(Number(commitment.totalAmountPaise || 0) / qty)
              : 0;

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.scroll}>
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroIconWrap}>
                                <MaterialCommunityIcons name="shield-lock-outline" size={24} color="#FFFFFF" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.heroEyebrow}>{t('GROUP BUYING • ESCROW PAYMENT')}</Text>
                                <TranslatedText style={styles.heroTitle}>{order.productName}</TranslatedText>
                            </View>
                            <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                                <Text style={[styles.statusBadgeText, { color: statusText }]}>
                                    {translateIfKnown(`groupOrders.status.${commitment.status}`, commitment.status)}
                                </Text>
                            </View>
                        </View>

                        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                            <SpeakButton
                                text={`${order.productName}. ${t('Quantity')}: ${qty} ${unitLabel}. ${t('Total Payable')}: ${formatPaise(commitment.totalAmountPaise)}.`}
                                label={t('Listen')}
                                variant="dark"
                                compact
                            />
                        </View>

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>
                                    {qty} {unitLabel}
                                </Text>
                                <Text style={styles.kpiLbl}>{t('Quantity')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{formatPaise(unitPricePaise)}</Text>
                                <Text style={styles.kpiLbl}>{t('Locked Unit Price')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{formatPaise(commitment.totalAmountPaise)}</Text>
                                <Text style={styles.kpiLbl}>{t('Total Payable')}</Text>
                            </View>
                        </View>
                    </View>

                    {feedback.text ? (
                        <View
                            style={[
                                styles.feedbackBanner,
                                feedback.type === 'error' ? styles.feedbackErr : styles.feedbackOk,
                            ]}
                        >
                            <MaterialCommunityIcons
                                name={feedback.type === 'error' ? 'alert-circle-outline' : 'check-circle-outline'}
                                size={18}
                                color={feedback.type === 'error' ? '#DC2626' : '#15803D'}
                            />
                            <Text
                                style={[
                                    styles.feedbackText,
                                    { color: feedback.type === 'error' ? '#B91C1C' : '#15803D' },
                                ]}
                            >
                                {feedback.text}
                            </Text>
                        </View>
                    ) : null}

                    <View style={styles.card}>
                        <View style={styles.cardHeaderRow}>
                            <MaterialCommunityIcons name="receipt-text-outline" size={19} color="#1E3A8A" />
                            <Text style={styles.sectionTitle}>{t('Commitment Breakdown')}</Text>
                        </View>

                        <View style={styles.breakdownList}>
                            <View style={styles.row}>
                                <Text style={styles.label}>{t('Quantity Ordered')}</Text>
                                <Text style={styles.value}>
                                    {qty} {unitLabel}
                                </Text>
                            </View>
                            <View style={styles.row}>
                                <Text style={styles.label}>{t('Locked Unit Price')}</Text>
                                <Text style={styles.value}>{formatPaise(unitPricePaise)}</Text>
                            </View>
                            <View style={styles.totalRow}>
                                <Text style={styles.totalLabel}>{t('Total Payable')}</Text>
                                <Text style={styles.totalAmount}>{formatPaise(commitment.totalAmountPaise)}</Text>
                            </View>
                        </View>
                    </View>

                    {isPaid ? (
                        <View style={styles.escrowPaidCard}>
                            <View style={styles.escrowHeader}>
                                <View style={styles.escrowIconCircle}>
                                    <MaterialCommunityIcons name="check-decagram" size={22} color="#15803D" />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.escrowPaidTitle}>
                                        {t('Payment Received & Held in Escrow')}
                                    </Text>
                                    {commitment.paidAt ? (
                                        <Text style={styles.escrowDate}>
                                            {t('Paid on: {{date}}', { date: formatLocaleDateTime(commitment.paidAt) })}
                                        </Text>
                                    ) : null}
                                </View>
                            </View>
                            <Text style={styles.escrowPaidDesc}>
                                {t(
                                    'Your payment of {{amount}} is securely held in the society escrow ledger. It will only be released to the supplier after your delivery is confirmed.',
                                    { amount: formatPaise(commitment.totalAmountPaise) }
                                )}
                            </Text>
                            <TouchableOpacity
                                style={[styles.payBtn, { backgroundColor: '#15803D', marginTop: 4 }, downloadingReceipt && { opacity: 0.7 }]}
                                activeOpacity={0.85}
                                disabled={downloadingReceipt}
                                onPress={handleDownloadReceipt}
                            >
                                <MaterialCommunityIcons name="file-pdf-box" size={18} color="#FFFFFF" />
                                <Text style={styles.payBtnText}>
                                    {downloadingReceipt ? t('Downloading...') : t('Download Official PDF Receipt')}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {isRefunded ? (
                        <View style={[styles.noticeCard, { backgroundColor: '#E0F2FE', borderColor: '#7DD3FC' }]}>
                            <MaterialCommunityIcons name="cash-refund" size={22} color="#0369A1" />
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.noticeTitle, { color: '#0369A1' }]}>{t('Refund Issued')}</Text>
                                <Text style={[styles.noticeDesc, { color: '#0C4A6E' }]}>
                                    {t(
                                        'The group order did not meet the required minimum quantity. Your payment has been fully refunded to your escrow account.'
                                    )}
                                </Text>
                            </View>
                        </View>
                    ) : null}

                    {isCancelled ? (
                        <View style={[styles.noticeCard, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
                            <MaterialCommunityIcons name="close-circle-outline" size={22} color="#B91C1C" />
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.noticeTitle, { color: '#B91C1C' }]}>
                                    {t('Commitment Cancelled')}
                                </Text>
                                <Text style={[styles.noticeDesc, { color: '#991B1B' }]}>
                                    {t('Payment window closed before payment was completed.')}
                                </Text>
                            </View>
                        </View>
                    ) : null}

                    {isPending ? (
                        <View style={styles.card}>
                            <View style={styles.cardHeaderRow}>
                                <MaterialCommunityIcons name="shield-check-outline" size={19} color="#15803D" />
                                <Text style={styles.sectionTitle}>{t('Escrow Payment Protection')}</Text>
                            </View>
                            <Text style={styles.escrowInfo}>
                                {t(
                                    'Payment is protected by OneSociety Escrow. Funds are never transferred to the supplier until you scan and verify delivery.'
                                )}
                            </Text>
                            <TouchableOpacity
                                style={[
                                    styles.payBtn,
                                    (isProcessing || payMutation.isPending) && { opacity: 0.7 },
                                ]}
                                activeOpacity={0.85}
                                disabled={isProcessing || payMutation.isPending}
                                onPress={() => payMutation.mutate()}
                            >
                                {isProcessing || payMutation.isPending ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <MaterialCommunityIcons name="lock-check-outline" size={18} color="#FFFFFF" />
                                )}
                                <Text style={styles.payBtnText}>
                                    {t('Pay {{amount}} via Razorpay', {
                                        amount: formatPaise(commitment.totalAmountPaise),
                                    })}
                                </Text>
                            </TouchableOpacity>
                            <Text style={styles.testHint}>
                                {t('(Test mode: Payment will simulate instant approval & escrow hold)')}
                            </Text>
                        </View>
                    ) : null}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 820, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F1F5F9' },
    loadingText: { marginTop: 12, color: '#64748B', fontWeight: '600' },

    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
        maxWidth: 420,
    },
    emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },
    primaryBtn: { backgroundColor: '#1E3A8A', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    secondaryBtn: {
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 10,
    },
    secondaryBtnText: { color: '#1E3A8A', fontWeight: '800', fontSize: 13 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        gap: 14,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
    heroIconWrap: {
        width: 46,
        height: 46,
        borderRadius: 13,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 1 },
    heroTitle: { fontSize: 21, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    statusBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
    statusBadgeText: { fontSize: 12, fontWeight: '800' },

    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flex: 1,
        minWidth: 110,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    kpiVal: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11, fontWeight: '600', color: '#DBEAFE', marginTop: 2 },

    feedbackBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
    },
    feedbackOk: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
    feedbackErr: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    feedbackText: { flex: 1, fontSize: 13, fontWeight: '700' },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    breakdownList: { gap: 10 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { fontSize: 13, fontWeight: '600', color: '#64748B' },
    value: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#E2E8F0',
        paddingTop: 12,
        marginTop: 2,
    },
    totalLabel: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    totalAmount: { fontSize: 20, fontWeight: '900', color: '#15803D' },

    escrowPaidCard: {
        backgroundColor: '#F0FDF4',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#86EFAC',
        gap: 10,
    },
    escrowHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    escrowIconCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#DCFCE7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    escrowPaidTitle: { fontSize: 16, fontWeight: '800', color: '#15803D' },
    escrowDate: { fontSize: 12, color: '#166534', marginTop: 1 },
    escrowPaidDesc: { fontSize: 13, color: '#14532D', lineHeight: 19 },

    noticeCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
    },
    noticeTitle: { fontSize: 15, fontWeight: '800' },
    noticeDesc: { fontSize: 13, marginTop: 3, lineHeight: 18 },

    escrowInfo: { fontSize: 13, color: '#475569', lineHeight: 19 },
    payBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 13,
    },
    payBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
    testHint: { fontSize: 11, color: '#64748B', textAlign: 'center' },
});
