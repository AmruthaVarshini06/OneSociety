import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert } from 'react-native';
import { Text, Button, Card, Chip, ActivityIndicator, TextInput, Portal, Modal, } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { listIssues, supplierRespondIssue } from '../../../src/services/disputes';
import { formatLocaleNumber, translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';
function formatPaise(paise) {
    return `₹${formatLocaleNumber((paise || 0) / 100, undefined, { minimumFractionDigits: 2 })}`;
}
export default function SupplierIssuesScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const queryClient = useQueryClient();
    const [activeIssue, setActiveIssue] = useState(null);
    const [responseAction, setResponseAction] = useState('REFUND');
    const [responseNote, setResponseNote] = useState('');
    const [modalVisible, setModalVisible] = useState(false);
    const { data, isLoading, isError, refetch } = useQuery({
        queryKey: ['order-issues', id],
        queryFn: () => listIssues(id),
        enabled: !!id,
    });
    const issues = data?.issues ?? [];
    const respondMutation = useMutation({
        mutationFn: () => supplierRespondIssue(id, activeIssue._id, {
            action: responseAction,
            note: responseNote,
        }),
        onSuccess: () => {
            setModalVisible(false);
            queryClient.invalidateQueries({ queryKey: ['order-issues', id] });
            Alert.alert(t('Response Submitted'), t('Your response has been recorded.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message ?? err.message ?? t('Failed to respond'));
        },
    });
    if (isLoading) {
        return (<SafeAreaView style={styles.center}>
        <ActivityIndicator size="large"/>
        <Text style={styles.subtext}>{t('Loading issues...')}</Text>
      </SafeAreaView>);
    }
    if (isError) {
        return (<SafeAreaView style={styles.center}>
        <Text style={styles.errorText}>{t('Failed to load disputes.')}</Text>
        <Button mode="outlined" onPress={() => refetch()} style={{ marginTop: 16 }}>
          {t('Retry')}
        </Button>
      </SafeAreaView>);
    }
    return (<SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text variant="titleMedium" style={styles.headerTitle}>
          {t('Resident Delivery Issues ({{count}})', { count: issues.length })}
        </Text>

        {issues.length === 0 ? (<Card style={styles.card}>
            <Card.Content>
              <Text style={[styles.subtext, { textAlign: 'center' }]}>
                {t('No issues reported by residents for this order.')}
              </Text>
            </Card.Content>
          </Card>) : (issues.map((iss) => {
            const isOpen = iss.status === 'OPEN' || iss.status === 'ESCALATED';
            return (<Card key={iss._id} style={styles.issueCard}>
                <Card.Content>
                  <View style={styles.row}>
                    <Text variant="titleSmall" style={{ fontWeight: 'bold' }}>
                      {t('Flat {{flatLabel}} ({{residentName}})', { flatLabel: iss.flatLabel, residentName: iss.residentName })}
                    </Text>
                    <Chip style={{
                    backgroundColor: iss.status === 'RESOLVED_REFUND'
                        ? '#E8F5E9'
                        : iss.status === 'ESCALATED'
                            ? '#EDE7F6'
                            : '#FFF9C4',
                    height: 28,
                }} textStyle={{ fontSize: 11, fontWeight: 'bold' }}>
                      {translateIfKnown(`groupOrders.status.${iss.status}`, iss.status)}
                    </Chip>
                  </View>

                  <Text style={[styles.subtext, { marginTop: 4 }]}>
                    {t('Type:')} <Text style={{ fontWeight: 'bold' }}>{translateIfKnown(`groupOrders.issueType.${iss.issueType}`, iss.issueType.replace('_', ' '))}</Text>
                  </Text>
                  <Text style={styles.subtext}>
                    {t('Quantity: {{qty}} | Potential Refund: {{amount}}', { qty: iss.item.quantity, amount: formatPaise(iss.refundAmountPaise) })}
                  </Text>
                  <Text style={[styles.subtext, { marginTop: 4, fontStyle: 'italic' }]}>
                    "<TranslatedText style={[styles.subtext, { fontStyle: 'italic' }]}>{iss.description}</TranslatedText>"
                  </Text>

                  {iss.supplierResponse && (<View style={styles.responseBox}>
                      <Text style={{ fontWeight: 'bold', fontSize: 12 }}>
                        {t('Your Response: {{action}}', { action: iss.supplierResponse.action })}
                      </Text>
                      {iss.supplierResponse.note && (<Text style={styles.subtext}>{t('Note: {{note}}', { note: iss.supplierResponse.note })}</Text>)}
                    </View>)}

                  {isOpen && (<View style={styles.actionsRow}>
                      <Button mode="contained" style={styles.refundBtn} onPress={() => {
                        setActiveIssue(iss);
                        setResponseAction('REFUND');
                        setResponseNote(t('Refund approved for {{qty}} item(s)', { qty: iss.item.quantity }));
                        setModalVisible(true);
                    }}>
                        {t('Approve Refund')}
                      </Button>
                      <Button mode="outlined" onPress={() => {
                        setActiveIssue(iss);
                        setResponseAction('REPLACEMENT');
                        setResponseNote(t('Will provide replacement within 2 days'));
                        setModalVisible(true);
                    }}>
                        {t('Offer Replacement')}
                      </Button>
                    </View>)}
                </Card.Content>
              </Card>);
        }))}
      </ScrollView>

      
      <Portal>
        <Modal visible={modalVisible} onDismiss={() => setModalVisible(false)} contentContainerStyle={styles.modalContent}>
          <Text variant="titleMedium" style={{ fontWeight: 'bold', marginBottom: 12 }}>
            {t('Respond to Issue: Flat {{flatLabel}}', { flatLabel: activeIssue?.flatLabel })}
          </Text>
          <Text style={[styles.subtext, { marginBottom: 12 }]}>
            {t('Action:')}{' '}
            <Text style={{ fontWeight: 'bold', color: responseAction === 'REFUND' ? '#2E7D32' : '#1565C0' }}>
              {responseAction}
            </Text>
            {responseAction === 'REFUND' &&
            t(' ({{amount}} will be returned from escrow)', { amount: formatPaise(activeIssue?.refundAmountPaise ?? 0) })}
          </Text>
          <TextInput label={t('Resolution Note / Message to Resident')} value={responseNote} onChangeText={setResponseNote} mode="outlined" multiline numberOfLines={2} style={{ marginBottom: 16 }}/>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <Button mode="text" onPress={() => setModalVisible(false)}>
              {t('Cancel')}
            </Button>
            <Button mode="contained" loading={respondMutation.isPending} onPress={() => respondMutation.mutate()}>
              {t('Confirm')}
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
    headerTitle: { fontWeight: 'bold', marginBottom: 12, color: '#333333' },
    card: { backgroundColor: '#FFFFFF', marginBottom: 16 },
    issueCard: { backgroundColor: '#FFFFFF', marginBottom: 10 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    subtext: { color: '#666666', fontSize: 13 },
    actionsRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
    refundBtn: { backgroundColor: '#2E7D32' },
    responseBox: { backgroundColor: '#F5F5F5', padding: 8, borderRadius: 6, marginTop: 8 },
    errorText: { color: '#C62828', fontSize: 16 },
    modalContent: { backgroundColor: '#FFFFFF', padding: 24, margin: 20, borderRadius: 8 },
});
