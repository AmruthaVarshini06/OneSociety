import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Modal, Platform } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
    getMaintenanceDues,
    createMaintenanceRazorpayOrder,
    verifyMaintenanceRazorpayPayment,
    downloadDueReceiptPdf,
} from '../../../../src/services/society-help';
import { openRazorpayCheckout } from '../../../../src/utils/razorpayCheckout';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber, translateIfKnown } from '../../../../src/i18n';
import SpeakButton from '../../../../src/components/SpeakButton';
import { speakText } from '../../../../src/utils/voice';
import { downloadAuthenticatedPdf, getActivePdfLanguage } from '../../../../src/utils/downloadPdf';
export default function PayMaintenanceScreen() {
    const { t, i18n } = useTranslation();
    const router = useRouter();
    const [dues, setDues] = useState([]);
    const [loading, setLoading] = useState(true);
    const [payingId, setPayingId] = useState(null);
    const [receiptDue, setReceiptDue] = useState(null);
    const loadDues = async () => {
        try {
            const res = await getMaintenanceDues();
            const list = Array.isArray(res.data) ? res.data : (res.data?.dues || []);
            setDues(list);
        }
        catch {
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        loadDues();
    }, []);
    const handlePayInApp = async (due) => {
        try {
            setPayingId(due._id);
            const orderRes = await createMaintenanceRazorpayOrder(due._id);
            const order = orderRes.data;
            let paymentPayload;
            if (Platform.OS === 'web' && !order.sandbox && order.keyId && !String(order.orderId).startsWith('mock_')) {
                const rzpRes = await openRazorpayCheckout({
                    keyId: order.keyId,
                    orderId: order.orderId,
                    amountPaise: order.amountPaise || due.amountPaise,
                    currency: order.currency || 'INR',
                    name: t('OneSociety • Green Valley Apartments'),
                    description: t('Maintenance Due ({{month}}) - Flat {{flat}}', { month: due.billingMonth, flat: due.flatCode }),
                });
                paymentPayload = {
                    ...rzpRes,
                    amountPaise: order.amountPaise || due.amountPaise,
                };
            } else {
                paymentPayload = {
                    razorpayOrderId: order.orderId,
                    razorpayPaymentId: `pay_sandbox_${Date.now()}`,
                    razorpaySignature: `MOCK_SIG_${Date.now()}`,
                    amountPaise: order.amountPaise || due.amountPaise,
                };
            }
            const res = await verifyMaintenanceRazorpayPayment(due._id, paymentPayload);
            const receipt = res.data.receiptNumber;
            speakText(`${t('Official Payment Receipt')}. ₹${formatLocaleNumber((paymentPayload.amountPaise || due.amountPaise) / 100)} ${t('PAID')}. ${t('Receipt Number:')} ${receipt}`, i18n.language);
            setReceiptDue({
                ...due,
                status: 'PAID',
                paidAmountPaise: paymentPayload.amountPaise,
                paidAt: new Date().toISOString(),
                paymentMode: res.data.paymentMode || 'RAZORPAY_SANDBOX',
                receiptNumber: receipt,
                razorpayPaymentId: paymentPayload.razorpayPaymentId,
            });
            if (Platform.OS !== 'web') {
                Alert.alert(
                    t('Payment Successful! 🎉'),
                    t('Maintenance fee of ₹{{amount}} for {{month}} paid via Razorpay!\n\nReceipt #{{receipt}}', {
                        amount: due.amountPaise / 100,
                        month: due.billingMonth,
                        receipt,
                    })
                );
            }
            loadDues();
        }
        catch (err) {
            const msg = err.response?.data?.error || err.message || t('Payment gateway error.');
            if (Platform.OS !== 'web') {
                Alert.alert(t('Payment Failed'), msg);
            } else {
                window.alert(msg);
            }
        }
        finally {
            setPayingId(null);
        }
    };

    const handleDownloadReceipt = async (due) => {
        const lang = getActivePdfLanguage();
        const res = await downloadAuthenticatedPdf({
            requestFn: () => downloadDueReceiptPdf(due._id, lang),
            fallbackFilename: `receipt-${due.flatCode}-${due.billingMonth}.pdf`,
            fallbackError: t('Failed to download receipt PDF.'),
        });
        if (res.ok && Platform.OS !== 'web') {
            setReceiptDue(due);
        }
    };
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
        <Text style={[styles.title, { flex: 1 }]}>{t('Flat Maintenance Dues')}</Text>
        <SpeakButton
          text={
            dues.some((d) => d.status !== 'PAID')
              ? `${t('Flat Maintenance Dues')}. ${dues.filter((d) => d.status !== 'PAID').length} ${t('pending bill')}. ${t('Total Due:')} ₹${formatLocaleNumber(dues.filter((d) => d.status !== 'PAID').reduce((s, d) => s + Number(d.amountPaise || 0) / 100, 0))}.`
              : `${t('Flat Maintenance Dues')}. ${t('Paid')}.`
          }
          label={t('Listen')}
          compact
        />
      </View>
      <Text style={styles.subtitle}>
        {t('Pay monthly maintenance dues (₹2,500) online. Digital receipts are stored permanently.')}
      </Text>

      {loading ? (<ActivityIndicator color="#1E3A8A" style={{ marginTop: 40 }}/>) : dues.length > 0 ? (dues.map((due) => {
            const isPaid = due.status === 'PAID';
            const isPaying = payingId === due._id;
            return (<View key={due._id} style={[styles.card, isPaid ? styles.cardPaid : styles.cardDue]}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.monthTitle}>{due.billingMonth}</Text>
                  <Text style={styles.flatCode}>{t('Flat {{flatCode}}', { flatCode: due.flatCode })}</Text>
                </View>
                <View style={[styles.statusBadge, isPaid ? styles.badgePaid : styles.badgeDue]}>
                  <Text style={[styles.statusText, isPaid ? { color: '#15803D' } : { color: '#991B1B' }]}>
                    {t(due.status)}
                  </Text>
                </View>
              </View>

              <View style={styles.amountRow}>
                <Text style={styles.amountLabel}>{t('Total Due:')}</Text>
                <Text style={styles.amountVal}>₹{formatLocaleNumber(due.amountPaise / 100)}</Text>
              </View>

              {isPaid ? (<View style={styles.receiptBox}>
                  <View style={styles.receiptRow}>
                    <Text style={styles.receiptLabel}>{t('Receipt Number:')}</Text>
                    <Text style={styles.receiptVal}>{due.receiptNumber}</Text>
                  </View>
                  <View style={styles.receiptRow}>
                    <Text style={styles.receiptLabel}>{t('Paid At:')}</Text>
                    <Text style={styles.receiptVal}>
                      {due.paidAt ? formatLocaleDate(due.paidAt) : t('Paid')} ({translateIfKnown(`paymentMode.${due.paymentMode}`, due.paymentMode)})
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <TouchableOpacity style={[styles.downloadReceiptBtn, { flex: 1, marginTop: 0 }]} onPress={() => setReceiptDue(due)}>
                      <MaterialCommunityIcons name="receipt" size={16} color="#1E3A8A"/>
                      <Text style={styles.downloadReceiptText}>{t('View Receipt')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.downloadReceiptBtn, { flex: 1, marginTop: 0, backgroundColor: '#DCFCE7', borderColor: '#BBF7D0', borderWidth: 1 }]} onPress={() => handleDownloadReceipt(due)}>
                      <MaterialCommunityIcons name="file-pdf-box" size={16} color="#15803D"/>
                      <Text style={[styles.downloadReceiptText, { color: '#15803D' }]}>{t('Download PDF')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>) : (<TouchableOpacity style={styles.payBtn} onPress={() => handlePayInApp(due)} disabled={isPaying}>
                  {isPaying ? (<ActivityIndicator color="#FFFFFF"/>) : (<>
                      <MaterialCommunityIcons name="shield-check" size={18} color="#FFFFFF"/>
                      <Text style={styles.payBtnText}>
                        {`${t('Pay')} ₹${formatLocaleNumber(due.amountPaise / 100)} (${t('Razorpay Sandbox')})`}
                      </Text>
                    </>)}
                </TouchableOpacity>)}
            </View>);
        })) : (<View style={styles.emptyCard}>
          <MaterialCommunityIcons name="check-all" size={48} color="#16A34A"/>
          <Text style={styles.emptyText}>{t('All dues are clear! No pending payments.')}</Text>
        </View>)}

      <Modal visible={!!receiptDue} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('Official Payment Receipt')}</Text>
              <TouchableOpacity onPress={() => setReceiptDue(null)}>
                <MaterialCommunityIcons name="close" size={24} color="#64748B"/>
              </TouchableOpacity>
            </View>
            {receiptDue ? (<View style={styles.modalBody}>
                <View style={styles.receiptBanner}>
                  <MaterialCommunityIcons name="check-decagram" size={28} color="#16A34A"/>
                  <Text style={styles.receiptBannerText}>₹{formatLocaleNumber(receiptDue.amountPaise / 100)} {t('PAID')}</Text>
                </View>
                <View style={{ alignItems: 'center', marginBottom: 10 }}>
                  <SpeakButton
                    text={`${t('Official Payment Receipt')}. ₹${formatLocaleNumber(receiptDue.amountPaise / 100)} ${t('PAID')}. ${t('Flat')} ${receiptDue.flatCode}. ${t('Receipt Number:')} ${receiptDue.receiptNumber || ''}`}
                    label={t('Listen')}
                    compact
                  />
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>{t('Society')}</Text>
                  <Text style={styles.receiptVal}>{t('Green Valley Apartments')}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>{t('Receipt Number:')}</Text>
                  <Text style={styles.receiptVal}>{receiptDue.receiptNumber || '-'}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>{t('Flat')}</Text>
                  <Text style={styles.receiptVal}>{receiptDue.flatCode}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>{t('Billing Month')}</Text>
                  <Text style={styles.receiptVal}>
                    {/^\d{4}-\d{2}$/.test(String(receiptDue.billingMonth || ''))
                      ? formatLocaleDate(`${receiptDue.billingMonth}-01`, { month: 'long', year: 'numeric' }, i18n.language)
                      : receiptDue.billingMonth}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>{t('Paid At:')}</Text>
                  <Text style={styles.receiptVal}>
                    {receiptDue.paidAt ? formatLocaleDate(receiptDue.paidAt) : t('Paid')} ({translateIfKnown(`paymentMode.${receiptDue.paymentMode || 'IN_APP'}`, receiptDue.paymentMode || 'Online (Razorpay)')})
                  </Text>
                </View>
                {receiptDue.razorpayPaymentId ? (
                  <View style={styles.receiptRow}>
                    <Text style={styles.receiptLabel}>{t('Payment ID')}</Text>
                    <Text style={styles.receiptVal}>{receiptDue.razorpayPaymentId}</Text>
                  </View>
                ) : null}
                <TouchableOpacity
                  style={[styles.downloadReceiptBtn, { marginTop: 14, backgroundColor: '#15803D' }]}
                  onPress={() => handleDownloadReceipt(receiptDue)}
                >
                  <MaterialCommunityIcons name="file-pdf-box" size={18} color="#FFFFFF"/>
                  <Text style={[styles.downloadReceiptText, { color: '#FFFFFF' }]}>{t('Download Official PDF Receipt')}</Text>
                </TouchableOpacity>
              </View>) : null}
          </View>
        </View>
      </Modal>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16 },
    title: { fontSize: 20, fontWeight: '800', color: '#1E293B' },
    subtitle: { fontSize: 13, color: '#64748B', marginTop: 4, marginBottom: 16 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1.5,
    },
    cardDue: { borderColor: '#FDE68A' },
    cardPaid: { borderColor: '#BBF7D0' },
    cardHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    monthTitle: { fontSize: 18, fontWeight: '800', color: '#1E293B' },
    flatCode: { fontSize: 13, color: '#64748B', marginTop: 2 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    badgeDue: { backgroundColor: '#FEF3C7' },
    badgePaid: { backgroundColor: '#DCFCE7' },
    statusText: { fontSize: 12, fontWeight: '800' },
    amountRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 14 },
    amountLabel: { fontSize: 14, color: '#475569' },
    amountVal: { fontSize: 24, fontWeight: '900', color: '#0F172A' },
    receiptBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        padding: 12,
        marginTop: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    receiptRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, marginBottom: 4 },
    receiptLabel: { fontSize: 12, color: '#64748B' },
    receiptVal: { fontSize: 12, fontWeight: '700', color: '#1E293B' },
    downloadReceiptBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderRadius: 8,
        paddingVertical: 8,
        marginTop: 8,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    downloadReceiptText: { fontSize: 12, fontWeight: '700', color: '#1E3A8A' },
    payBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 14,
        marginTop: 14,
    },
    payBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginTop: 20,
    },
    emptyText: { marginTop: 12, fontSize: 15, fontWeight: '700', color: '#15803D' },
    modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    modalCard: { width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    modalBody: { gap: 10 },
    receiptBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#DCFCE7', padding: 12, borderRadius: 12, marginBottom: 6 },
    receiptBannerText: { fontSize: 18, fontWeight: '900', color: '#15803D' },
});
