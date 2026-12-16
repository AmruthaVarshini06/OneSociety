import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { Text, TextInput, ActivityIndicator, Divider } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getGroupOrder } from '../../../src/services/group-orders';
import { getMyDeliveryPass } from '../../../src/services/delivery';
import { reportIssue, listIssues, escalateIssue } from '../../../src/services/disputes';

const ISSUE_TYPES = [
    { key: 'QUALITY', label: 'Quality Issue / Damaged' },
    { key: 'QUANTITY_SHORT', label: 'Quantity Short' },
    { key: 'MISSING_ITEM', label: 'Missing Item' },
];

export default function ReportIssueScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [issueType, setIssueType] = useState('QUALITY');
    const [quantity, setQuantity] = useState('1');
    const [description, setDescription] = useState('');

    const { data: orderData, isLoading: isOrderLoading } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const { data: passData, isLoading: isPassLoading } = useQuery({
        queryKey: ['my-delivery-pass', id],
        queryFn: () => getMyDeliveryPass(id),
        enabled: !!id,
    });

    const { data: issuesData } = useQuery({
        queryKey: ['order-issues', id],
        queryFn: () => listIssues(id),
        enabled: !!id,
    });

    const order = orderData?.order;
    const pass = passData?.pass;
    const issues = issuesData?.issues ?? [];

    const reportMutation = useMutation({
        mutationFn: () => reportIssue(id, {
            productName: order?.productName ?? 'Item',
            quantity: parseInt(quantity, 10) || 1,
            issueType,
            description,
        }),
        onSuccess: () => {
            setDescription('');
            queryClient.invalidateQueries({ queryKey: ['order-issues', id] });
            Alert.alert(t('Issue Reported'), t('Your dispute was submitted. The supplier has been notified.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err?.response?.data?.message ?? err.message ?? t('Failed to report issue'));
        },
    });

    const escalateMutation = useMutation({
        mutationFn: (issueId) => escalateIssue(id, issueId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['order-issues', id] });
            Alert.alert(t('Escalated'), t('Dispute escalated to society President for resolution.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err?.response?.data?.message ?? err.message ?? t('Failed to escalate issue'));
        },
    });

    if (isOrderLoading || isPassLoading) {
        return (
          <SafeAreaView style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
            <Text style={styles.subtext}>{t('Loading issue details...')}</Text>
          </SafeAreaView>
        );
    }

    if (!order || !pass || pass.status !== 'DELIVERED') {
        return (
          <SafeAreaView style={styles.center}>
            <View style={styles.emptyCard}>
              <MaterialCommunityIcons name="package-variant-closed" size={42} color="#64748B"/>
              <Text variant="titleMedium" style={styles.emptyTitle}>{t('Delivery Not Confirmed')}</Text>
              <Text style={[styles.subtext, { textAlign: 'center' }]}>
                {t('Issues can only be reported after package pickup is confirmed.')}
              </Text>
              <TouchableOpacity style={styles.outlineBtn} onPress={() => router.back()}>
                <Text style={styles.outlineBtnText}>{t('Go Back')}</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        );
    }

    const deliveredAt = pass.deliveredAt ? new Date(pass.deliveredAt).getTime() : Date.now();
    const windowEnd = deliveredAt + 24 * 3600_000;
    const msRemaining = Math.max(0, windowEnd - Date.now());
    const hoursLeft = Math.floor(msRemaining / 3600_000);
    const minsLeft = Math.floor((msRemaining % 3600_000) / 60_000);
    const isWindowClosed = msRemaining <= 0;

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={[styles.windowBanner, isWindowClosed ? styles.windowClosed : styles.windowOpen]}>
              <MaterialCommunityIcons
                name={isWindowClosed ? 'clock-alert-outline' : 'clock-check-outline'}
                size={22}
                color={isWindowClosed ? '#DC2626' : '#B45309'}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.windowTitle, { color: isWindowClosed ? '#DC2626' : '#B45309' }]}>
                  {isWindowClosed
                    ? t('24-Hour Issue Window Closed')
                    : t('24-Hour Dispute Window: {{hours}}h {{mins}}m left', { hours: hoursLeft, mins: minsLeft })}
                </Text>
                <Text style={styles.subtext}>
                  {isWindowClosed
                    ? t('The 24-hour window to report issues has expired. Delivery is finalized.')
                    : t('Report any damaged items, quantity discrepancies, or quality issues before escrow is released.')}
                </Text>
              </View>
            </View>

            {!isWindowClosed && (
              <View style={styles.card}>
                <Text variant="titleMedium" style={styles.sectionTitle}>
                  {t('Report an Issue: {{productName}}', { productName: order.productName })}
                </Text>

                <Text style={styles.fieldLabel}>{t('Issue Type')}</Text>
                <View style={styles.pillRow}>
                  {ISSUE_TYPES.map((tp) => {
                      const active = issueType === tp.key;
                      return (
                        <TouchableOpacity
                          key={tp.key}
                          style={[styles.pill, active && styles.pillActive]}
                          onPress={() => setIssueType(tp.key)}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>{t(tp.label)}</Text>
                        </TouchableOpacity>
                      );
                  })}
                </View>

                <TextInput
                  label={t('Quantity Affected ({{unit}})', { unit: order.unit })}
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="number-pad"
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#1D4ED8"
                  style={styles.input}
                />

                <TextInput
                  label={t('Detailed Description (min 10 chars)')}
                  value={description}
                  onChangeText={setDescription}
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#1D4ED8"
                  multiline
                  numberOfLines={3}
                  style={styles.input}
                  placeholder={t('Describe the issue clearly for the supplier...')}
                />

                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={reportMutation.isPending || description.trim().length < 10}
                  style={[styles.submitBtn, (reportMutation.isPending || description.trim().length < 10) && styles.btnDisabled]}
                  onPress={() => reportMutation.mutate()}
                >
                  {reportMutation.isPending ? (
                    <ActivityIndicator size="small" color="#FFFFFF"/>
                  ) : (
                    <>
                      <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#FFFFFF"/>
                      <Text style={styles.submitBtnText}>{t('Submit Issue to Supplier')}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                {t('Reported Issues ({{count}})', { count: issues.length })}
              </Text>

              {issues.length === 0 ? (
                <Text style={[styles.subtext, { textAlign: 'center', paddingVertical: 12 }]}>
                  {t('No issues reported for your flat.')}
                </Text>
              ) : (
                <View style={{ gap: 10 }}>
                  {issues.map((iss) => {
                      const isResolved = iss.status === 'RESOLVED_REFUND' || iss.status === 'RESOLVED_REPLACEMENT';
                      const badgeBg = isResolved ? '#DCFCE7' : iss.status === 'ESCALATED' ? '#EDE9FE' : '#FEF3C7';
                      const badgeText = isResolved ? '#15803D' : iss.status === 'ESCALATED' ? '#7C3AED' : '#B45309';
                      return (
                        <View key={iss._id} style={styles.issueCard}>
                          <View style={styles.issueHeader}>
                            <Text style={styles.issueTitle}>
                              {iss.issueType.replace(/_/g, ' ')} • {iss.item.quantity} × {order.unit}
                            </Text>
                            <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
                              <Text style={[styles.statusBadgeText, { color: badgeText }]}>{iss.status}</Text>
                            </View>
                          </View>
                          <Text style={styles.issueDesc}>{iss.description}</Text>
                          {!!iss.supplierResponse && (
                            <View style={styles.replyBox}>
                              <Text style={styles.replyLabel}>{t('Supplier Response:')}</Text>
                              <Text style={styles.replyText}>{iss.supplierResponse}</Text>
                            </View>
                          )}
                          {!isResolved && iss.status !== 'ESCALATED' && (
                            <>
                              <Divider style={{ backgroundColor: '#E2E8F0' }}/>
                              <TouchableOpacity
                                style={styles.escalateBtn}
                                disabled={escalateMutation.isPending}
                                onPress={() => escalateMutation.mutate(iss._id)}
                              >
                                <MaterialCommunityIcons name="shield-alert-outline" size={16} color="#B45309"/>
                                <Text style={styles.escalateBtnText}>{t('Escalate to President')}</Text>
                              </TouchableOpacity>
                            </>
                          )}
                        </View>
                      );
                  })}
                </View>
              )}
            </View>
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
    windowBanner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
    },
    windowOpen: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
    windowClosed: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    windowTitle: { fontSize: 14, fontWeight: '800', marginBottom: 2 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pill: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    pillActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
    pillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    pillTextActive: { color: '#FFFFFF' },
    input: { backgroundColor: '#FFFFFF' },
    subtext: { color: '#475569', fontSize: 13, lineHeight: 18 },
    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#DC2626',
        paddingVertical: 14,
        borderRadius: 12,
    },
    btnDisabled: { backgroundColor: '#94A3B8' },
    submitBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    issueCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    issueHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    issueTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A', flex: 1 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    statusBadgeText: { fontSize: 10, fontWeight: '800' },
    issueDesc: { fontSize: 13, color: '#334155', lineHeight: 18 },
    replyBox: { backgroundColor: '#EFF6FF', padding: 10, borderRadius: 8, gap: 2 },
    replyLabel: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
    replyText: { fontSize: 12, color: '#1E3A8A' },
    escalateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#FEF3C7',
        paddingVertical: 9,
        borderRadius: 8,
    },
    escalateBtnText: { fontSize: 12, fontWeight: '700', color: '#B45309' },
    outlineBtn: { borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, marginTop: 6 },
    outlineBtnText: { color: '#334155', fontWeight: '700' },
});
