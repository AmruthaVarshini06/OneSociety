import React from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { Text, Button, Divider, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { getMyOffer } from '../../../../src/services/offers';
import { getGroupOrder } from '../../../../src/services/group-orders';

const STATUS_STYLE = {
    PENDING: { bg: '#FEF3C7', text: '#B45309', label: 'Under Review' },
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D', label: 'Accepted' },
    REJECTED: { bg: '#FEE2E2', text: '#DC2626', label: 'Rejected' },
};

function formatPaise(p) {
    const num = Number(p);
    if (!Number.isFinite(num))
        return '₹0.00';
    return `₹${(num / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

export default function MyOfferScreen() {
    const { t } = useTranslation();
    const { orderId } = useLocalSearchParams();

    const { data: orderData } = useQuery({
        queryKey: ['group-order', orderId],
        queryFn: () => getGroupOrder(orderId),
        enabled: !!orderId,
    });

    const { data, isLoading, isError, refetch } = useQuery({
        queryKey: ['my-offer', orderId],
        queryFn: () => getMyOffer(orderId),
        enabled: !!orderId,
    });

    if (isLoading) {
        return (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
          </View>
        );
    }

    if (isError) {
        return (
          <View style={styles.center}>
            <Text style={styles.errorText}>{t('Failed to load offer.')}</Text>
            <Button mode="contained" buttonColor="#1D4ED8" onPress={() => refetch()} style={{ marginTop: 12 }}>
              {t('Retry')}
            </Button>
          </View>
        );
    }

    const unit = orderData?.order?.unit ?? 'unit';
    if (!data?.offer) {
        return (
          <View style={styles.center}>
            <View style={styles.emptyCard}>
              <MaterialCommunityIcons name="tag-off-outline" size={40} color="#64748B"/>
              <Text variant="titleMedium" style={styles.emptyTitle}>
                {t("You haven't submitted an offer yet.")}
              </Text>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => router.push(`/(app)/group-orders/offers/submit?orderId=${orderId}`)}
              >
                <Text style={styles.primaryBtnText}>{t('Submit Offer')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
    }

    const { offer } = data;
    const st = STATUS_STYLE[offer.status] ?? { bg: '#F1F5F9', text: '#475569', label: offer.status };

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.heroEyebrow}>{t('MY SUPPLIER OFFER')}</Text>
                  <Text variant="headlineSmall" style={styles.heroTitle}>
                    {orderData?.order?.productName || t('Group Order Quote')}
                  </Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                  <Text style={[styles.statusBadgeText, { color: st.text }]}>{t(st.label)}</Text>
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('Submitted Price Tiers')}</Text>
              <View style={{ gap: 8 }}>
                {offer.tiers.map((tier, i) => (
                  <View key={i} style={styles.tierRow}>
                    <Text style={styles.tierQty}>{tier.minQuantity}+ {unit}</Text>
                    <Text style={styles.tierPrice}>{formatPaise(tier.pricePerUnit)} / {unit}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('Offer Details')}</Text>
              <Divider style={styles.divider}/>
              <InfoRow label={t('Delivery estimate')} value={t('{{days}} day(s) after confirmation', { days: offer.deliveryDays })}/>
              {!!offer.note && <InfoRow label={t('Note')} value={offer.note}/>}
              <InfoRow label={t('Submitted')} value={new Date(offer.createdAt).toLocaleString('en-IN')}/>
              {offer.updatedAt && offer.updatedAt !== offer.createdAt && (
                <InfoRow label={t('Last updated')} value={new Date(offer.updatedAt).toLocaleString('en-IN')}/>
              )}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

function InfoRow({ label, value }) {
    return (
      <View style={styles.infoRow}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F1F5F9' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        maxWidth: 420,
        gap: 12,
    },
    emptyTitle: { fontWeight: '800', color: '#0F172A', textAlign: 'center' },
    heroCard: { backgroundColor: '#1E40AF', borderRadius: 18, padding: 18, gap: 12 },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 0.6 },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    editBtn: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
    },
    editBtnText: { color: '#1E40AF', fontWeight: '700', fontSize: 13 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    divider: { backgroundColor: '#E2E8F0' },
    tierRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    tierQty: { fontSize: 14, fontWeight: '700', color: '#334155' },
    tierPrice: { fontSize: 15, fontWeight: '800', color: '#1D4ED8' },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, gap: 12 },
    infoLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
    infoValue: { fontSize: 13, color: '#0F172A', fontWeight: '700', flex: 1, textAlign: 'right' },
    errorText: { color: '#DC2626', fontWeight: '700' },
    primaryBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 20, paddingVertical: 11, borderRadius: 10 },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
