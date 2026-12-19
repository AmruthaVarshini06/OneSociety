import React, { useState } from 'react';
import { View, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { Text, Card, Chip, Button, ActivityIndicator, SegmentedButtons, } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { listBookings } from '../../../../src/services/rental-bookings';
const STATUS_COLORS = {
    REQUESTED: { bg: '#E3F2FD', text: '#1565C0' },
    ACCEPTED: { bg: '#E8EAF6', text: '#283593' },
    DECLINED: { bg: '#FFEBEE', text: '#C62828' },
    CANCELLED: { bg: '#F5F5F5', text: '#757575' },
    PAID_IN_ESCROW: { bg: '#FFF8E1', text: '#E65100' },
    PICKUP_PENDING: { bg: '#FFF9C4', text: '#F57F17' },
    IN_USE: { bg: '#E8F5E9', text: '#1B5E20' },
    RETURN_PENDING: { bg: '#FFF3E0', text: '#E65100' },
    RETURNED: { bg: '#F3E5F5', text: '#6A1B9A' },
    SETTLED: { bg: '#E8F5E9', text: '#2E7D32' },
    IN_DISPUTE: { bg: '#FFEBEE', text: '#B71C1C' },
    OVERDUE: { bg: '#FF8A65', text: '#BF360C' },
    EXPIRED: { bg: '#F5F5F5', text: '#9E9E9E' },
};
function formatDate(d) {
    return new Date(d).toLocaleDateString('en-IN', {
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
<<<<<<< Updated upstream
    const statusStyle = STATUS_COLORS[booking.status] ?? { bg: '#F5F5F5', text: '#616161' };
    return (<Card style={styles.card} mode="elevated" onPress={() => router.push(`/(app)/rentals/bookings/${booking._id}`)}>
      <Card.Content>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text variant="titleMedium" style={styles.itemTitle}>
              {item?.name ?? t('Rental Item')}
            </Text>
            <Text variant="bodySmall" style={styles.subText}>
              {item?.category?.toUpperCase()} · {booking.bookedUnits}{' '}
              {booking.billingUnit === 'HOUR'
            ? (booking.bookedUnits > 1 ? t('hrs') : t('hr'))
            : (booking.bookedUnits > 1 ? t('days') : t('day'))}
            </Text>
=======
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
                <Text variant="titleMedium" style={styles.itemTitle} numberOfLines={2}>
                  {item?.name ?? t('Rental Item')}
                </Text>
                <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                  <Text style={[styles.statusBadgeText, { color: statusStyle.text }]}>
                    {booking.status.replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>

              <Text style={styles.subText}>
                {(item?.category || 'GENERAL').toUpperCase()} • {booking.bookedUnits}{' '}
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
                    <Text style={styles.metaText}>{booking.totalDurationLabel}</Text>
                  </View>
                ) : null}
                {(renter || owner) && (
                  <View style={styles.metaItem}>
                    <MaterialCommunityIcons name="account-outline" size={13} color="#64748B"/>
                    <Text style={styles.metaText}>
                      {renter ? `${t('Renter')}: ${renter.username}` : `${t('Owner')}: ${owner.username}`}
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
                          • {booking.remainingLabel} {t('left')}
                        </Text>
                      ) : booking.hasNotStarted && booking.startsInLabel ? (
                        <Text style={{ fontSize: 10.5, color: '#475569', fontWeight: '600' }}>
                          • {t('Starts in')} {booking.startsInLabel}
                        </Text>
                      ) : null}
                    </View>
                  );
              })()}
            </View>
>>>>>>> Stashed changes
          </View>
          <Chip compact style={{ backgroundColor: statusStyle.bg }} textStyle={{ color: statusStyle.text, fontWeight: '700', fontSize: 10 }}>
            {booking.status.replace('_', ' ')}
          </Chip>
        </View>

        <View style={styles.detailRow}>
          <Text variant="bodySmall" style={styles.detailText}>
            📅 {t('Starts')} {formatDate(booking.startAt)}
          </Text>
          <Text variant="bodySmall" style={styles.detailText}>
            {renter ? t('Renter: {{name}}', { name: renter.username }) : owner ? t('Owner: {{name}}', { name: owner.username }) : ''}
          </Text>
        </View>

        <View style={styles.amountRow}>
          <Chip compact icon="cash" style={{ backgroundColor: '#E3F2FD' }}>
            {t('Charge')} ₹{(booking.chargeCalculation.chargePaise / 100).toFixed(0)}
          </Chip>
          <Chip compact icon="shield-check" style={{ backgroundColor: '#E8F5E9' }}>
            {t('Deposit')} ₹{(booking.chargeCalculation.depositPaise / 100).toFixed(0)}
          </Chip>
          <Chip compact style={{ backgroundColor: '#EDE7F6' }}>
            {t('Total')} ₹{(booking.chargeCalculation.totalPaise / 100).toFixed(0)}
          </Chip>
        </View>
      </Card.Content>
    </Card>);
}
export default function BookingsDashboardScreen() {
    const { t } = useTranslation();
    const [roleFilter, setRoleFilter] = useState('all');
    const { data, isLoading, refetch, isRefetching } = useQuery({
        queryKey: ['bookings', roleFilter],
        queryFn: () => listBookings({ role: roleFilter }),
    });
    return (<SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.header}>
        <Text variant="titleMedium" style={styles.headerTitle}>{t('My Bookings')}</Text>
        <SegmentedButtons value={roleFilter} onValueChange={(v) => setRoleFilter(v)} buttons={[
            { value: 'all', label: t('All') },
            { value: 'renter', label: t("I'm Renting") },
            { value: 'owner', label: t("I'm Lending") },
        ]} style={{ marginTop: 10 }}/>
      </View>

      <FlatList data={data?.bookings ?? []} keyExtractor={(b) => b._id} refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch}/>} contentContainerStyle={styles.list} renderItem={({ item }) => <BookingCard booking={item}/>} ListEmptyComponent={isLoading ? (<ActivityIndicator style={{ marginVertical: 32 }}/>) : (<View style={styles.empty}>
              <Text variant="titleMedium" style={{ color: '#757575' }}>
                {t('No bookings found')}
              </Text>
              <Text variant="bodySmall" style={{ color: '#BDBDBD', marginTop: 4 }}>
                {t('Browse items in the Share & Rent catalog to book your first rental.')}
              </Text>
              <Button mode="contained" icon="magnify" onPress={() => router.push('/(app)/rentals')} style={{ marginTop: 12 }}>
                {t('Browse Items')}
              </Button>
            </View>)}/>
    </SafeAreaView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8F9FA' },
    header: {
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#EEEEEE',
    },
    headerTitle: { fontWeight: '700', color: '#1565C0' },
    list: { padding: 16, gap: 10, paddingBottom: 24 },
    card: { borderRadius: 12, backgroundColor: '#FFFFFF' },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    itemTitle: { fontWeight: '700', color: '#212121' },
    subText: { color: '#757575', marginTop: 2 },
    detailRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
    detailText: { color: '#616161' },
    amountRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
    empty: { alignItems: 'center', padding: 32 },
});
