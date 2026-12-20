import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, Image, TouchableOpacity, Platform } from 'react-native';
import { Text, Card, ActivityIndicator, Switch } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../src/store/auth';
import { getRentalItem, toggleItemAvailability, deleteRentalItem, escalateRentalItem } from '../../../src/services/rentals';
import { translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';
import { getRatingsForItem } from '../../../src/services/rental-ratings';
import apiClient from '../../../src/api/client';

function resolvePhotoUri(uri) {
    if (!uri)
        return null;
    if (uri.startsWith('http') || uri.startsWith('data:'))
        return uri;
    const base = (apiClient.defaults.baseURL || 'http://localhost:3000').replace(/\/$/, '');
    return `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
}

export default function RentalItemDetailScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const user = useAuthStore((s) => s.user);
    const queryClient = useQueryClient();

    const { data: item, isLoading } = useQuery({
        queryKey: ['rental-item', id],
        queryFn: () => getRentalItem(id),
        enabled: !!id,
    });

    const { data: reviews = [] } = useQuery({
        queryKey: ['item-reviews', id],
        queryFn: () => getRatingsForItem(id),
        enabled: !!id,
    });

    const toggleMutation = useMutation({
        mutationFn: (newAvail) => toggleItemAvailability(id, newAvail),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['rental-item', id] });
            queryClient.invalidateQueries({ queryKey: ['rentals-items'] });
            queryClient.invalidateQueries({ queryKey: ['my-rentals'] });
        },
    });

    const deleteMutation = useMutation({
        mutationFn: () => deleteRentalItem(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['rentals-items'] });
            queryClient.invalidateQueries({ queryKey: ['my-rentals'] });
            Alert.alert(t('Deleted'), t('Listing has been removed.'));
            router.replace('/(app)/rentals');
        },
    });

    if (isLoading || !item) {
        return (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#16A34A"/>
          </View>
        );
    }

    const ownerId = typeof item.ownerId === 'object' ? item.ownerId?._id : item.ownerId;
    const isOwner = user?.userId === ownerId;
    const flatNumber = typeof item.flatId === 'object' && item.flatId ? item.flatId.number : item.pickupLocation;
    const photoUri = resolvePhotoUri(item.photos?.[0]);

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <Card style={styles.heroCard} mode="elevated">
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.heroImage} resizeMode="contain"/>
              ) : (
                <View style={[styles.heroImage, styles.placeholderImage]}>
                  <MaterialCommunityIcons name="image-off-outline" size={36} color="#94A3B8"/>
                  <Text style={{ color: '#64748B', marginTop: 6 }}>{t('No photo uploaded')}</Text>
                </View>
              )}

              <Card.Content style={{ gap: 12, paddingTop: 14 }}>
                <View style={styles.titleRow}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <TranslatedText variant="headlineSmall" style={styles.title}>{item.name}</TranslatedText>
                    <View style={styles.metaRowInline}>
                      <MaterialCommunityIcons name="home-outline" size={14} color="#64748B"/>
                      <Text style={styles.categorySub}>
                        {translateIfKnown(`rentalCategory.${String(item.category || 'GENERAL').toUpperCase()}`, (item.category || 'GENERAL').toUpperCase())} • {t('Flat')} {flatNumber || '—'}
                      </Text>
                      {item.ratingCount && item.ratingCount > 0 ? (
                        <View style={styles.ratingBadge}>
                          <MaterialCommunityIcons name="star" size={13} color="#D97706"/>
                          <Text style={styles.ratingText}>{item.averageRating} ({item.ratingCount})</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  <View style={[styles.statusBadge, item.isAvailable ? styles.availableBadge : styles.unavailableBadge]}>
                    <Text style={[styles.statusText, { color: item.isAvailable ? '#15803D' : '#B91C1C' }]}>
                      {item.isAvailable ? t('Available') : t('Paused')}
                    </Text>
                  </View>
                </View>

                {item.aiPriceVerification && (
                  <View style={styles.aiBox}>
                    <MaterialCommunityIcons name="check-decagram" size={16} color="#15803D"/>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.aiTitle}>
                        {t('Price Verified by AI')}: <TranslatedText style={styles.aiTitle}>{item.aiPriceVerification.verdict}</TranslatedText>
                      </Text>
                      {item.aiPriceVerification.reason ? (
                        <TranslatedText style={styles.aiReason}>{item.aiPriceVerification.reason}</TranslatedText>
                      ) : null}
                    </View>
                  </View>
                )}

                <View style={styles.ratesContainer}>
                  {item.chargeHourlyPaise ? (
                    <View style={styles.rateBox}>
                      <Text style={styles.rateValue}>₹{(item.chargeHourlyPaise / 100).toFixed(0)}</Text>
                      <Text style={styles.rateUnit}>{t('per hour')}</Text>
                    </View>
                  ) : null}
                  {item.chargeDailyPaise ? (
                    <View style={styles.rateBox}>
                      <Text style={styles.rateValue}>₹{(item.chargeDailyPaise / 100).toFixed(0)}</Text>
                      <Text style={styles.rateUnit}>{t('per day')}</Text>
                    </View>
                  ) : null}
                  <View style={[styles.rateBox, styles.depositBox]}>
                    <Text style={[styles.rateValue, { color: '#15803D' }]}>
                      ₹{(Number(item.safeDepositPaise || 0) / 100).toFixed(0)}
                    </Text>
                    <Text style={[styles.rateUnit, { color: '#15803D' }]}>{t('refundable deposit')}</Text>
                  </View>
                </View>
              </Card.Content>
            </Card>

            <Card style={styles.card} mode="elevated">
              <Card.Content style={{ gap: 12 }}>
                <Text style={styles.sectionHeading}>{t('Item Condition & Details')}</Text>

                <View style={styles.specsGrid}>
                  <View style={styles.specTile}>
                    <Text style={styles.specLabel}>{t('Condition')}</Text>
                    <Text style={styles.specValue}>{translateIfKnown(`rentalCondition.${String(item.condition || 'GOOD').toUpperCase()}`, (item.condition || 'GOOD').replace('_', ' '))}</Text>
                  </View>
                  <View style={styles.specTile}>
                    <Text style={styles.specLabel}>{t('Approx Age')}</Text>
                    <Text style={styles.specValue}>{t('{{years}} year(s)', { years: item.ageYears || 0 })}</Text>
                  </View>
                  <View style={styles.specTile}>
                    <Text style={styles.specLabel}>{t('Pickup At')}</Text>
                    {item.pickupLocation ? (
                      <TranslatedText style={styles.specValue}>{item.pickupLocation}</TranslatedText>
                    ) : (
                      <Text style={styles.specValue}>{`${t('Flat')} ${flatNumber}`}</Text>
                    )}
                  </View>
                </View>

                <View style={styles.descBox}>
                  <Text style={styles.descLabel}>{t('Description')}</Text>
                  <TranslatedText style={styles.descText}>{item.description}</TranslatedText>
                </View>

                {item.usageRules && item.usageRules.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <Text style={styles.descLabel}>{t('Usage Rules')}</Text>
                    {item.usageRules.map((rule, idx) => (
                      <View key={idx} style={styles.ruleRow}>
                        <MaterialCommunityIcons name="check-circle-outline" size={15} color="#16A34A"/>
                        <TranslatedText style={styles.ruleItem}>{rule}</TranslatedText>
                      </View>
                    ))}
                  </View>
                )}
              </Card.Content>
            </Card>

            {reviews.length > 0 && (
              <Card style={styles.card} mode="elevated">
                <Card.Content style={{ gap: 10 }}>
                  <View style={styles.titleRow}>
                    <Text style={styles.sectionHeading}>{t('Neighbour Reviews ({{count}})', { count: reviews.length })}</Text>
                    {item.averageRating ? (
                      <View style={styles.ratingBadge}>
                        <MaterialCommunityIcons name="star" size={13} color="#D97706"/>
                        <Text style={styles.ratingText}>{item.averageRating} / 5</Text>
                      </View>
                    ) : null}
                  </View>
                  {reviews.map((r, idx) => (
                    <View key={idx} style={styles.reviewItem}>
                      <View style={styles.reviewTop}>
                        {typeof r.raterId === 'object' && r.raterId?.username ? (
                          <TranslatedText style={styles.reviewAuthor}>{r.raterId.username}</TranslatedText>
                        ) : (
                          <Text style={styles.reviewAuthor}>{t('Neighbour')}</Text>
                        )}
                        <Text style={styles.reviewStars}>
                          {'★'.repeat(r.stars)}{'☆'.repeat(5 - r.stars)}
                        </Text>
                      </View>
                      {r.comment ? (
                        <Text style={styles.reviewComment}>"<TranslatedText style={styles.reviewComment}>{r.comment}</TranslatedText>"</Text>
                      ) : null}
                    </View>
                  ))}
                </Card.Content>
              </Card>
            )}

            {isOwner ? (
              <Card style={[styles.card, styles.ownerCard]} mode="elevated">
                <Card.Content style={{ gap: 12 }}>
                  <Text style={styles.sectionHeading}>{t('Owner Settings')}</Text>
                  <View style={styles.toggleRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '700', color: '#0F172A' }}>{t('Available for Sharing')}</Text>
                      <Text style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                        {t('Toggle off to pause bookings without deleting the listing.')}
                      </Text>
                    </View>
                    <Switch value={item.isAvailable} color="#16A34A" onValueChange={(val) => toggleMutation.mutate(val)}/>
                  </View>

                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => {
                        if (Platform.OS === 'web') {
                            deleteMutation.mutate();
                        } else {
                            Alert.alert(t('Delete Item'), t('Are you sure you want to remove this item listing?'), [
                                { text: t('Cancel'), style: 'cancel' },
                                { text: t('Delete'), style: 'destructive', onPress: () => deleteMutation.mutate() },
                            ]);
                        }
                    }}
                  >
                    <MaterialCommunityIcons name="delete-outline" size={16} color="#DC2626"/>
                    <Text style={styles.deleteBtnText}>{t('Delete Listing')}</Text>
                  </TouchableOpacity>
                </Card.Content>
              </Card>
            ) : (
              <Card style={styles.ctaCard} mode="elevated">
                <Card.Content style={{ gap: 12 }}>
                  <View>
                    <Text style={styles.ctaTitle}>{t('Ready to Borrow?')}</Text>
                    <Text style={styles.ctaSub}>
                      {t('Choose your rental dates, lock refundable deposit in escrow, and coordinate handover.')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={!item.isAvailable}
                    style={[styles.rentBtn, !item.isAvailable && { opacity: 0.5 }]}
                    onPress={() => router.push(`/(app)/rentals/book?id=${item._id}`)}
                  >
                    <MaterialCommunityIcons name="calendar-clock" size={18} color="#FFFFFF"/>
                    <Text style={styles.rentBtnText}>
                      {item.isAvailable ? t('Request to Rent') : t('Item Currently Unavailable')}
                    </Text>
                  </TouchableOpacity>
                </Card.Content>
              </Card>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    heroCard: {
        borderRadius: 18,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        overflow: 'hidden',
    },
    heroImage: { width: '100%', height: 220, backgroundColor: '#F8FAFC' },
    placeholderImage: { justifyContent: 'center', alignItems: 'center' },
    titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    title: { fontWeight: '900', color: '#0F172A' },
    metaRowInline: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    categorySub: { fontSize: 12, color: '#64748B', fontWeight: '700' },
    ratingBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 8,
    },
    ratingText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    availableBadge: { backgroundColor: '#DCFCE7' },
    unavailableBadge: { backgroundColor: '#FEE2E2' },
    statusText: { fontSize: 11, fontWeight: '800' },
    aiBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        borderRadius: 10,
        padding: 10,
    },
    aiTitle: { fontSize: 12, fontWeight: '800', color: '#15803D' },
    aiReason: { fontSize: 12, color: '#166534', marginTop: 2 },
    ratesContainer: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    rateBox: {
        flex: 1,
        minWidth: 120,
        backgroundColor: '#F0F9FF',
        borderWidth: 1,
        borderColor: '#BAE6FD',
        padding: 12,
        borderRadius: 12,
        alignItems: 'center',
    },
    depositBox: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    rateValue: { fontSize: 20, fontWeight: '900', color: '#0369A1' },
    rateUnit: { fontSize: 11, fontWeight: '700', color: '#0369A1', marginTop: 2 },
    card: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    sectionHeading: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    specsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    specTile: {
        flex: 1,
        minWidth: 150,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        padding: 10,
        gap: 2,
    },
    specLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
    specValue: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    descBox: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 12, gap: 4 },
    descLabel: { fontSize: 12, fontWeight: '800', color: '#475569' },
    descText: { fontSize: 13, color: '#334155', lineHeight: 20 },
    ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    ruleItem: { fontSize: 13, color: '#334155' },
    reviewItem: { backgroundColor: '#F8FAFC', padding: 10, borderRadius: 10, gap: 4 },
    reviewTop: { flexDirection: 'row', justifyContent: 'space-between' },
    reviewAuthor: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
    reviewStars: { color: '#D97706', fontWeight: '800' },
    reviewComment: { fontSize: 12, color: '#475569' },
    ownerCard: { borderLeftWidth: 4, borderLeftColor: '#16A34A' },
    toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    escalateBtn: {
        height: 40,
        borderRadius: 10,
        backgroundColor: '#EEF2FF',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    escalateBtnText: { fontSize: 13, fontWeight: '700', color: '#1E3A8A' },
    deleteBtn: {
        height: 40,
        borderRadius: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    deleteBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },
    ctaCard: {
        borderRadius: 16,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
    },
    ctaTitle: { fontSize: 16, fontWeight: '800', color: '#14532D' },
    ctaSub: { fontSize: 12, color: '#15803D', marginTop: 2 },
    rentBtn: {
        height: 46,
        borderRadius: 12,
        backgroundColor: '#16A34A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    rentBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
});
