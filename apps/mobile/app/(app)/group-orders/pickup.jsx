import React from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { Text, ActivityIndicator, Divider } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getMyDeliveryPass, verifyDeliveryQr } from '../../../src/services/delivery';

export default function ResidentPickupScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();

    const { data, isLoading, isError } = useQuery({
        queryKey: ['my-delivery-pass', id],
        queryFn: () => getMyDeliveryPass(id),
        enabled: !!id,
    });

    const pass = data?.pass;

    const verifyMutation = useMutation({
        mutationFn: (token) => verifyDeliveryQr(id, token),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['my-delivery-pass', id] });
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            Alert.alert(t('Delivery Confirmed!'), t('Your package delivery has been verified successfully.'));
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? err.message ?? t('Verification failed');
            Alert.alert(t('Verification Error'), msg);
        },
    });

    if (isLoading) {
        return (
          <SafeAreaView style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
            <Text style={styles.subtext}>{t('Loading delivery pass...')}</Text>
          </SafeAreaView>
        );
    }

    if (isError || !pass) {
        return (
          <SafeAreaView style={styles.center}>
            <View style={styles.emptyCard}>
              <MaterialCommunityIcons name="qrcode-remove" size={42} color="#64748B"/>
              <Text variant="titleMedium" style={styles.emptyTitle}>{t('No Delivery Pass Found')}</Text>
              <Text style={[styles.subtext, { textAlign: 'center' }]}>
                {t('Your delivery pass will be generated once the supplier dispatches the order.')}
              </Text>
              <TouchableOpacity style={styles.outlineBtn} onPress={() => router.back()}>
                <Text style={styles.outlineBtnText}>{t('Go Back')}</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        );
    }

    const isDelivered = pass.status === 'DELIVERED';
    const isAtGate = pass.status === 'AT_GATE';
    const badgeBg = isDelivered ? '#DCFCE7' : isAtGate ? '#E0F2FE' : '#FEF3C7';
    const badgeColor = isDelivered ? '#15803D' : isAtGate ? '#0369A1' : '#B45309';

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.heroEyebrow}>{t('GROUP BUY DELIVERY PASS')}</Text>
                  <Text variant="headlineSmall" style={styles.heroTitle}>
                    {pass.flatLabel ?? t('My Flat')}
                  </Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
                  <Text style={[styles.statusBadgeText, { color: badgeColor }]}>{pass.status}</Text>
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('Pickup Details')}</Text>

              <View style={styles.infoRow}>
                <Text style={styles.label}>{t('Storage Location')}</Text>
                <Text style={styles.value}>{pass.storageLocation || t('Society Main Gate')}</Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.label}>{t('Delivery Type')}</Text>
                <Text style={styles.value}>
                  {pass.deliveryType === 'SOCIETY_GATE' ? t('Gate Pickup') : t('Door-to-Door')}
                </Text>
              </View>

              <Divider style={styles.divider}/>

              <Text style={styles.checklistTitle}>{t('Package Items Checklist')}</Text>
              <View style={styles.checklist}>
                {pass.items.map((item, idx) => (
                  <View key={idx} style={styles.itemRow}>
                    <MaterialCommunityIcons name="check-circle" size={16} color="#16A34A"/>
                    <Text style={styles.itemName}>
                      {item.productName} — {item.quantity} × {item.unit}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {isDelivered ? (
              <View style={styles.deliveredCard}>
                <View style={styles.deliveredHeader}>
                  <View style={styles.deliveredIcon}>
                    <MaterialCommunityIcons name="check-decagram" size={22} color="#15803D"/>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.deliveredTitle}>{t('Delivery Successfully Verified')}</Text>
                    <Text style={styles.deliveredSub}>
                      {t('Verified via {{method}} on {{date}}.', {
                          method: pass.verificationMethod ?? t('QR scan'),
                          date: pass.deliveredAt ? new Date(pass.deliveredAt).toLocaleString('en-IN') : t('today'),
                      })}
                    </Text>
                  </View>
                </View>
                <Text style={styles.deliveredNote}>
                  {t('You have 24 hours to report any item quality or quantity issues before escrow is settled.')}
                </Text>
              </View>
            ) : (
              <View style={styles.card}>
                <Text variant="titleMedium" style={styles.sectionTitle}>{t('Gate Pickup Verification')}</Text>
                <Text style={styles.subtext}>
                  {t("Visit the society gate and show this single-use QR token to the guard or delivery partner.")}
                </Text>

                <View style={styles.tokenBox}>
                  <Text style={styles.tokenLabel}>{t('SECURE SINGLE-USE QR TOKEN')}</Text>
                  <Text style={styles.tokenText} selectable>{pass.qrToken}</Text>
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={verifyMutation.isPending}
                  style={[styles.verifyBtn, verifyMutation.isPending && { opacity: 0.7 }]}
                  onPress={() => verifyMutation.mutate(pass.qrToken)}
                >
                  {verifyMutation.isPending ? (
                    <ActivityIndicator size="small" color="#FFFFFF"/>
                  ) : (
                    <>
                      <MaterialCommunityIcons name="qrcode-scan" size={18} color="#FFFFFF"/>
                      <Text style={styles.verifyBtnText}>{t('Simulate QR Scan Verification')}</Text>
                    </>
                  )}
                </TouchableOpacity>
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
    statusBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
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
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { fontSize: 13, color: '#64748B', fontWeight: '600' },
    value: { fontSize: 14, color: '#0F172A', fontWeight: '700' },
    divider: { backgroundColor: '#E2E8F0' },
    checklistTitle: { fontSize: 13, fontWeight: '800', color: '#334155' },
    checklist: { gap: 8 },
    itemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        padding: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    itemName: { fontSize: 13, fontWeight: '700', color: '#0F172A', flex: 1 },
    subtext: { color: '#475569', fontSize: 13, lineHeight: 18 },
    deliveredCard: {
        backgroundColor: '#F0FDF4',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#BBF7D0',
        gap: 10,
    },
    deliveredHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    deliveredIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    deliveredTitle: { fontSize: 15, fontWeight: '800', color: '#15803D' },
    deliveredSub: { fontSize: 12, color: '#166534', marginTop: 2 },
    deliveredNote: { fontSize: 13, color: '#166534', lineHeight: 18 },
    tokenBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        padding: 12,
        borderRadius: 12,
        gap: 4,
    },
    tokenLabel: { fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.5 },
    tokenText: { fontSize: 12, fontFamily: 'monospace', color: '#0F172A' },
    verifyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1D4ED8',
        paddingVertical: 13,
        borderRadius: 12,
    },
    verifyBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    outlineBtn: { borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, marginTop: 6 },
    outlineBtnText: { color: '#334155', fontWeight: '700' },
});
