import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Modal, } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getMaintenanceDues, payMaintenanceDue, } from '../../../../src/services/society-help';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber, translateIfKnown } from '../../../../src/i18n';
export default function PayMaintenanceScreen() {
    const { t } = useTranslation();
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
            const res = await payMaintenanceDue(due._id);
            const receipt = res.data.receiptNumber;
            Alert.alert(t('Payment Successful! 🎉'), t('Maintenance fee of ₹{{amount}} for {{month}} paid successfully!\n\nReceipt #{{receipt}}', { amount: due.amountPaise / 100, month: due.billingMonth, receipt }));
            loadDues();
        }
        catch (err) {
            Alert.alert(t('Payment Failed'), err.response?.data?.error || t('Payment gateway error.'));
        }
        finally {
            setPayingId(null);
        }
    };
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{t('Flat Maintenance Dues')}</Text>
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
                  <TouchableOpacity style={styles.downloadReceiptBtn} onPress={() => setReceiptDue(due)}>
                    <MaterialCommunityIcons name="receipt" size={16} color="#1E3A8A"/>
                    <Text style={styles.downloadReceiptText}>{t('View Official Receipt')}</Text>
                  </TouchableOpacity>
                </View>) : (<TouchableOpacity style={styles.payBtn} onPress={() => handlePayInApp(due)} disabled={isPaying}>
                  {isPaying ? (<ActivityIndicator color="#FFFFFF"/>) : (<>
                      <MaterialCommunityIcons name="shield-check" size={18} color="#FFFFFF"/>
                      <Text style={styles.payBtnText}>
                        {t('Pay ₹{{amount}} (UPI / Cards)', { amount: formatLocaleNumber(due.amountPaise / 100) })}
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
                  <Text style={styles.receiptVal}>{receiptDue.billingMonth}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>{t('Paid At:')}</Text>
                  <Text style={styles.receiptVal}>
                    {receiptDue.paidAt ? formatLocaleDate(receiptDue.paidAt) : t('Paid')} ({translateIfKnown(`paymentMode.${receiptDue.paymentMode || 'IN_APP'}`, receiptDue.paymentMode || 'IN_APP')})
                  </Text>
                </View>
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
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    monthTitle: { fontSize: 18, fontWeight: '800', color: '#1E293B' },
    flatCode: { fontSize: 13, color: '#64748B', marginTop: 2 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    badgeDue: { backgroundColor: '#FEF3C7' },
    badgePaid: { backgroundColor: '#DCFCE7' },
    statusText: { fontSize: 12, fontWeight: '800' },
    amountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 },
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
    receiptRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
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
