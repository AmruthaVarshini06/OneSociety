import React, { useState } from 'react';
import { View, FlatList, StyleSheet, RefreshControl, TouchableOpacity, Image } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../../src/components/TranslatedText';
import { formatLocaleDateTime, translateIfKnown } from '../../../../src/i18n';
import { listBookings } from '../../../../src/services/rental-bookings';
import apiClient from '../../../../src/api/client';

function resolvePhotoUri(uri) {
    if (!uri)
        return null;
    if (uri.startsWith('http') || uri.startsWith('data:'))
        return uri;
    const base = (apiClient.defaults.baseURL || 'http://localhost:3000').replace(/\/$/, '');
    return `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
}

const STATUS_COLORS = {
    REQUESTED: { bg: '#DBEAFE', text: '#1D4ED8' },
    ACCEPTED: { bg: '#E0E7FF', text: '#4338CA' },
    DECLINED: { bg: '#FEE2E2', text: '#DC2626' },
    CANCELLED: { bg: '#F1F5F9', text: '#64748B' },
    PAID_IN_ESCROW: { bg: '#FEF3C7', text: '#B45309' },
    PICKUP_PENDING: { bg: '#FEF3C7', text: '#B45309' },
    IN_USE: { bg: '#DCFCE7', text: '#15803D' },
    RETURN_PENDING: { bg: '#FFEDD5', text: '#C2410C' },
    RETURNED: { bg: '#EDE9FE', text: '#7C3AED' },
    SETTLED: { bg: '#DCFCE7', text: '#166534' },
    OVERDUE: { bg: '#FEE2E2', text: '#B91C1C' },
    EXPIRED: { bg: '#F1F5F9', text: '#64748B' },
};

function formatDate(d) {
    return formatLocaleDateTime(d, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function BookingCard({ booking }) {
    const { t } = useTranslation();
    const item = typeof booking.itemId === 'object' && booking.itemId ? booking.itemId : null;
    const renter = typeof booking.renterId === 'object' && booking.renterId ? booking.renterId : null;
    const owner = typeof booking.ownerId === 'object' && booking.ownerId ? booking.ownerId : null;
    const statusStyle = STATUS_COLORS[booking.status] ?? { bg: '#F1F5F9', text: '#475569' };
    const photoUri = resolvePhotoUri(item?.photos?.[0]);

    return (
      <View style={styles.cardWrap}>
        <TouchableOpacity
          activeOpacity={0.9}
          style={styles.card}
          onPress={() => router.push(`/(app)/rentals/bookings/${booking._id}`)}
        >
          <View style={styles.cardTop}>
            <View style={styles.thumbBox}>
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.thumbImg} resizeMode="contain"/>
              ) : (
                <MaterialCommunityIcons name="package-variant" size={28} color="#16A34A"/>
              )}
            </View>

            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.cardHeader}>
                {item?.name ? (
                  <TranslatedText variant="titleMedium" style={styles.itemTitle} numberOfLines={2}>
                    {item.name}
                  </TranslatedText>
                ) : (
                  <Text variant="titleMedium" style={styles.itemTitle} numberOfLines={2}>
                    {t('Rental Item')}
                  </Text>
                )}
                <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                  <Text style={[styles.statusBadgeText, { color: statusStyle.text }]}>
                    {translateIfKnown(`rentalBookingStatus.${booking.status}`, t(booking.status.replace(/_/g, ' ')))}
                  </Text>
                </View>
              </View>

              <Text style={styles.subText}>
                {translateIfKnown(`rentalCategory.${String(item?.category || 'GENERAL').toUpperCase()}`, (item?.category || 'GENERAL').toUpperCase())} • {booking.bookedUnits}{' '}
                {booking.billingUnit === 'HOUR'
                  ? (booking.bookedUnits > 1 ? t('hrs') : t('hr'))
                  : (booking.bookedUnits > 1 ? t('days') : t('day'))}
              </Text>

              <View style={styles.metaRow}>
                <View style={styles.metaItem}>
                  <MaterialCommunityIcons name="calendar-clock" size={13} color="#64748B"/>
                  <Text style={styles.metaText}>{t('Starts')} {formatDate(booking.actualStartAt || booking.startAt)}</Text>
                </View>
                <View style={styles.metaItem}>
                  <MaterialCommunityIcons name="calendar-check" size={13} color="#64748B"/>
                  <Text style={styles.metaText}>{t('Ends')} {formatDate(booking.effectiveEndAt || booking.expectedEndAt)}</Text>
                </View>
                {booking.totalDurationLabel ? (
                  <View style={styles.metaItem}>
                    <MaterialCommunityIcons name="timer-outline" size={13} color="#64748B"/>
                    <TranslatedText style={styles.metaText}>{booking.totalDurationLabel}</TranslatedText>
                  </View>
                ) : null}
                {(renter || owner) && (
                  <View style={styles.metaItem}>
                    <MaterialCommunityIcons name="account-outline" size={13} color="#64748B"/>
                    <Text style={styles.metaText}>
                      {renter ? <>{t('Renter')}: <TranslatedText>{renter.username}</TranslatedText></> : <>{t('Owner')}: <TranslatedText>{owner.username}</TranslatedText></>}
                    </Text>
                  </View>
                )}
              </View>

              {(() => {
                  const rStatus = booking.status === 'OVERDUE'
                      ? 'OVERDUE'
                      : (booking.status === 'RETURNED' || booking.status === 'SETTLED')
                          ? 'RETURNED'
                          : booking.reminderStatus;
                  if (!rStatus || rStatus === 'NONE' || rStatus === 'CANCELLED') return null;
                  const meta = rStatus === 'SENT'
                      ? { label: t('Reminder Sent'), bg: '#DBEAFE', text: '#1D4ED8', icon: 'bell-check-outline' }
                      : rStatus === 'SCHEDULED'
                          ? { label: t('Reminder Scheduled'), bg: '#FEF3C7', text: '#B45309', icon: 'bell-ring-outline' }
                          : rStatus === 'OVERDUE'
                              ? { label: t('Overdue'), bg: '#FEE2E2', text: '#B91C1C', icon: 'bell-alert-outline' }
                              : { label: t('Returned'), bg: '#DCFCE7', text: '#15803D', icon: 'check-circle-outline' };
                  return (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: meta.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
                        <MaterialCommunityIcons name={meta.icon} size={12} color={meta.text} />
                        <Text style={{ fontSize: 10, fontWeight: '800', color: meta.text }}>{meta.label}</Text>
                      </View>
                      {rStatus === 'SCHEDULED' && booking.reminderScheduledAt ? (
                        <Text style={{ fontSize: 10.5, color: '#64748B', fontWeight: '600' }}>
                          {t('Next:')} {formatDate(booking.reminderScheduledAt)}
                        </Text>
                      ) : null}
                      {booking.status === 'IN_USE' && booking.remainingLabel && booking.remainingLabel !== '—' ? (
                        <Text style={{ fontSize: 10.5, color: '#15803D', fontWeight: '700' }}>
                          • <TranslatedText style={{ fontSize: 10.5, color: '#15803D', fontWeight: '700' }}>{booking.remainingLabel}</TranslatedText> {t('left')}
                        </Text>
                      ) : booking.hasNotStarted && booking.startsInLabel ? (
                        <Text style={{ fontSize: 10.5, color: '#475569', fontWeight: '600' }}>
                          • {t('Starts in')} <TranslatedText style={{ fontSize: 10.5, color: '#475569', fontWeight: '600' }}>{booking.startsInLabel}</TranslatedText>
                        </Text>
                      ) : null}
                    </View>
                  );
              })()}
            </View>
          </View>

          <View style={styles.amountGrid}>
            <View style={styles.amountTile}>
              <Text style={styles.amountVal}>₹{((booking.chargeCalculation?.chargePaise || 0) / 100).toFixed(0)}</Text>
              <Text style={styles.amountLbl}>{t('Charge')}</Text>
            </View>
            <View style={[styles.amountTile, styles.depositTile]}>
              <Text style={[styles.amountVal, { color: '#15803D' }]}>
                ₹{((booking.chargeCalculation?.depositPaise || 0) / 100).toFixed(0)}
              </Text>
              <Text style={[styles.amountLbl, { color: '#166534' }]}>{t('Deposit')}</Text>
            </View>
            <View style={styles.amountTile}>
              <Text style={styles.amountVal}>₹{((booking.chargeCalculation?.totalPaise || 0) / 100).toFixed(0)}</Text>
              <Text style={styles.amountLbl}>{t('Total Escrow')}</Text>
            </View>
          </View>
        </TouchableOpacity>
      </View>
    );
}

export default function BookingsDashboardScreen() {
    const { t } = useTranslation();
    const [roleFilter, setRoleFilter] = useState('all');

    const { data, isLoading, refetch, isRefetching } = useQuery({
        queryKey: ['bookings', roleFilter],
        queryFn: () => listBookings({ role: roleFilter }),
    });

    const bookings = data?.bookings ?? [];

    const renderHeader = () => (
      <View style={styles.headerWrap}>
        <View style={styles.heroCard}>
          <Text variant="headlineSmall" style={styles.heroTitle}>{t('My Rental Bookings')}</Text>
          <Text style={styles.heroSub}>
            {t('Track active rentals, handover photo proofs, and escrow deposit refunds')}
          </Text>
        </View>

        <View style={styles.tabsCard}>
          <View style={styles.tabsRow}>
            {[
              { value: 'all', label: t('All') },
              { value: 'renter', label: t("I'm Renting") },
              { value: 'owner', label: t("I'm Lending") },
            ].map((tab) => {
                const active = roleFilter === tab.value;
                return (
                  <TouchableOpacity
                    key={tab.value}
                    style={[styles.tabPill, active && styles.tabPillActive]}
                    onPress={() => setRoleFilter(tab.value)}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
                  </TouchableOpacity>
                );
            })}
          </View>
        </View>
      </View>
    );

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <FlatList
          data={bookings}
          keyExtractor={(b) => b._id}
          ListHeaderComponent={renderHeader}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch}/>}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => <BookingCard booking={item}/>}
          ListEmptyComponent={
            isLoading ? (
              <ActivityIndicator style={{ marginVertical: 40 }} color="#16A34A"/>
            ) : (
              <View style={styles.emptyWrap}>
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <MaterialCommunityIcons name="calendar-blank-outline" size={34} color="#16A34A"/>
                  </View>
                  <Text variant="titleMedium" style={styles.emptyTitle}>{t('No bookings found')}</Text>
                  <Text style={styles.emptySub}>
                    {t('Browse items in the Share & Rent catalog to book your first rental.')}
                  </Text>
                  <TouchableOpacity style={styles.browseBtn} onPress={() => router.push('/(app)/rentals')}>
                    <MaterialCommunityIcons name="magnify" size={18} color="#FFFFFF"/>
                    <Text style={styles.browseBtnText}>{t('Browse Items')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )
          }
        />
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    list: { padding: 16, paddingBottom: 36 },
    headerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 12, marginBottom: 14 },
    heroCard: {
        backgroundColor: '#15803D',
        borderRadius: 18,
        padding: 18,
        gap: 4,
    },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    heroSub: { color: '#DCFCE7', fontSize: 13 },
    tabsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 6,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    tabsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    tabPill: {
        flex: 1,
        minWidth: 100,
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#F8FAFC',
    },
    tabPillActive: { backgroundColor: '#16A34A' },
    tabText: { fontSize: 13, fontWeight: '700', color: '#475569', textAlign: 'center' },
    tabTextActive: { color: '#FFFFFF' },
    cardWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', marginBottom: 12 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    cardTop: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' },
    thumbBox: {
        width: 68,
        height: 68,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 4,
        overflow: 'hidden',
    },
    thumbImg: { width: '100%', height: '100%' },
    cardHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
    itemTitle: { flex: 1, minWidth: 140, fontWeight: '800', color: '#0F172A' },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 10, fontWeight: '800' },
    subText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 },
    metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    metaText: { fontSize: 12, color: '#475569', fontWeight: '600' },
    amountGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    amountTile: {
        flex: 1,
        minWidth: 88,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 6,
        alignItems: 'center',
    },
    depositTile: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    amountVal: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    amountLbl: { fontSize: 11, color: '#64748B', marginTop: 1 },
    emptyWrap: { width: '100%', maxWidth: 860, alignSelf: 'center' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyIconCircle: {
        width: 68,
        height: 68,
        borderRadius: 34,
        backgroundColor: '#F0FDF4',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontWeight: '800', color: '#0F172A' },
    emptySub: { color: '#64748B', fontSize: 13, textAlign: 'center', maxWidth: 380 },
    browseBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#16A34A',
        paddingHorizontal: 18,
        paddingVertical: 11,
        borderRadius: 10,
        marginTop: 8,
    },
    browseBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
