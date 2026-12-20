import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity, RefreshControl, Image } from 'react-native';
import { Text, Card, Searchbar, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../src/store/auth';
import { listRentalItems } from '../../../src/services/rentals';
import apiClient from '../../../src/api/client';
import TranslatedText from '../../../src/components/TranslatedText';

function resolvePhotoUri(uri) {
    if (!uri)
        return null;
    if (uri.startsWith('http') || uri.startsWith('data:'))
        return uri;
    const base = (apiClient.defaults.baseURL || 'http://localhost:3000').replace(/\/$/, '');
    return `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
}

const CATEGORIES = [
    { key: null, label: 'All Items', icon: 'apps' },
    { key: 'TOOLS', label: 'Tools', icon: 'tools' },
    { key: 'ELECTRONICS', label: 'Electronics', icon: 'projector' },
    { key: 'HOME', label: 'Home & Travel', icon: 'home-variant-outline' },
    { key: 'SPORTS', label: 'Sports & Outdoor', icon: 'badminton' },
];

export default function RentalsHomeScreen() {
    const { t } = useTranslation();
    const user = useAuthStore((s) => s.user);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState(null);

    const { data: itemsData, isLoading: isItemsLoading, refetch: refetchItems, isRefetching } = useQuery({
        queryKey: ['rentals-items', selectedCategory, searchQuery],
        queryFn: () => listRentalItems({
            category: selectedCategory ?? undefined,
            search: searchQuery.trim() || undefined,
        }),
    });

    const items = itemsData?.items || [];

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetchItems}/>}
        >
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1 }}>
                  <Text variant="headlineSmall" style={styles.heroTitle}>{t('Share & Rent')}</Text>
                  <Text style={styles.heroSub}>
                    {t('Borrow & lend tools, electronics, and home gear with refundable deposit safety')}
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.listBtn}
                  onPress={() => router.push('/(app)/rentals/create')}
                >
                  <MaterialCommunityIcons name="plus-circle-outline" size={18} color="#15803D"/>
                  <Text style={styles.listBtnText}>{t('List Item')}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.quickNavRow}>
                <TouchableOpacity style={styles.quickNavPill} onPress={() => router.push('/(app)/rentals/my-items')}>
                  <MaterialCommunityIcons name="format-list-bulleted" size={15} color="#FFFFFF"/>
                  <Text style={styles.quickNavText}>{t('My Items')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.quickNavPill} onPress={() => router.push('/(app)/rentals/bookings')}>
                  <MaterialCommunityIcons name="calendar-check" size={15} color="#FFFFFF"/>
                  <Text style={styles.quickNavText}>{t('Bookings')}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              style={[styles.wantedBanner, { backgroundColor: '#ECFDF5', borderColor: '#6EE7B7' }]}
              onPress={() => router.push('/(app)/rentals/lending')}
            >
              <View style={[styles.wantedIconBox, { backgroundColor: '#D1FAE5' }]}>
                <MaterialCommunityIcons name="handshake-outline" size={20} color="#047857"/>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.wantedTitle, { color: '#065F46' }]}>{t('Item Sharing & Lending Board (Free)')}</Text>
                <Text style={[styles.wantedSub, { color: '#047857' }]}>{t('Borrow & lend household items • Due dates • 1-day return reminders')}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color="#047857"/>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.wantedBanner}
              onPress={() => router.push('/(app)/rentals/requests')}
            >
              <View style={styles.wantedIconBox}>
                <MaterialCommunityIcons name="hand-wave-outline" size={20} color="#15803D"/>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.wantedTitle}>{t('Neighbours Looking to Borrow')}</Text>
                <Text style={styles.wantedSub}>{t('View community requests • Lend items you own')}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color="#15803D"/>
            </TouchableOpacity>

            <Card style={styles.filterCard} mode="elevated">
              <Card.Content style={{ gap: 12 }}>
                <Searchbar
                  placeholder={t('Search tools, projectors, ladders...')}
                  onChangeText={setSearchQuery}
                  value={searchQuery}
                  style={styles.searchbar}
                  inputStyle={{ minHeight: 40, fontSize: 14 }}
                />

                <View style={styles.catRow}>
                  {CATEGORIES.map((c) => {
                      const active = selectedCategory === c.key;
                      return (
                        <TouchableOpacity
                          key={String(c.key)}
                          activeOpacity={0.8}
                          style={[styles.catPill, active && styles.catPillActive]}
                          onPress={() => setSelectedCategory(active && c.key !== null ? null : c.key)}
                        >
                          <MaterialCommunityIcons name={c.icon} size={15} color={active ? '#FFFFFF' : '#475569'}/>
                          <Text style={[styles.catPillText, active && styles.catPillTextActive]}>
                            {t(c.label)}
                          </Text>
                        </TouchableOpacity>
                      );
                  })}
                </View>
              </Card.Content>
            </Card>

            <View style={styles.listHeader}>
              <Text style={styles.sectionTitle}>
                {selectedCategory
                  ? t('{{name}} Listings', { name: CATEGORIES.find((c) => c.key === selectedCategory)?.label || selectedCategory })
                  : t('Available in Society')}
              </Text>
              <Text style={styles.resultCount}>{itemsData?.total ?? items.length} {t('items')}</Text>
            </View>

            {isItemsLoading ? (
              <ActivityIndicator style={{ marginVertical: 40 }} size="large" color="#16A34A"/>
            ) : items.length === 0 ? (
              <Card style={styles.emptyCard} mode="elevated">
                <Card.Content style={styles.emptyContainer}>
                  <View style={styles.emptyIconBox}>
                    <MaterialCommunityIcons name="package-variant-closed" size={32} color="#16A34A"/>
                  </View>
                  <Text variant="titleMedium" style={styles.emptyTitle}>{t('No listings found')}</Text>
                  <Text variant="bodySmall" style={styles.emptySubtitle}>
                    {selectedCategory
                      ? t('No neighbour has listed an item in this category yet.')
                      : t('No items currently match your search.')}
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={styles.emptyCtaBtn}
                    onPress={() => router.push('/(app)/rentals/create')}
                  >
                    <MaterialCommunityIcons name="plus" size={18} color="#FFFFFF"/>
                    <Text style={styles.emptyCtaText}>{t('List an Item')}</Text>
                  </TouchableOpacity>
                </Card.Content>
              </Card>
            ) : (
              <View style={styles.itemsGrid}>
                {items.map((item, idx) => (
                  <RentalItemCard key={item._id || item.id || String(idx)} item={item}/>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

function getPlaceholderIcon(category, name) {
    const n = String(name || '').toLowerCase();
    if (n.includes('camera') || n.includes('dslr')) return 'camera-outline';
    if (n.includes('ladder')) return 'ladder';
    if (n.includes('washer')) return 'spray';
    if (n.includes('speaker')) return 'speaker';
    if (n.includes('drill')) return 'tools';
    switch (String(category || '').toUpperCase()) {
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

function RentalItemCard({ item }) {
    const { t } = useTranslation();
    const flatNumber = typeof item.flatId === 'object' && item.flatId ? item.flatId.number : item.pickupLocation;
    const photoUri = resolvePhotoUri(item.photos?.[0]);

    return (
      <Card style={styles.card} mode="elevated" onPress={() => router.push(`/(app)/rentals/${item._id}`)}>
        <View style={styles.cardImageWrap}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.cardImage} resizeMode="contain"/>
          ) : (
            <View style={{ alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <MaterialCommunityIcons name={getPlaceholderIcon(item.category, item.name)} size={44} color="#16A34A"/>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748B' }}>{t('No photo uploaded')}</Text>
            </View>
          )}
        </View>
        <Card.Content style={{ flex: 1, gap: 10 }}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1, gap: 3 }}>
              <TranslatedText variant="titleMedium" style={styles.itemTitle}>
                {item.name}
              </TranslatedText>
              <Text style={styles.itemCategory}>
                {(item.category || 'GENERAL').toUpperCase()} • {t('Flat')} {flatNumber || '—'}
              </Text>
            </View>
            {item.aiPriceVerification?.verdict === 'FAIR' && (
              <View style={styles.aiBadge}>
                <MaterialCommunityIcons name="check-decagram" size={13} color="#15803D"/>
                <Text style={styles.aiBadgeText}>{t('AI Fair')}</Text>
              </View>
            )}
          </View>

          <TranslatedText numberOfLines={2} style={styles.itemDesc}>
            {item.description}
          </TranslatedText>

          <View style={styles.pricingRow}>
            <View style={styles.ratePills}>
              {item.chargeHourlyPaise ? (
                <View style={styles.ratePill}>
                  <Text style={styles.ratePillText}>₹{(item.chargeHourlyPaise / 100).toFixed(0)}{t('/hr')}</Text>
                </View>
              ) : null}
              {item.chargeDailyPaise ? (
                <View style={styles.ratePill}>
                  <Text style={styles.ratePillText}>₹{(item.chargeDailyPaise / 100).toFixed(0)}{t('/day')}</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.depositBox}>
              <Text style={styles.depositText}>
                {t('Deposit')} ₹{(Number(item.safeDepositPaise || 0) / 100).toFixed(0)}
              </Text>
            </View>
          </View>
        </Card.Content>
      </Card>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scrollContent: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#15803D',
        borderRadius: 18,
        padding: 18,
        gap: 12,
    },
    heroTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
    },
    heroTitle: { fontWeight: '900', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DCFCE7', marginTop: 2 },
    listBtn: {
        backgroundColor: '#FFFFFF',
        height: 40,
        paddingHorizontal: 14,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    listBtnText: { fontSize: 13, fontWeight: '800', color: '#15803D' },
    quickNavRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    quickNavPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.18)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },
    quickNavText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
    wantedBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        borderRadius: 14,
        padding: 12,
    },
    wantedIconBox: {
        width: 38,
        height: 38,
        borderRadius: 10,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    wantedTitle: { fontSize: 14, fontWeight: '800', color: '#14532D' },
    wantedSub: { fontSize: 12, color: '#15803D', marginTop: 1 },
    filterCard: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    searchbar: {
        elevation: 0,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        height: 44,
    },
    catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    catPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    catPillActive: { backgroundColor: '#15803D', borderColor: '#15803D' },
    catPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    catPillTextActive: { color: '#FFFFFF' },
    listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    resultCount: { fontSize: 12, fontWeight: '700', color: '#64748B' },
    itemsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    card: {
        flexGrow: 1,
        flexBasis: '48%',
        minWidth: 260,
        maxWidth: '100%',
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        borderLeftColor: '#16A34A',
        overflow: 'hidden',
    },
    cardImageWrap: {
        width: '100%',
        height: 190,
        backgroundColor: '#F8FAFC',
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
        padding: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardImage: {
        width: '100%',
        height: '100%',
    },
    cardHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
    itemTitle: { fontWeight: '800', color: '#0F172A' },
    itemCategory: { fontSize: 11, fontWeight: '700', color: '#64748B' },
    aiBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
        maxWidth: '100%',
        flexShrink: 1,
    },
    aiBadgeText: { fontSize: 11, fontWeight: '800', color: '#15803D', flexShrink: 1 },
    itemDesc: { fontSize: 13, color: '#475569', lineHeight: 19 },
    pricingRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 'auto',
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    ratePills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flexShrink: 1 },
    ratePill: {
        backgroundColor: '#F0F9FF',
        borderWidth: 1,
        borderColor: '#BAE6FD',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    ratePillText: { fontSize: 12, fontWeight: '800', color: '#0369A1' },
    depositBox: {
        backgroundColor: '#F0FDF4',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    depositText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
    emptyCard: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    emptyContainer: { alignItems: 'center', padding: 32, gap: 10 },
    emptyIconBox: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyTitle: { fontWeight: '800', color: '#0F172A' },
    emptySubtitle: { color: '#64748B', textAlign: 'center' },
    emptyCtaBtn: {
        marginTop: 4,
        minHeight: 40,
        paddingVertical: 9,
        paddingHorizontal: 18,
        paddingHorizontal: 18,
        borderRadius: 10,
        backgroundColor: '#16A34A',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    emptyCtaText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
