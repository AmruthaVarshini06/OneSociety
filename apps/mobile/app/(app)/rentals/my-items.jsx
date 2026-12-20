import React, { useState, useMemo } from 'react';
import { View, FlatList, StyleSheet, Alert, RefreshControl, Image, TouchableOpacity, Platform } from 'react-native';
import { Text, Button, ActivityIndicator, Switch } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';
import { translateIfKnown } from '../../../src/i18n';
import { getMyRentalItems, toggleItemAvailability, deleteRentalItem } from '../../../src/services/rentals';
import apiClient from '../../../src/api/client';

function resolvePhotoUri(uri) {
    if (!uri)
        return null;
    if (uri.startsWith('http') || uri.startsWith('data:'))
        return uri;
    const base = (apiClient.defaults.baseURL || 'http://localhost:3000').replace(/\/$/, '');
    return `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
}

function getCategoryIcon(category, name) {
    const n = String(name || '').toLowerCase();
    if (n.includes('camera') || n.includes('dslr')) return 'camera';
    if (n.includes('ladder')) return 'ladder';
    if (n.includes('speaker')) return 'speaker';
    if (n.includes('drill')) return 'tools';
    if (n.includes('washer')) return 'spray';
    switch ((category || '').toUpperCase()) {
        case 'TOOLS':
            return 'tools';
        case 'ELECTRONICS':
            return 'projector';
        case 'HOME':
            return 'home-variant-outline';
        case 'SPORTS':
            return 'badminton';
        default:
            return 'package-variant';
    }
}

export default function MyRentalItemsScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();

    const { data: items = [], isLoading, refetch, isRefetching } = useQuery({
        queryKey: ['my-rentals'],
        queryFn: getMyRentalItems,
    });

    const toggleMutation = useMutation({
        mutationFn: ({ id, isAvailable }) => toggleItemAvailability(id, isAvailable),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['my-rentals'] });
            queryClient.invalidateQueries({ queryKey: ['rentals-items'] });
        },
        onError: (err) => {
            const msg = err?.response?.data?.error || err?.message || t('Failed to update availability');
            if (Platform.OS === 'web') window.alert(msg);
            else Alert.alert(t('Error'), msg);
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id) => deleteRentalItem(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['my-rentals'] });
            queryClient.invalidateQueries({ queryKey: ['rentals-items'] });
            if (Platform.OS === 'web') window.alert(t('Item removed from listings.'));
            else Alert.alert(t('Deleted'), t('Item removed from listings.'));
        },
        onError: (err) => {
            const msg = err?.response?.data?.error || err?.message || t('Failed to delete item');
            if (Platform.OS === 'web') window.alert(msg);
            else Alert.alert(t('Error'), msg);
        },
    });

    const stats = useMemo(() => {
        const total = items.length;
        const available = items.filter((i) => i.isAvailable && i.status === 'PUBLISHED').length;
        const paused = items.filter((i) => !i.isAvailable).length;
        return { total, available, paused };
    }, [items]);

    const getStatusStyle = (status) => {
        switch (status) {
            case 'PUBLISHED':
                return { bg: '#DCFCE7', text: '#166534', label: 'Published' };
            case 'DRAFT':
                return { bg: '#FEF3C7', text: '#B45309', label: 'Draft' };
            case 'REJECTED':
                return { bg: '#FEE2E2', text: '#B91C1C', label: 'Rejected' };
            default:
                return { bg: '#F1F5F9', text: '#475569', label: status || 'Published' };
        }
    };

    const renderHeader = () => (
      <View style={styles.headerWrap}>
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text variant="headlineSmall" style={styles.heroTitle}>{t('My Rental Catalog')}</Text>
              <Text style={styles.heroSub}>
                {t('Manage your listed items, photos, specs, and rental availability')}
              </Text>
            </View>
            <TouchableOpacity style={styles.addBtn} onPress={() => router.push('/(app)/rentals/create')}>
              <MaterialCommunityIcons name="plus" size={18} color="#15803D"/>
              <Text style={styles.addBtnText}>{t('Add Item')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statPill}>
              <Text style={styles.statValue}>{stats.total}</Text>
              <Text style={styles.statLabel}>{t('Total Items')}</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statValue}>{stats.available}</Text>
              <Text style={styles.statLabel}>{t('Available')}</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statValue}>{stats.paused}</Text>
              <Text style={styles.statLabel}>{t('Paused')}</Text>
            </View>
          </View>
        </View>
      </View>
    );

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <FlatList
          data={items}
          keyExtractor={(item) => item._id}
          ListHeaderComponent={renderHeader}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch}/>}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
              const statusStyle = getStatusStyle(item.status);
              const photoUri = resolvePhotoUri(item.photos?.[0]);
              const conditionLabel = translateIfKnown(`rentalCondition.${String(item.condition || 'GOOD').toUpperCase()}`, (item.condition || 'GOOD').replace(/_/g, ' '));
              const pickupText = item.pickupLocation || (item.flatId?.number ? t('Flat {{flat}}', { flat: item.flatId.number }) : t('Owner Flat'));

              return (
                <View style={styles.cardWrap}>
                  <View style={styles.card}>
                    <View style={styles.topSection}>
                      <View style={styles.imageBox}>
                        {photoUri ? (
                          <Image source={{ uri: photoUri }} style={styles.itemImage} resizeMode="contain"/>
                        ) : (
                          <View style={{ alignItems: 'center', gap: 4 }}>
                            <MaterialCommunityIcons name={getCategoryIcon(item.category, item.name)} size={34} color="#16A34A"/>
                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#64748B' }}>{t('No photo')}</Text>
                          </View>
                        )}
                      </View>

                      <View style={styles.infoCol}>
                        <View style={styles.titleRow}>
                          <TranslatedText variant="titleMedium" style={styles.itemTitle} numberOfLines={2}>
                            {item.name}
                          </TranslatedText>
                          <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                            <Text style={[styles.statusBadgeText, { color: statusStyle.text }]}>
                              {t(statusStyle.label)}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.metaRow}>
                          <View style={styles.catBadge}>
                            <Text style={styles.catBadgeText}>{translateIfKnown(`rentalCategory.${String(item.category || 'GENERAL').toUpperCase()}`, item.category)}</Text>
                          </View>
                          {item.ratingAvg > 0 && (
                            <View style={styles.ratingBadge}>
                              <MaterialCommunityIcons name="star" size={13} color="#D97706"/>
                              <Text style={styles.ratingText}>
                                {item.ratingAvg.toFixed(1)} ({item.reviewCount || 0})
                              </Text>
                            </View>
                          )}
                        </View>

                        {!!item.description && (
                          <TranslatedText style={styles.descText} numberOfLines={2}>
                            {item.description}
                          </TranslatedText>
                        )}
                      </View>
                    </View>

                    <View style={styles.specsRow}>
                      <View style={styles.specChip}>
                        <MaterialCommunityIcons name="shield-check-outline" size={14} color="#15803D"/>
                        <Text style={styles.specText}>{conditionLabel}</Text>
                      </View>
                      <View style={styles.specChip}>
                        <MaterialCommunityIcons name="clock-outline" size={14} color="#475569"/>
                        <Text style={styles.specText}>
                          {item.ageYears ?? 0} {t('yr(s) old')}
                        </Text>
                      </View>
                      <View style={styles.specChip}>
                        <MaterialCommunityIcons name="map-marker-outline" size={14} color="#475569"/>
                        {item.pickupLocation ? (
                          <TranslatedText style={styles.specText}>{item.pickupLocation}</TranslatedText>
                        ) : (
                          <Text style={styles.specText}>{pickupText}</Text>
                        )}
                      </View>
                    </View>

                    {item.aiPriceVerification && (
                      <View style={styles.aiNote}>
                        <MaterialCommunityIcons name="check-decagram" size={16} color="#15803D"/>
                        <Text style={styles.aiNoteText}>
                          <Text style={{ fontWeight: '700' }}>{t('AI Price Check:')} </Text>
                          <TranslatedText>{item.aiPriceVerification.reason}</TranslatedText>
                        </Text>
                      </View>
                    )}

                    <View style={styles.ratesGrid}>
                      <View style={styles.rateTile}>
                        <Text style={styles.rateValue}>
                          {item.chargeHourlyPaise ? `₹${(item.chargeHourlyPaise / 100).toFixed(0)}` : '—'}
                        </Text>
                        <Text style={styles.rateLabel}>{t('per hour')}</Text>
                      </View>
                      <View style={styles.rateTile}>
                        <Text style={styles.rateValue}>
                          {item.chargeDailyPaise ? `₹${(item.chargeDailyPaise / 100).toFixed(0)}` : '—'}
                        </Text>
                        <Text style={styles.rateLabel}>{t('per day')}</Text>
                      </View>
                      <View style={[styles.rateTile, styles.depositTile]}>
                        <Text style={[styles.rateValue, { color: '#15803D' }]}>
                          ₹{((item.safeDepositPaise || 0) / 100).toFixed(0)}
                        </Text>
                        <Text style={[styles.rateLabel, { color: '#166534' }]}>{t('deposit')}</Text>
                      </View>
                    </View>

                    <View style={styles.toggleRow}>
                      <View style={styles.toggleLabelWrap}>
                        <MaterialCommunityIcons
                          name={item.isAvailable ? 'check-circle' : 'pause-circle-outline'}
                          size={18}
                          color={item.isAvailable ? '#16A34A' : '#64748B'}
                        />
                        <Text style={styles.toggleLabel}>
                          {item.isAvailable ? t('Available for Rent') : t('Paused / Unavailable')}
                        </Text>
                      </View>
                      <Switch
                        value={item.isAvailable}
                        color="#16A34A"
                        onValueChange={(val) => toggleMutation.mutate({ id: item._id, isAvailable: val })}
                      />
                    </View>

                    <View style={styles.actionsRow}>
                      <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={() => {
                            const msg = t('Remove "{{name}}" from your listings?', { name: item.name });
                            if (Platform.OS === 'web') {
                                if (window.confirm(msg)) deleteMutation.mutate(item._id);
                            } else {
                                Alert.alert(t('Delete'), msg, [
                                    { text: t('Cancel'), style: 'cancel' },
                                    {
                                        text: t('Delete'),
                                        style: 'destructive',
                                        onPress: () => deleteMutation.mutate(item._id),
                                    },
                                ]);
                            }
                        }}
                      >
                        <MaterialCommunityIcons name="delete-outline" size={16} color="#DC2626"/>
                        <Text style={styles.deleteBtnText}>{t('Delete')}</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.detailsBtn}
                        onPress={() => router.push(`/(app)/rentals/${item._id}`)}
                      >
                        <Text style={styles.detailsBtnText}>{t('View Full Details')}</Text>
                        <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF"/>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
          }}
          ListEmptyComponent={
            isLoading ? (
              <ActivityIndicator style={{ marginVertical: 40 }} color="#16A34A"/>
            ) : (
              <View style={styles.emptyWrap}>
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <MaterialCommunityIcons name="package-variant" size={38} color="#16A34A"/>
                  </View>
                  <Text variant="titleMedium" style={styles.emptyTitle}>
                    {t("You haven't listed any items yet")}
                  </Text>
                  <Text style={styles.emptySub}>
                    {t('Share tools, electronics, or sports gear with neighbours and earn safely with deposit escrow.')}
                  </Text>
                  <TouchableOpacity
                    style={styles.emptyBtn}
                    onPress={() => router.push('/(app)/rentals/create')}
                  >
                    <MaterialCommunityIcons name="plus" size={18} color="#FFFFFF"/>
                    <Text style={styles.emptyBtnText}>{t('List Your First Item')}</Text>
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
    listContent: { padding: 16, paddingBottom: 36 },
    headerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', marginBottom: 14 },
    heroCard: {
        backgroundColor: '#15803D',
        borderRadius: 18,
        padding: 18,
        shadowColor: '#14532D',
        shadowOpacity: 0.14,
        shadowRadius: 10,
        elevation: 3,
    },
    heroTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    heroSub: { color: '#DCFCE7', fontSize: 13, marginTop: 4 },
    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
    },
    addBtnText: { color: '#15803D', fontWeight: '700', fontSize: 13 },
    statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
    statPill: {
        flex: 1,
        minWidth: 90,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    statValue: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
    statLabel: { color: '#DCFCE7', fontSize: 11, fontWeight: '600', marginTop: 2 },
    cardWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', marginBottom: 14 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#0F172A',
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    topSection: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' },
    imageBox: {
        width: 96,
        height: 96,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 4,
        overflow: 'hidden',
    },
    itemImage: { width: '100%', height: '100%' },
    infoCol: { flex: 1, minWidth: 190 },
    titleRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
    itemTitle: { flex: 1, minWidth: 140, fontWeight: '800', color: '#0F172A' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '700' },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 },
    catBadge: {
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    catBadgeText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    ratingBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FFFBEB',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    ratingText: { fontSize: 11, fontWeight: '700', color: '#B45309' },
    descText: { color: '#475569', fontSize: 13, lineHeight: 18, marginTop: 8 },
    specsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    specChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    specText: { fontSize: 12, fontWeight: '600', color: '#334155', flexShrink: 1 },
    aiNote: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        padding: 10,
        borderRadius: 10,
        marginTop: 12,
    },
    aiNoteText: { flex: 1, fontSize: 12, color: '#166534', lineHeight: 17 },
    ratesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
    rateTile: {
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
    rateValue: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    rateLabel: { fontSize: 11, color: '#64748B', marginTop: 2, textAlign: 'center' },
    toggleRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    toggleLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
    toggleLabel: { fontSize: 13, fontWeight: '600', color: '#1E293B', flexShrink: 1 },
    escalateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#FDE68A',
        paddingVertical: 9,
        borderRadius: 10,
        marginTop: 10,
    },
    escalateBtnText: { fontSize: 13, fontWeight: '700', color: '#B45309' },
    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
    deleteBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
    },
    deleteBtnText: { color: '#DC2626', fontWeight: '700', fontSize: 13 },
    detailsBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#16A34A',
        paddingVertical: 10,
        borderRadius: 10,
    },
    detailsBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
    emptyWrap: { width: '100%', maxWidth: 860, alignSelf: 'center' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    emptyIconCircle: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: '#F0FDF4',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    emptyTitle: { fontWeight: '800', color: '#0F172A', textAlign: 'center' },
    emptySub: { color: '#64748B', fontSize: 13, textAlign: 'center', marginTop: 6, maxWidth: 420 },
    emptyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#16A34A',
        paddingHorizontal: 18,
        paddingVertical: 11,
        borderRadius: 10,
        marginTop: 16,
    },
    emptyBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
