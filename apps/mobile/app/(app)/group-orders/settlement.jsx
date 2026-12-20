import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert } from 'react-native';
import { Text, Button, Card, Chip, ActivityIndicator, Divider, TextInput, Portal, Modal, } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getGroupOrder } from '../../../src/services/group-orders';
import { getCommitmentSummary } from '../../../src/services/commitments';
import { listIssues, presidentResolveIssue, settleOrderEscrow, } from '../../../src/services/disputes';
import { formatLocaleNumber, translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';
function formatPaise(paise) {
    return `₹${formatLocaleNumber((paise || 0) / 100, undefined, { minimumFractionDigits: 2 })}`;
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
        mutationFn: () => presidentResolveIssue(id, activeIssue._id, {
            decision,
            note,
        }),
        onSuccess: () => {
            setModalVisible(false);
            queryClient.invalidateQueries({ queryKey: ['order-issues', id] });
            queryClient.invalidateQueries({ queryKey: ['commitments-summary', id] });
            Alert.alert(t('Ruling Issued'), t('Presidential ruling applied to dispute.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message ?? err.message ?? t('Failed to apply ruling'));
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
            Alert.alert(t('Settlement Error'), err.response?.data?.message ?? err.message ?? t('Failed to settle'));
        },
    });
    if (isOrderLoading || isCommLoading || isIssuesLoading) {
        return (<SafeAreaView style={styles.center}>
        <ActivityIndicator size="large"/>
        <Text style={styles.subtext}>{t('Loading settlement calculations...')}</Text>
      </SafeAreaView>);
    }
    if (!order || !summary) {
        return (<SafeAreaView style={styles.center}>
        <Text style={styles.errorText}>{t('Failed to load order data.')}</Text>
      </SafeAreaView>);
    }
    const totalPaidPaise = summary.totalPaidPaise;
    const refundedIssues = issues.filter((i) => i.status === 'RESOLVED_REFUND');
    const totalRefundedPaise = refundedIssues.reduce((sum, i) => sum + i.refundAmountPaise, 0);
    const netSupplierPayoutPaise = Math.max(0, totalPaidPaise - totalRefundedPaise);
    const openIssues = issues.filter((i) => i.status === 'OPEN' || i.status === 'ESCALATED');
    const isSettled = order.status === 'COMPLETED';
    return (<SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        
        <Card style={styles.card}>
          <Card.Content>
            <View style={styles.row}>
              <Text variant="titleMedium" style={styles.title}>
                {t('Settlement: {{productName}}', { productName: order.productName })}
              </Text>
              <Chip style={{ backgroundColor: isSettled ? '#E8F5E9' : '#E3F2FD' }} textStyle={{ color: isSettled ? '#2E7D32' : '#1565C0', fontWeight: 'bold' }}>
                {translateIfKnown(`groupOrders.status.${order.status}`, order.status)}
              </Chip>
            </View>

            <Divider style={styles.divider}/>

            <View style={styles.row}>
              <Text style={styles.label}>{t('Total Resident Escrow Held:')}</Text>
              <Text style={styles.value}>{formatPaise(totalPaidPaise)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>{t('Resolved Item Refunds:')}</Text>
              <Text style={[styles.value, { color: '#C62828' }]}>
                - {formatPaise(totalRefundedPaise)}
              </Text>
            </View>

            <Divider style={styles.divider}/>

            <View style={styles.row}>
              <Text variant="titleMedium" style={{ fontWeight: 'bold' }}>
                {t('Net Payout to Supplier:')}
              </Text>
              <Text variant="titleLarge" style={{ fontWeight: 'bold', color: '#1B5E20' }}>
                {formatPaise(netSupplierPayoutPaise)}
              </Text>
            </View>

            {!isSettled && (<Button mode="contained" style={styles.settleBtn} loading={settleMutation.isPending} disabled={settleMutation.isPending || openIssues.length > 0} onPress={() => {
                Alert.alert(t('Confirm Escrow Release'), t('This will release {{amount}} to the supplier and mark the order COMPLETED. Proceed?', { amount: formatPaise(netSupplierPayoutPaise) }), [
                    { text: t('Cancel'), style: 'cancel' },
                    { text: t('Release Payout'), onPress: () => settleMutation.mutate() },
                ]);
            }}>
                {openIssues.length > 0
                ? t('Resolve {{count}} Dispute(s) First', { count: openIssues.length })
                : t('Release Escrow Payout to Supplier')}
              </Button>)}

            {isSettled && (<Text style={[styles.subtext, { textAlign: 'center', marginTop: 12, color: '#2E7D32' }]}>
                {t('✓ Order has been fully settled and finalized.')}
              </Text>)}
          </Card.Content>
        </Card>

        
        <Text variant="titleMedium" style={styles.sectionHeader}>
          {t('Disputes & Issues ({{count}})', { count: issues.length })}
        </Text>

        {issues.length === 0 ? (<Card style={styles.card}>
            <Card.Content>
              <Text style={[styles.subtext, { textAlign: 'center' }]}>
                {t('No disputes reported for this order. Clean delivery!')}
              </Text>
            </Card.Content>
          </Card>) : (issues.map((iss) => (<Card key={iss._id} style={styles.issueCard}>
              <Card.Content>
                <View style={styles.row}>
                  <Text variant="titleSmall" style={{ fontWeight: 'bold' }}>
                    {t('Flat {{flatLabel}} ({{residentName}})', { flatLabel: iss.flatLabel, residentName: iss.residentName })}
                  </Text>
                  <Chip style={{ height: 26 }} textStyle={{ fontSize: 11, fontWeight: 'bold' }}>
                    {translateIfKnown(`groupOrders.status.${iss.status}`, iss.status)}
                  </Chip>
                </View>

                <Text style={styles.subtext}>
                  {translateIfKnown(`groupOrders.issueType.${iss.issueType}`, iss.issueType.replace('_', ' '))} • {t('Claim: {{amount}}', { amount: formatPaise(iss.refundAmountPaise) })}
                </Text>
                <Text style={[styles.subtext, { marginTop: 4, fontStyle: 'italic' }]}>
                  "<TranslatedText style={[styles.subtext, { fontStyle: 'italic' }]}>{iss.description}</TranslatedText>"
                </Text>

                {iss.status === 'ESCALATED' && (<Button mode="contained" style={styles.ruleBtn} onPress={() => {
                    setActiveIssue(iss);
                    setDecision('REFUND');
                    setNote(t('President approved refund after reviewing dispute proof'));
                    setModalVisible(true);
                }}>
                    {t('Issue Presidential Ruling')}
                  </Button>)}
              </Card.Content>
            </Card>)))}
      </ScrollView>

      
      <Portal>
        <Modal visible={modalVisible} onDismiss={() => setModalVisible(false)} contentContainerStyle={styles.modalContent}>
          <Text variant="titleMedium" style={{ fontWeight: 'bold', marginBottom: 12 }}>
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
            <Button mode="text" onPress={() => setModalVisible(false)}>
              {t('Cancel')}
            </Button>
            <Button mode="contained" loading={resolveMutation.isPending} onPress={() => resolveMutation.mutate()}>
              {t('Apply Binding Ruling')}
            </Button>
          </View>
        </Modal>
      </Portal>
    </SafeAreaView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    card: { backgroundColor: '#FFFFFF', marginBottom: 16 },
    issueCard: { backgroundColor: '#FFFFFF', marginBottom: 10 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { fontWeight: 'bold' },
    divider: { marginVertical: 12 },
    label: { color: '#666666' },
    value: { fontWeight: 'bold' },
    subtext: { color: '#666666', fontSize: 13 },
    sectionHeader: { fontWeight: 'bold', marginVertical: 12, color: '#333333' },
    settleBtn: { backgroundColor: '#1B5E20', marginTop: 16 },
    ruleBtn: { backgroundColor: '#512DA8', marginTop: 8 },
    errorText: { color: '#C62828', fontSize: 16 },
    modalContent: { backgroundColor: '#FFFFFF', padding: 24, margin: 20, borderRadius: 8 },
});
