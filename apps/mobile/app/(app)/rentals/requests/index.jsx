import React, { useState } from 'react';
import { View, FlatList, StyleSheet, Alert, RefreshControl, TouchableOpacity, Platform } from 'react-native';
import { Text, Card, ActivityIndicator, Searchbar } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../../src/store/auth';
import { listItemRequests, getMyItemRequests, dismissItemRequest, cancelItemRequest } from '../../../../src/services/rental-requests';
import { formatLocaleDateTime, translateIfKnown } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';

const CATEGORY_FILTERS = [
    { key: 'ALL', label: 'All' },
    { key: 'HOME', label: 'Home' },
    { key: 'ELECTRONICS', label: 'Electronics' },
    { key: 'TOOLS', label: 'Tools' },
    { key: 'SPORTS', label: 'Sports' },
];

function isNeededSoon(dateStr) {
    if (!dateStr)
        return false;
    const diff = new Date(dateStr).getTime() - Date.now();
    return diff >= -3600000 && diff <= 24 * 3600000;
}

function formatNeededFrom(dateStr) {
    return formatLocaleDateTime(dateStr, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function formatRequesterName(raw) {
    if (!raw)
        return 'Neighbour';
    return String(raw)
        .split(/[._-]+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
}

function formatDuration(val, type, t) {
    const n = Number(val) || 1;
    const raw = String(type || 'days').toLowerCase();
    const base = raw.endsWith('s') ? raw.slice(0, -1) : raw;
    return `${n} ${t(n === 1 ? base : `${base}s`)}`;
}

function RequestCard({ item, isOwn, onDismiss, onCancel }) {
    const { t } = useTranslation();
    const flatNumber = typeof item.flatId === 'object' && item.flatId ? item.flatId.number : '—';
    const requesterName = typeof item.requesterId === 'object' && item.requesterId
        ? formatRequesterName(item.requesterId.fullName || item.requesterId.username)
        : t('Neighbour');

    const statusStyles = {
        OPEN: { bg: '#DCFCE7', text: '#15803D', border: '#16A34A', label: 'rentalRequestStatus.OPEN' },
        FULFILLED: { bg: '#DBEAFE', text: '#1D4ED8', border: '#2563EB', label: 'rentalRequestStatus.FULFILLED' },
        CANCELLED: { bg: '#FEE2E2', text: '#B91C1C', border: '#DC2626', label: 'rentalRequestStatus.CANCELLED' },
        EXPIRED: { bg: '#F1F5F9', text: '#475569', border: '#94A3B8', label: 'rentalRequestStatus.EXPIRED' },
    };
    const st = statusStyles[item.status] || statusStyles.EXPIRED;
    const urgent = item.status === 'OPEN' && isNeededSoon(item.neededFrom);

    return (
      <Card
        style={[styles.card, { borderLeftColor: st.border }]}
        mode="elevated"
        onPress={() => router.push(`/(app)/rentals/requests/${item._id}`)}
      >
        <Card.Content style={{ gap: 10 }}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1, gap: 4 }}>
              <TranslatedText variant="titleMedium" style={styles.itemTitle}>
                {item.itemName}
              </TranslatedText>
              <View style={styles.metaLine}>
                <MaterialCommunityIcons name="home-outline" size={14} color="#64748B"/>
                <Text style={styles.subText}>
                  {isOwn ? t('My Request') : (<>{t('Flat {{flat}}', { flat: flatNumber })} • <TranslatedText style={styles.subText}>{requesterName}</TranslatedText></>)}
                </Text>
                <View style={styles.catBadge}>
                  <Text style={styles.catBadgeText}>{translateIfKnown(`rentalCategory.${String(item.category || 'GENERAL').toUpperCase()}`, String(item.category || 'GENERAL').toUpperCase())}</Text>
                </View>
              </View>
            </View>
            <View style={styles.cardBadges}>
              <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                <Text style={[styles.statusBadgeText, { color: st.text }]}>{t(st.label)}</Text>
              </View>
              {urgent && (
                <View style={styles.urgentBadge}>
                  <MaterialCommunityIcons name="lightning-bolt" size={12} color="#B91C1C"/>
                  <Text style={styles.urgentBadgeText}>{t('Needed Today')}</Text>
                </View>
              )}
              {item.offersCount > 0 && (
                <View style={styles.offerBadge}>
                  <MaterialCommunityIcons name="tag-multiple-outline" size={12} color="#B45309"/>
                  <Text style={styles.offerBadgeText}>
                    {item.offersCount === 1
                      ? t('{{count}} offer', { count: item.offersCount })
                      : t('{{count}} offers', { count: item.offersCount })}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {item.purpose ? (
            <View style={styles.purposeBox}>
              <TranslatedText style={styles.purposeText} numberOfLines={2}>
                {item.purpose}
              </TranslatedText>
            </View>
          ) : null}

          <View style={styles.detailRow}>
            <View style={styles.detailPill}>
              <MaterialCommunityIcons name="clock-outline" size={14} color="#475569"/>
              <Text style={styles.detailPillText}>{formatDuration(item.durationValue, item.durationType, t)}</Text>
            </View>
            <View style={styles.detailPill}>
              <MaterialCommunityIcons name="calendar-outline" size={14} color="#475569"/>
              <Text style={styles.detailPillText}>{t('From')} {formatNeededFrom(item.neededFrom)}</Text>
            </View>
            {item.budgetPaise ? (
              <View style={[styles.detailPill, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                <MaterialCommunityIcons name="cash" size={14} color="#15803D"/>
                <Text style={[styles.detailPillText, { color: '#15803D', fontWeight: '800' }]}>
                  {t('Budget')} ₹{(item.budgetPaise / 100).toFixed(0)}
                </Text>
              </View>
            ) : null}
          </View>
        </Card.Content>

        {item.status === 'OPEN' && (
          <View style={styles.cardActions}>
            {isOwn ? (
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.cancelBtn}
                onPress={() => onCancel?.(item._id)}
              >
                <MaterialCommunityIcons name="close-circle-outline" size={16} color="#DC2626"/>
                <Text style={styles.cancelBtnText}>{t('Cancel Request')}</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={styles.dismissBtn}
                  onPress={() => onDismiss?.(item._id)}
                >
                  <MaterialCommunityIcons name="eye-off-outline" size={16} color="#475569"/>
                  <Text style={styles.dismissBtnText}>{t('Not Available')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.offerBtn}
                  onPress={() => router.push(`/(app)/rentals/requests/${item._id}`)}
                >
                  <MaterialCommunityIcons name="handshake-outline" size={16} color="#FFFFFF"/>
                  <Text style={styles.offerBtnText}>{t('I Have It')}</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
        {isOwn && (item.status === 'EXPIRED' || item.status === 'CANCELLED') && (
          <View style={styles.cardActions}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.repostBtn}
              onPress={() => router.push({
                  pathname: '/(app)/rentals/requests/create',
                  params: {
                      itemName: item.itemName || '',
                      category: item.category || '',
                      purpose: item.purpose || '',
                      durationValue: String(item.durationValue || 1),
                      durationType: item.durationType || 'DAYS',
                      budgetRs: item.budgetPaise ? String(Math.round(item.budgetPaise / 100)) : '',
                  },
              })}
            >
              <MaterialCommunityIcons name="refresh" size={16} color="#15803D"/>
              <Text style={styles.repostBtnText}>{t('Re-post Request')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </Card>
    );
}

export default function ItemRequestsScreen() {
    const { t } = useTranslation();
    const user = useAuthStore((s) => s.user);
    const queryClient = useQueryClient();
    const [viewMode, setViewMode] = useState('society');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('ALL');

    const { data: societyData, isLoading: societyLoading, refetch: refetchSociety, isRefetching: societyRefetching } = useQuery({
        queryKey: ['item-requests-society'],
        queryFn: () => listItemRequests({ status: 'OPEN' }),
        enabled: viewMode === 'society',
        refetchInterval: 10000,
    });

    const { data: myRequests = [], isLoading: myLoading, refetch: refetchMine, isRefetching: mineRefetching } = useQuery({
        queryKey: ['item-requests-mine'],
        queryFn: getMyItemRequests,
        enabled: viewMode === 'mine',
        refetchInterval: 10000,
    });

    const dismissMutation = useMutation({
        mutationFn: (id) => dismissItemRequest(id),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['item-requests-society'] }),
    });

    const cancelMutation = useMutation({
        mutationFn: (id) => cancelItemRequest(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['item-requests-mine'] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-society'] });
        },
        onError: (err) => {
            const msg = err?.response?.data?.error || err?.message || t('Failed to cancel request');
            if (Platform.OS === 'web') window.alert(msg);
            else Alert.alert(t('Error'), msg);
        },
    });

    const baseList = viewMode === 'society' ? (societyData?.requests ?? []) : (Array.isArray(myRequests) ? myRequests : []);
    const displayItems = baseList.filter((r) => {
        const q = searchQuery.trim().toLowerCase();
        const itemLabel = translateIfKnown(r.itemName, r.itemName || '');
        const catKey = `rentalCategory.${String(r.category || 'GENERAL').toUpperCase()}`;
        const catLabel = translateIfKnown(catKey, r.category || '');
        const matchesSearch = q
            ? String(r.itemName || '').toLowerCase().includes(q) ||
              String(itemLabel || '').toLowerCase().includes(q) ||
              String(r.category || '').toLowerCase().includes(q) ||
              String(catLabel || '').toLowerCase().includes(q)
            : true;
        const matchesCat = selectedCategory === 'ALL'
            ? true
            : String(r.category || '').toUpperCase().includes(selectedCategory);
        return matchesSearch && matchesCat;
    });

    const isLoading = viewMode === 'society' ? societyLoading : myLoading;
    const isRefetching = viewMode === 'society' ? societyRefetching : mineRefetching;
    const onRefresh = viewMode === 'society' ? refetchSociety : refetchMine;

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <FlatList
          data={displayItems}
          keyExtractor={(item) => item._id}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={onRefresh}/>}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.headerWrap}>
              <View style={styles.heroCard}>
                <View style={styles.heroTop}>
                  <View style={{ flex: 1 }}>
                    <Text variant="headlineSmall" style={styles.heroTitle}>
                      {t('Community Wanted Board')}
                    </Text>
                    <Text style={styles.heroSub}>
                      {t('Neighbours looking to borrow household items in the society')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={styles.requestBtn}
                    onPress={() => router.push('/(app)/rentals/requests/create')}
                  >
                    <MaterialCommunityIcons name="plus-circle-outline" size={18} color="#15803D"/>
                    <Text style={styles.requestBtnText}>{t('Request Item')}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <Card style={styles.controlsCard} mode="elevated">
                <Card.Content style={{ gap: 12 }}>
                  <View style={styles.tabRow}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={[styles.tabBtn, viewMode === 'society' && styles.tabBtnActive]}
                      onPress={() => setViewMode('society')}
                    >
                      <MaterialCommunityIcons name="account-group-outline" size={16} color={viewMode === 'society' ? '#FFFFFF' : '#475569'}/>
                      <Text style={[styles.tabBtnText, viewMode === 'society' && styles.tabBtnTextActive]}>
                        {t('Society Requests')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={[styles.tabBtn, viewMode === 'mine' && styles.tabBtnActive]}
                      onPress={() => setViewMode('mine')}
                    >
                      <MaterialCommunityIcons name="account-outline" size={16} color={viewMode === 'mine' ? '#FFFFFF' : '#475569'}/>
                      <Text style={[styles.tabBtnText, viewMode === 'mine' && styles.tabBtnTextActive]}>
                        {t('My Requests')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Searchbar
                    placeholder={t('Search item or category...')}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    style={styles.searchbar}
                    inputStyle={{ minHeight: 40, fontSize: 14 }}
                  />

                  <View style={styles.catFilterRow}>
                    {CATEGORY_FILTERS.map((c) => {
                        const active = selectedCategory === c.key;
                        return (
                          <TouchableOpacity
                            key={c.key}
                            activeOpacity={0.8}
                            style={[styles.catFilterPill, active && styles.catFilterPillActive]}
                            onPress={() => setSelectedCategory(c.key)}
                          >
                            <Text style={[styles.catFilterText, active && styles.catFilterTextActive]}>
                              {t(c.label)}
                            </Text>
                          </TouchableOpacity>
                        );
                    })}
                  </View>
                </Card.Content>
              </Card>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.cardWrap}>
              <RequestCard
                item={item}
                isOwn={viewMode === 'mine'}
                onDismiss={(id) => dismissMutation.mutate(id)}
                onCancel={(id) => cancelMutation.mutate(id)}
              />
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.cardWrap}>
              {isLoading ? (
                <ActivityIndicator style={{ marginVertical: 40 }} size="large" color="#16A34A"/>
              ) : (
                <Card style={styles.emptyCard} mode="elevated">
                  <Card.Content style={styles.empty}>
                    <View style={styles.emptyIconBox}>
                      <MaterialCommunityIcons name="bullhorn-outline" size={32} color="#16A34A"/>
                    </View>
                    <Text variant="titleMedium" style={styles.emptyTitle}>
                      {viewMode === 'society'
                        ? t('No open requests in the society right now')
                        : t("You haven't made any requests yet")}
                    </Text>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={styles.emptyCtaBtn}
                      onPress={() => router.push('/(app)/rentals/requests/create')}
                    >
                      <MaterialCommunityIcons name="plus" size={18} color="#FFFFFF"/>
                      <Text style={styles.emptyCtaText}>{t('Request an Item')}</Text>
                    </TouchableOpacity>
                  </Card.Content>
                </Card>
              )}
            </View>
          }
        />
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    listContent: { padding: 16, gap: 12, paddingBottom: 32 },
    headerWrap: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 12, marginBottom: 4 },
    cardWrap: { width: '100%', maxWidth: 960, alignSelf: 'center' },
    heroCard: {
        backgroundColor: '#15803D',
        borderRadius: 18,
        padding: 18,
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
    requestBtn: {
        backgroundColor: '#FFFFFF',
        minHeight: 40,
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    requestBtnText: { fontSize: 13, fontWeight: '800', color: '#15803D' },
    controlsCard: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    tabRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        padding: 4,
        gap: 4,
    },
    tabBtn: {
        flex: 1,
        minWidth: 120,
        minHeight: 38,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 9,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    tabBtnActive: { backgroundColor: '#15803D' },
    tabBtnText: { fontSize: 13, fontWeight: '700', color: '#475569', textAlign: 'center', flexShrink: 1 },
    tabBtnTextActive: { color: '#FFFFFF' },
    searchbar: {
        elevation: 0,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        minHeight: 44,
    },
    card: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
    },
    cardHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    metaLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    catBadge: {
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
    },
    catBadgeText: { fontSize: 10, fontWeight: '800', color: '#475569' },
    cardBadges: { gap: 4, alignItems: 'flex-end' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    offerBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
    },
    offerBadgeText: { fontSize: 11, fontWeight: '700', color: '#B45309' },
    itemTitle: { fontWeight: '800', color: '#0F172A' },
    subText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
    purposeBox: {
        backgroundColor: '#F8FAFC',
        borderLeftWidth: 3,
        borderLeftColor: '#CBD5E1',
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 6,
    },
    purposeText: { fontSize: 13, color: '#334155', lineHeight: 18 },
    detailRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    detailPill: {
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
    detailPillText: { fontSize: 12, color: '#334155', fontWeight: '600' },
    cardActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        paddingHorizontal: 16,
        paddingBottom: 14,
        paddingTop: 4,
    },
    dismissBtn: {
        flex: 1,
        minWidth: 120,
        minHeight: 40,
        paddingVertical: 9,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    dismissBtnText: { fontSize: 13, fontWeight: '700', color: '#475569', textAlign: 'center', flexShrink: 1 },
    offerBtn: {
        flex: 1,
        minWidth: 120,
        minHeight: 40,
        paddingVertical: 9,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: '#16A34A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    offerBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF', textAlign: 'center', flexShrink: 1 },
    cancelBtn: {
        flex: 1,
        minWidth: 120,
        minHeight: 40,
        paddingVertical: 9,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626', textAlign: 'center', flexShrink: 1 },
    emptyCard: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    empty: { alignItems: 'center', padding: 32, gap: 10 },
    emptyIconBox: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyTitle: { color: '#1E293B', fontWeight: '700', textAlign: 'center' },
    emptyCtaBtn: {
        marginTop: 4,
        minHeight: 40,
        paddingVertical: 9,
        paddingHorizontal: 18,
        borderRadius: 10,
        backgroundColor: '#16A34A',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    emptyCtaText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
    catFilterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    catFilterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    catFilterPillActive: { backgroundColor: '#15803D', borderColor: '#15803D' },
    catFilterText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    catFilterTextActive: { color: '#FFFFFF' },
    urgentBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
    },
    urgentBadgeText: { fontSize: 10, fontWeight: '800', color: '#B91C1C' },
    repostBtn: {
        flex: 1,
        minHeight: 40,
        paddingVertical: 9,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    repostBtnText: { fontSize: 13, fontWeight: '700', color: '#15803D' },
});
