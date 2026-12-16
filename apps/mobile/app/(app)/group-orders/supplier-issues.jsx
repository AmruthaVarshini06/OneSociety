import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { Text, Button, ActivityIndicator, TextInput, Portal, Modal } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { listIssues, supplierRespondIssue } from '../../../src/services/disputes';

function formatPaise(paise) {
    const num = Number(paise);
    if (!Number.isFinite(num))
        return '₹0.00';
    return `₹${(num / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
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
            Alert.alert(t('Error'), err?.response?.data?.message ?? err.message ?? t('Failed to respond'));
        },
    });

    if (isLoading) {
        return (
          <SafeAreaView style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
            <Text style={styles.subtext}>{t('Loading issues...')}</Text>
          </SafeAreaView>
        );
    }

    if (isError) {
        return (
          <SafeAreaView style={styles.center}>
            <Text style={styles.errorText}>{t('Failed to load disputes.')}</Text>
            <Button mode="contained" buttonColor="#1D4ED8" onPress={() => refetch()} style={{ marginTop: 12 }}>
              {t('Retry')}
            </Button>
          </SafeAreaView>
        );
    }

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <Text style={styles.heroEyebrow}>{t('SUPPLIER DISPUTE INBOX')}</Text>
              <Text variant="headlineSmall" style={styles.heroTitle}>
                {t('Resident Delivery Issues ({{count}})', { count: issues.length })}
              </Text>
            </View>

            {issues.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.subtext}>
                  {t('No issues reported by residents for this order.')}
                </Text>
              </View>
            ) : (
              issues.map((iss) => {
                  const isOpen = iss.status === 'OPEN' || iss.status === 'ESCALATED';
                  return (
                    <View key={iss._id} style={styles.issueCard}>
                      <View style={styles.row}>
                        <Text style={styles.flatTitle}>
                          {t('Flat {{flatLabel}} ({{residentName}})', { flatLabel: iss.flatLabel, residentName: iss.residentName })}
                        </Text>
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>{iss.status}</Text>
                        </View>
                      </View>

                      <Text style={styles.subtext}>
                        {iss.issueType.replace(/_/g, ' ')} • {t('Qty: {{qty}}', { qty: iss.item.quantity })} • {t('Claim: {{amount}}', { amount: formatPaise(iss.refundAmountPaise) })}
                      </Text>
                      <Text style={styles.quoteText}>“{iss.description}”</Text>

                      {iss.supplierResponse && (
                        <View style={styles.responseBox}>
                          <Text style={styles.responseTitle}>
                            {t('Your Response: {{action}}', { action: iss.supplierResponse.action })}
                          </Text>
                          {!!iss.supplierResponse.note && (
                            <Text style={styles.subtext}>{iss.supplierResponse.note}</Text>
                          )}
                        </View>
                      )}

                      {isOpen && (
                        <View style={styles.actionsRow}>
                          <TouchableOpacity
                            style={styles.refundBtn}
                            onPress={() => {
                                setActiveIssue(iss);
                                setResponseAction('REFUND');
                                setResponseNote(t('Refund approved for {{qty}} item(s)', { qty: iss.item.quantity }));
                                setModalVisible(true);
                            }}
                          >
                            <Text style={styles.refundBtnText}>{t('Approve Refund')}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.replaceBtn}
                            onPress={() => {
                                setActiveIssue(iss);
                                setResponseAction('REPLACEMENT');
                                setResponseNote(t('Will provide replacement within 2 days'));
                                setModalVisible(true);
                            }}
                          >
                            <Text style={styles.replaceBtnText}>{t('Offer Replacement')}</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  );
              })
            )}
          </View>
        </ScrollView>

        <Portal>
          <Modal visible={modalVisible} onDismiss={() => setModalVisible(false)} contentContainerStyle={styles.modalContent}>
            <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>
              {t('Respond to Issue: Flat {{flatLabel}}', { flatLabel: activeIssue?.flatLabel })}
            </Text>
            <Text style={[styles.subtext, { marginBottom: 12 }]}>
              {t('Action:')}{' '}
              <Text style={{ fontWeight: '800', color: responseAction === 'REFUND' ? '#15803D' : '#1D4ED8' }}>
                {responseAction}
              </Text>
              {responseAction === 'REFUND' &&
                t(' ({{amount}} will be returned from escrow)', { amount: formatPaise(activeIssue?.refundAmountPaise ?? 0) })}
            </Text>
            <TextInput
              label={t('Resolution Note / Message to Resident')}
              value={responseNote}
              onChangeText={setResponseNote}
              mode="outlined"
              multiline
              numberOfLines={2}
              style={{ marginBottom: 16 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
              <Button mode="text" onPress={() => setModalVisible(false)}>{t('Cancel')}</Button>
              <Button mode="contained" buttonColor="#1D4ED8" loading={respondMutation.isPending} onPress={() => respondMutation.mutate()}>
                {t('Confirm')}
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
    heroCard: { backgroundColor: '#1E40AF', borderRadius: 18, padding: 18, gap: 4 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 0.6 },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    issueCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    flatTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    badge: { backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    badgeText: { fontSize: 10, fontWeight: '800', color: '#B45309' },
    quoteText: { fontSize: 13, color: '#334155', fontStyle: 'italic' },
    subtext: { color: '#64748B', fontSize: 13 },
    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
    refundBtn: { flex: 1, backgroundColor: '#16A34A', paddingVertical: 11, borderRadius: 10, alignItems: 'center' },
    refundBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
    replaceBtn: { flex: 1, borderWidth: 1, borderColor: '#1D4ED8', paddingVertical: 11, borderRadius: 10, alignItems: 'center' },
    replaceBtnText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
    responseBox: { backgroundColor: '#F8FAFC', padding: 10, borderRadius: 8, gap: 2 },
    responseTitle: { fontWeight: '700', fontSize: 12, color: '#0F172A' },
    errorText: { color: '#DC2626', fontSize: 15, fontWeight: '700' },
    modalContent: { backgroundColor: '#FFFFFF', padding: 24, margin: 20, borderRadius: 16, maxWidth: 480, alignSelf: 'center', width: '90%' },
});
