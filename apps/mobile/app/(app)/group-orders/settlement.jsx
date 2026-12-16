import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity, Platform } from 'react-native';
import { Text, Button, ActivityIndicator, Divider, TextInput, Portal, Modal } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getGroupOrder } from '../../../src/services/group-orders';
import { getCommitmentSummary } from '../../../src/services/commitments';
import { listIssues, presidentResolveIssue, settleOrderEscrow } from '../../../src/services/disputes';

function formatPaise(paise) {
    const num = Number(paise);
    if (!Number.isFinite(num))
        return '₹0.00';
    return `₹${(num / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

export default function PresidentSettlementScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const queryClient = useQueryClient();
    const [activeIssue, setActiveIssue] = useState(null);
    const [decision, setDecision] = useState('REFUND');
    const [note, setNote] = useState('');
    const [modalVisible, setModalVisible] = useState(false);

    const { data: orderData, isLoading: isOrderLoading } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const { data: commitmentsData, isLoading: isCommLoading } = useQuery({
        queryKey: ['commitments-summary', id],
        queryFn: () => getCommitmentSummary(id),
        enabled: !!id,
    });

    const { data: issuesData, isLoading: isIssuesLoading } = useQuery({
        queryKey: ['order-issues', id],
        queryFn: () => listIssues(id),
        enabled: !!id,
    });

    const order = orderData?.order;
    const summary = commitmentsData;
    const issues = issuesData?.issues ?? [];

    const resolveMutation = useMutation({
        mutationFn: () => presidentResolveIssue(id, activeIssue._id, { decision, note }),
        onSuccess: () => {
            setModalVisible(false);
            queryClient.invalidateQueries({ queryKey: ['order-issues', id] });
            queryClient.invalidateQueries({ queryKey: ['commitments-summary', id] });
            Alert.alert(t('Ruling Issued'), t('Presidential ruling applied to dispute.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err?.response?.data?.message ?? err.message ?? t('Failed to apply ruling'));
        },
    });

    const settleMutation = useMutation({
        mutationFn: () => settleOrderEscrow(id),
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['commitments-summary', id] });
            Alert.alert(t('Settlement Complete!'), t('Released {{amount}} to supplier escrow. Order is now COMPLETED.', { amount: formatPaise(data.netPayoutPaise) }));
        },
        onError: (err) => {
            Alert.alert(t('Settlement Error'), err?.response?.data?.message ?? err.message ?? t('Failed to settle'));
        },
    });

    if (isOrderLoading || isCommLoading || isIssuesLoading) {
        return (
          <SafeAreaView style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
            <Text style={styles.subtext}>{t('Loading settlement calculations...')}</Text>
          </SafeAreaView>
        );
    }

    if (!order || !summary) {
        return (
          <SafeAreaView style={styles.center}>
            <Text style={styles.errorText}>{t('Failed to load order data.')}</Text>
          </SafeAreaView>
        );
    }

    const totalPaidPaise = summary.totalPaidPaise;
    const refundedIssues = issues.filter((i) => i.status === 'RESOLVED_REFUND');
    const totalRefundedPaise = refundedIssues.reduce((sum, i) => sum + i.refundAmountPaise, 0);
    const netSupplierPayoutPaise = Math.max(0, totalPaidPaise - totalRefundedPaise);
    const openIssues = issues.filter((i) => i.status === 'OPEN' || i.status === 'ESCALATED');
    const isSettled = order.status === 'COMPLETED';

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.heroEyebrow}>{t('ESCROW SETTLEMENT')}</Text>
                  <Text variant="headlineSmall" style={styles.heroTitle}>{order.productName}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: isSettled ? '#DCFCE7' : 'rgba(255,255,255,0.2)' }]}>
                  <Text style={[styles.statusBadgeText, { color: isSettled ? '#15803D' : '#FFFFFF' }]}>{order.status}</Text>
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('Payout Calculation')}</Text>

              <View style={styles.row}>
                <Text style={styles.label}>{t('Total Resident Escrow Held')}</Text>
                <Text style={styles.value}>{formatPaise(totalPaidPaise)}</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>{t('Resolved Item Refunds')}</Text>
                <Text style={[styles.value, { color: '#DC2626' }]}>- {formatPaise(totalRefundedPaise)}</Text>
              </View>

              <Divider style={styles.divider}/>

              <View style={styles.row}>
                <Text style={styles.netLabel}>{t('Net Payout to Supplier')}</Text>
                <Text style={styles.netAmount}>{formatPaise(netSupplierPayoutPaise)}</Text>
              </View>

              {!isSettled ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={settleMutation.isPending || openIssues.length > 0}
                  style={[styles.settleBtn, (settleMutation.isPending || openIssues.length > 0) && styles.btnDisabled]}
                  onPress={() => {
                      if (Platform.OS === 'web') {
                          settleMutation.mutate();
                          return;
                      }
                      Alert.alert(t('Confirm Escrow Release'), t('This will release {{amount}} to the supplier and mark the order COMPLETED. Proceed?', { amount: formatPaise(netSupplierPayoutPaise) }), [
                          { text: t('Cancel'), style: 'cancel' },
                          { text: t('Release Payout'), onPress: () => settleMutation.mutate() },
                      ]);
                  }}
                >
                  <MaterialCommunityIcons name="cash-check" size={18} color="#FFFFFF"/>
                  <Text style={styles.settleBtnText}>
                    {openIssues.length > 0
                      ? t('Resolve {{count}} Dispute(s) First', { count: openIssues.length })
                      : t('Release Escrow Payout to Supplier')}
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.settledBanner}>
                  <MaterialCommunityIcons name="check-decagram" size={18} color="#15803D"/>
                  <Text style={styles.settledText}>{t('Order has been fully settled and finalized.')}</Text>
                </View>
              )}
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                {t('Disputes & Issues ({{count}})', { count: issues.length })}
              </Text>

              {issues.length === 0 ? (
                <Text style={[styles.subtext, { textAlign: 'center', paddingVertical: 12 }]}>
                  {t('No disputes reported for this order. Clean delivery!')}
                </Text>
              ) : (
                <View style={{ gap: 10 }}>
                  {issues.map((iss) => (
                    <View key={iss._id} style={styles.issueCard}>
                      <View style={styles.row}>
                        <Text style={styles.flatTitle}>
                          {t('Flat {{flatLabel}} ({{residentName}})', { flatLabel: iss.flatLabel, residentName: iss.residentName })}
                        </Text>
                        <View style={styles.iBadge}>
                          <Text style={styles.iBadgeText}>{iss.status}</Text>
                        </View>
                      </View>
                      <Text style={styles.subtext}>
                        {iss.issueType.replace(/_/g, ' ')} • {t('Claim: {{amount}}', { amount: formatPaise(iss.refundAmountPaise) })}
                      </Text>
                      <Text style={styles.quoteText}>“{iss.description}”</Text>

                      {iss.status === 'ESCALATED' && (
                        <TouchableOpacity
                          style={styles.ruleBtn}
                          onPress={() => {
                              setActiveIssue(iss);
                              setDecision('REFUND');
                              setNote(t('President approved refund after reviewing dispute proof'));
                              setModalVisible(true);
                          }}
                        >
                          <Text style={styles.ruleBtnText}>{t('Issue Presidential Ruling')}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>
        </ScrollView>

        <Portal>
          <Modal visible={modalVisible} onDismiss={() => setModalVisible(false)} contentContainerStyle={styles.modalContent}>
            <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>
              {t('President Ruling: Flat {{flatLabel}}', { flatLabel: activeIssue?.flatLabel })}
            </Text>
            <Text style={[styles.subtext, { marginBottom: 12 }]}>
              {t('Claim amount: {{amount}}', { amount: formatPaise(activeIssue?.refundAmountPaise ?? 0) })}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 14 }}>
              <Button mode={decision === 'REFUND' ? 'contained' : 'outlined'} onPress={() => setDecision('REFUND')}>
                {t('Refund')}
              </Button>
              <Button mode={decision === 'REPLACEMENT' ? 'contained' : 'outlined'} onPress={() => setDecision('REPLACEMENT')}>
                {t('Replace')}
              </Button>
              <Button mode={decision === 'DISMISS' ? 'contained' : 'outlined'} onPress={() => setDecision('DISMISS')}>
                {t('Dismiss')}
              </Button>
            </View>
            <TextInput label={t('President Note / Reason')} value={note} onChangeText={setNote} mode="outlined" style={{ marginBottom: 16 }}/>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
              <Button mode="text" onPress={() => setModalVisible(false)}>{t('Cancel')}</Button>
              <Button mode="contained" buttonColor="#1D4ED8" loading={resolveMutation.isPending} onPress={() => resolveMutation.mutate()}>
                {t('Apply Binding Ruling')}
              </Button>
            </View>
          </Modal>
        </Portal>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F1F5F9', gap: 10 },
    heroCard: { backgroundColor: '#1E40AF', borderRadius: 18, padding: 18 },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 0.6 },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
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
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { fontSize: 13, color: '#64748B', fontWeight: '600' },
    value: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    divider: { backgroundColor: '#E2E8F0' },
    netLabel: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    netAmount: { fontSize: 20, fontWeight: '800', color: '#15803D' },
    settleBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#16A34A',
        paddingVertical: 14,
        borderRadius: 12,
        marginTop: 4,
    },
    btnDisabled: { backgroundColor: '#94A3B8' },
    settleBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    settledBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#F0FDF4',
        borderRadius: 10,
        padding: 12,
    },
    settledText: { color: '#15803D', fontWeight: '700', fontSize: 13 },
    issueCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    flatTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    iBadge: { backgroundColor: '#E2E8F0', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    iBadgeText: { fontSize: 10, fontWeight: '800', color: '#334155' },
    quoteText: { fontSize: 13, color: '#334155', fontStyle: 'italic' },
    ruleBtn: { backgroundColor: '#7C3AED', paddingVertical: 10, borderRadius: 8, alignItems: 'center', marginTop: 4 },
    ruleBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
    subtext: { color: '#64748B', fontSize: 13 },
    errorText: { color: '#DC2626', fontSize: 15, fontWeight: '700' },
    modalContent: { backgroundColor: '#FFFFFF', padding: 24, margin: 20, borderRadius: 16, maxWidth: 480, alignSelf: 'center', width: '90%' },
});
