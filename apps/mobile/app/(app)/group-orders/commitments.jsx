import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity, Platform } from 'react-native';
import { Text, Button, ActivityIndicator, Divider, TextInput, Modal, Portal } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getGroupOrder } from '../../../src/services/group-orders';
import { getCommitmentSummary, openOrder, openPaymentWindow, closePaymentWindow } from '../../../src/services/commitments';

function formatPaise(paise) {
    const num = Number(paise);
    if (!Number.isFinite(num))
        return '₹0.00';
    return `₹${(num / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

export default function GroupOrderCommitmentsScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const queryClient = useQueryClient();
    const [hoursModalVisible, setHoursModalVisible] = useState(false);
    const [paymentHours, setPaymentHours] = useState('48');

    const { data: orderData, isLoading: isOrderLoading } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const { data: summary, isLoading: isSummaryLoading, isError, refetch } = useQuery({
        queryKey: ['commitments-summary', id],
        queryFn: () => getCommitmentSummary(id),
        enabled: !!id,
    });

    const order = orderData?.order;

    const openOrderMutation = useMutation({
        mutationFn: () => openOrder(id),
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['commitments-summary', id] });
            Alert.alert(t('Order Opened'), t('Created {{count}} commitments from demand pooling.', { count: data.commitmentsCount }));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err?.response?.data?.message ?? err.message ?? t('Failed to open order'));
        },
    });

    const openPaymentMutation = useMutation({
        mutationFn: () => openPaymentWindow(id, parseInt(paymentHours, 10) || 48),
        onSuccess: () => {
            setHoursModalVisible(false);
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['commitments-summary', id] });
            Alert.alert(t('Success'), t('Payment window is now OPEN.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err?.response?.data?.message ?? err.message ?? t('Failed to open payment window'));
        },
    });

    const closePaymentMutation = useMutation({
        mutationFn: () => closePaymentWindow(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['commitments-summary', id] });
            Alert.alert(t('Success'), t('Payment window closed. Orders reconciled.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err?.response?.data?.message ?? err.message ?? t('Failed to close payment window'));
        },
    });

    if (isOrderLoading || isSummaryLoading) {
        return (
          <SafeAreaView style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
            <Text style={styles.subtext}>{t('Loading commitments...')}</Text>
          </SafeAreaView>
        );
    }

    if (isError || !order || !summary) {
        return (
          <SafeAreaView style={styles.center}>
            <Text style={styles.errorText}>{t('Failed to load commitments summary.')}</Text>
            <Button mode="contained" buttonColor="#1D4ED8" onPress={() => refetch()} style={{ marginTop: 12 }}>
              {t('Retry')}
            </Button>
          </SafeAreaView>
        );
    }

    const { counts, totalPaidPaise, totalPaidUnits, commitments } = summary;

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.heroEyebrow}>{t('COMMITMENTS & ESCROW')}</Text>
                  <Text variant="headlineSmall" style={styles.heroTitle}>{order.productName}</Text>
                </View>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusBadgeText}>{order.status}</Text>
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.statsGrid}>
                <View style={[styles.statBox, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                  <Text style={[styles.statNumber, { color: '#15803D' }]}>{counts.paid}</Text>
                  <Text style={styles.statLabel}>{t('Paid')}</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
                  <Text style={[styles.statNumber, { color: '#B45309' }]}>{counts.pending}</Text>
                  <Text style={styles.statLabel}>{t('Pending')}</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{counts.cancelled}</Text>
                  <Text style={styles.statLabel}>{t('Cancelled')}</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{counts.refunded}</Text>
                  <Text style={styles.statLabel}>{t('Refunded')}</Text>
                </View>
              </View>

              <Divider style={styles.divider}/>

              <View style={styles.row}>
                <Text style={styles.label}>{t('Paid Units Collected')}</Text>
                <Text style={styles.value}>
                  {totalPaidUnits} / {order.minimumQuantity} {t('min required')}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>{t('Total Escrow Collected')}</Text>
                <Text style={[styles.value, { color: '#15803D', fontSize: 16 }]}>
                  {formatPaise(totalPaidPaise)}
                </Text>
              </View>
            </View>

            {order.status === 'SUPPLIER_SELECTED' && (
              <View style={[styles.actionCard, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                <Text style={[styles.actionTitle, { color: '#15803D' }]}>{t('Ready to Open Order')}</Text>
                <Text style={styles.subtext}>
                  {t('Supplier is selected. Opening order locks the bulk tier price for all residents and prepares commitments.')}
                </Text>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#16A34A' }]}
                  disabled={openOrderMutation.isPending}
                  onPress={() => openOrderMutation.mutate()}
                >
                  <Text style={styles.actionBtnText}>{t('Open Order for Commitments')}</Text>
                </TouchableOpacity>
              </View>
            )}

            {order.status === 'GROUP_ORDER_OPEN' && (
              <View style={[styles.actionCard, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
                <Text style={[styles.actionTitle, { color: '#B45309' }]}>{t('Ready for Payment')}</Text>
                <Text style={styles.subtext}>
                  {t('Order is open. Open the payment window to notify residents to pay into escrow.')}
                </Text>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#D97706' }]}
                  onPress={() => setHoursModalVisible(true)}
                >
                  <Text style={styles.actionBtnText}>{t('Open Payment Window')}</Text>
                </TouchableOpacity>
              </View>
            )}

            {order.status === 'PAYMENT_WINDOW' && (
              <View style={[styles.actionCard, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                <Text style={[styles.actionTitle, { color: '#1D4ED8' }]}>{t('Payment Window Active')}</Text>
                <Text style={styles.subtext}>
                  {t('Residents are completing payments. Close the window early once paid commitments meet requirements.')}
                </Text>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#DC2626' }]}
                  disabled={closePaymentMutation.isPending}
                  onPress={() => {
                      if (Platform.OS === 'web') {
                          closePaymentMutation.mutate();
                          return;
                      }
                      Alert.alert(t('Close Payment Window?'), t('This will cancel all unpaid commitments and transition to delivery if minimum units are reached.'), [
                          { text: t('Cancel'), style: 'cancel' },
                          { text: t('Close Now'), onPress: () => closePaymentMutation.mutate() },
                      ]);
                  }}
                >
                  <Text style={styles.actionBtnText}>{t('Close Payment Window Now')}</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                {t('Resident Commitments ({{count}})', { count: commitments.length })}
              </Text>

              {commitments.length === 0 ? (
                <Text style={[styles.subtext, { textAlign: 'center', paddingVertical: 12 }]}>
                  {t('No commitments generated yet.')}
                </Text>
              ) : (
                <View style={{ gap: 10 }}>
                  {commitments.map((c) => {
                      const isPaid = c.status === 'PAID';
                      return (
                        <View key={c._id} style={styles.commitmentCard}>
                          <View style={styles.row}>
                            <Text style={styles.flatTitle}>
                              {t('Flat {{flatNumber}}', { flatNumber: c.flatNumber })} • {c.residentName}
                            </Text>
                            <View style={[styles.cBadge, { backgroundColor: isPaid ? '#DCFCE7' : '#FEF3C7' }]}>
                              <Text style={[styles.cBadgeText, { color: isPaid ? '#15803D' : '#B45309' }]}>
                                {c.status}
                              </Text>
                            </View>
                          </View>
                          <View style={styles.row}>
                            <Text style={styles.subtext}>
                              {c.quantityWanted} × {order.unit} @ {formatPaise(c.pricePerUnit)}
                            </Text>
                            <Text style={styles.cAmount}>{formatPaise(c.totalAmountPaise)}</Text>
                          </View>
                        </View>
                      );
                  })}
                </View>
              )}
            </View>
          </View>
        </ScrollView>

        <Portal>
          <Modal visible={hoursModalVisible} onDismiss={() => setHoursModalVisible(false)} contentContainerStyle={styles.modalContent}>
            <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>
              {t('Open Payment Window')}
            </Text>
            <Text style={[styles.subtext, { marginBottom: 14 }]}>
              {t('Specify how many hours residents have to complete payment into escrow:')}
            </Text>
            <TextInput
              label={t('Duration in hours')}
              value={paymentHours}
              onChangeText={setPaymentHours}
              keyboardType="number-pad"
              mode="outlined"
              style={{ marginBottom: 16 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
              <Button mode="text" onPress={() => setHoursModalVisible(false)}>{t('Cancel')}</Button>
              <Button mode="contained" buttonColor="#1D4ED8" loading={openPaymentMutation.isPending} onPress={() => openPaymentMutation.mutate()}>
                {t('Confirm & Open')}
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
    statusBadge: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    statsGrid: { flexDirection: 'row', gap: 10 },
    statBox: {
        flex: 1,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingVertical: 10,
        alignItems: 'center',
    },
    statNumber: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
    statLabel: { fontSize: 11, color: '#64748B', marginTop: 2, fontWeight: '600' },
    divider: { backgroundColor: '#E2E8F0' },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { fontSize: 13, color: '#64748B', fontWeight: '600' },
    value: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    actionCard: { borderRadius: 16, padding: 16, borderWidth: 1, gap: 10 },
    actionTitle: { fontSize: 15, fontWeight: '800' },
    actionBtn: { paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
    actionBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    commitmentCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    flatTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    cBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    cBadgeText: { fontSize: 10, fontWeight: '800' },
    cAmount: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    subtext: { color: '#475569', fontSize: 13, lineHeight: 18 },
    errorText: { color: '#DC2626', fontSize: 15, fontWeight: '700' },
    modalContent: { backgroundColor: '#FFFFFF', padding: 24, margin: 20, borderRadius: 16, maxWidth: 460, alignSelf: 'center', width: '90%' },
});
