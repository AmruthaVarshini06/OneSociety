import React, { useState, useMemo } from 'react';
import { View, ScrollView, StyleSheet, RefreshControl, TouchableOpacity, TextInput as RNTextInput, Alert, } from 'react-native';
import { Text, ActivityIndicator, ProgressBar, Modal, Portal, TextInput, } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useAuthStore } from '../../../src/store/auth';
import { listGroupOrders, suggestGroupOrder, listSuggestions, dismissSuggestion } from '../../../src/services/group-orders';
import { getMyProfile } from '../../../src/services/suppliers';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber, translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';

const CATEGORY_FILTERS = [
    { key: 'ALL', label: 'All Categories' },
    { key: 'GROCERY', label: 'Grocery' },
    { key: 'FRUITS', label: 'Fruits' },
    { key: 'DAIRY', label: 'Dairy' },
    { key: 'HOUSEHOLD', label: 'Household' },
];

const STATUS_FILTERS = [
    { key: 'ALL', label: 'All' },
    { key: 'DEMAND_OPEN', label: 'Demand Open' },
    { key: 'OFFERS_OPEN', label: 'Awaiting Offers' },
    { key: 'SUPPLIER_SELECTED', label: 'Supplier Selected' },
    { key: 'GROUP_ORDER_OPEN', label: 'Order Open' },
    { key: 'PAYMENT_WINDOW', label: 'Payment Window' },
    { key: 'DELIVERY_PENDING', label: 'Delivery Pending' },
    { key: 'COMPLETED', label: 'Completed' },
    { key: 'CANCELLED', label: 'Cancelled' },
];

const STATUS_META = {
    DEMAND_OPEN: { color: '#1D4ED8', bg: '#DBEAFE', label: 'Demand Open', icon: 'hand-front-right-outline' },
    OFFERS_OPEN: { color: '#7C3AED', bg: '#EDE9FE', label: 'Awaiting Offers', icon: 'storefront-outline' },
    SUPPLIER_SELECTED: { color: '#C2410C', bg: '#FFEDD5', label: 'Supplier Selected', icon: 'check-decagram-outline' },
    GROUP_ORDER_OPEN: { color: '#15803D', bg: '#DCFCE7', label: 'Order Open', icon: 'cart-check' },
    PAYMENT_WINDOW: { color: '#B45309', bg: '#FEF3C7', label: 'Payment Window', icon: 'credit-card-clock-outline' },
    DELIVERY_PENDING: { color: '#0F766E', bg: '#CCFBF1', label: 'Delivery Pending', icon: 'truck-delivery-outline' },
    DELIVERED: { color: '#15803D', bg: '#DCFCE7', label: 'Delivered', icon: 'package-variant-closed-check' },
    COMPLETED: { color: '#166534', bg: '#DCFCE7', label: 'Completed', icon: 'check-circle-outline' },
    CANCELLED: { color: '#475569', bg: '#F1F5F9', label: 'Cancelled', icon: 'close-circle-outline' },
    FAILED: { color: '#DC2626', bg: '#FEE2E2', label: 'Failed', icon: 'alert-circle-outline' },
};

function timeLeft(closeAt, t) {
    const diff = new Date(closeAt).getTime() - Date.now();
    if (diff <= 0)
        return t('Closed');
    const h = Math.floor(diff / 3_600_000);
    const m = Math.floor((diff % 3_600_000) / 60_000);
    if (h > 48)
        return t('{{days}}d left', { days: Math.floor(h / 24) });
    if (h > 0)
        return t('{{hours}}h {{mins}}m left', { hours: h, mins: m });
    return t('{{mins}}m left', { mins: m });
}

function getCategoryVisual(category) {
    const c = (category || '').toLowerCase();
    if (c.includes('fruit') || c.includes('mango') || c.includes('apple'))
        return { icon: 'fruit-cherries', color: '#EA580C', bg: '#FFEDD5' };
    if (c.includes('dairy') || c.includes('milk') || c.includes('paneer'))
        return { icon: 'cup-water', color: '#0284C7', bg: '#E0F2FE' };
    if (c.includes('rice') || c.includes('grain') || c.includes('food') || c.includes('grocery') || c.includes('oil'))
        return { icon: 'basket-outline', color: '#15803D', bg: '#DCFCE7' };
    if (c.includes('clean') || c.includes('detergent') || c.includes('home') || c.includes('house'))
        return { icon: 'spray-bottle', color: '#0D9488', bg: '#CCFBF1' };
    if (c.includes('solar') || c.includes('led') || c.includes('elec'))
        return { icon: 'lightning-bolt-outline', color: '#D97706', bg: '#FEF3C7' };
    if (c.includes('water') || c.includes('filter'))
        return { icon: 'water-outline', color: '#0284C7', bg: '#E0F2FE' };
    return { icon: 'package-variant-closed', color: '#1D4ED8', bg: '#EFF6FF' };
}

function formatUnitLabel(unit) {
    if (!unit)
        return '';
    return translateIfKnown(`unit.${unit}`, unit);
}

function getDealPriceText(order, t) {
    const unitText = formatUnitLabel(order.unit);
    if (order.selectedTierPricePaise && order.selectedTierPricePaise > 0) {
        return `${t('Locked at')} ₹${formatLocaleNumber(order.selectedTierPricePaise / 100)} / ${unitText}`;
    }
    const tiers = Array.isArray(order.tiers) ? order.tiers : [];
    const prices = tiers
        .map((tier) => Number(tier.pricePerUnit ?? tier.pricePaise ?? 0))
        .filter((p) => p > 0);
    if (prices.length > 0) {
        const minPrice = Math.min(...prices);
        return `${t('From')} ₹${formatLocaleNumber(minPrice / 100)} / ${unitText}`;
    }
    return null;
}

function isOrderTrulyDemandOpen(order) {
    if (order?.status !== 'DEMAND_OPEN')
        return false;
    if (!order.demandCloseAt)
        return true;
    return new Date(order.demandCloseAt).getTime() > Date.now();
}

function OrderCard({ order }) {
    const { t } = useTranslation();
    const isDemandDeadlinePassed =
        order.status === 'DEMAND_OPEN' &&
        !isOrderTrulyDemandOpen(order);
    const meta = isDemandDeadlinePassed
        ? { color: '#B91C1C', bg: '#FEE2E2', label: 'Demand Closed', icon: 'clock-alert-outline' }
        : (STATUS_META[order.status] ?? {
            color: '#475569',
            bg: '#F1F5F9',
            label: order.status,
            icon: 'tag-outline',
        });
    const label = t(meta.label);
    const minQty = Math.max(order.minimumQuantity || 1, 1);
    const progress = Math.min((order.totalDemandedQuantity || 0) / minQty, 1);
    const pct = Math.round(progress * 100);
    const targetReached = progress >= 1;
    const priceText = getDealPriceText(order, t);
    const catVisual = getCategoryVisual(order.productCategory);
    const unitLabel = formatUnitLabel(order.unit);

    return (
      <TouchableOpacity
        activeOpacity={0.9}
        style={[styles.card, { borderLeftColor: meta.color }]}
        onPress={() => router.push(`/(app)/group-orders/${order._id}`)}
      >
        <View style={styles.cardHeaderBar}>
          <View style={styles.cardHeaderLeft}>
            <View style={[styles.iconCircle, { backgroundColor: catVisual.bg }]}>
              <MaterialCommunityIcons name={catVisual.icon} size={22} color={catVisual.color}/>
            </View>
            <View style={[styles.catPill, { backgroundColor: catVisual.bg }]}>
              <TranslatedText style={[styles.catPillText, { color: catVisual.color }]}>{order.productCategory}</TranslatedText>
            </View>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
            <MaterialCommunityIcons name={meta.icon} size={13} color={meta.color}/>
            <Text style={[styles.statusBadgeText, { color: meta.color }]}>{label}</Text>
          </View>
        </View>

        <View style={styles.cardTitleWrap}>
          <TranslatedText variant="titleMedium" style={styles.productName}>
            {order.productName}
          </TranslatedText>
          {(order.hasMyOrder || order.status === 'DEMAND_OPEN') ? (
            <View style={styles.catRow}>
              {order.hasMyOrder && (
                <View style={styles.myOrderPill}>
                  <MaterialCommunityIcons name="check-circle" size={12} color="#15803D"/>
                  <Text style={styles.myOrderPillText}>
                    {t('My Order')}: {order.myCommitment?.quantity || order.myDemandQuantity} × <TranslatedText style={styles.myOrderPillText}>{unitLabel}</TranslatedText>
                  </Text>
                </View>
              )}
              {order.status === 'DEMAND_OPEN' && (
                <View style={styles.timePill}>
                  <MaterialCommunityIcons name="clock-outline" size={12} color="#C2410C"/>
                  <Text style={styles.timePillText}>{timeLeft(order.demandCloseAt, t)}</Text>
                </View>
              )}
            </View>
          ) : null}
        </View>

        {!!order.description && (
          <TranslatedText style={styles.descText}>
            {order.description}
          </TranslatedText>
        )}

        <View style={styles.progressBox}>
          <View style={styles.progressLabelRow}>
            <Text style={styles.progressText}>
              <Text style={styles.progressBold}>{order.totalDemandedQuantity || 0}</Text>
              {' × '}
              <TranslatedText style={styles.progressText}>{unitLabel}</TranslatedText>
              {` ${t('pooled')}`}
            </Text>
            <Text style={[styles.pctText, { color: targetReached ? '#16A34A' : meta.color }]}>
              {targetReached ? `✓ ${t('Target Met')} (${order.minimumQuantity})` : `${pct}% ${t('of')} ${order.minimumQuantity}`}
            </Text>
          </View>
          <ProgressBar
            progress={progress}
            color={targetReached ? '#16A34A' : meta.color}
            style={styles.progressBar}
          />
        </View>

        <View style={styles.cardFooter}>
          {priceText ? (
            <View style={styles.pricePill}>
              <MaterialCommunityIcons name="tag-outline" size={13} color="#1D4ED8"/>
              <TranslatedText style={styles.pricePillText}>{priceText}</TranslatedText>
            </View>
          ) : (
            <Text style={styles.footerHint}>{t('Open for group pooling')}</Text>
          )}
          <View style={styles.viewBtn}>
            <Text style={styles.viewBtnText}>{t('View Deal')}</Text>
            <MaterialCommunityIcons name="arrow-right" size={15} color="#FFFFFF"/>
          </View>
        </View>
      </TouchableOpacity>
    );
}

export default function GroupOrdersListScreen() {
    const { t } = useTranslation();
    const { user } = useAuthStore();
    const role = user?.role;
    const queryClient = useQueryClient();
    const [activeFilter, setActiveFilter] = useState('ALL');
    const [activeCategory, setActiveCategory] = useState('ALL');
    const [scopeTab, setScopeTab] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [suggestVisible, setSuggestVisible] = useState(false);
    const [suggestProduct, setSuggestProduct] = useState('');
    const [suggestCategory, setSuggestCategory] = useState('GROCERY');
    const [suggestNote, setSuggestNote] = useState('');

    const suggestMutation = useMutation({
        mutationFn: () => suggestGroupOrder({
            productName: suggestProduct.trim(),
            productCategory: suggestCategory,
            note: suggestNote.trim(),
        }),
        onSuccess: () => {
            setSuggestVisible(false);
            setSuggestProduct('');
            setSuggestNote('');
            Alert.alert(t('Suggestion Sent!'), t('Your product suggestion has been sent to the Society President.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err?.response?.data?.message || t('Could not submit suggestion'));
        },
    });

    const { data, isLoading, isError, refetch, isFetching } = useQuery({
        queryKey: ['group-orders', activeFilter],
        queryFn: () => listGroupOrders(activeFilter !== 'ALL' ? { status: activeFilter } : undefined),
        refetchInterval: 30_000,
    });

    const { data: supplierProfile } = useQuery({
        queryKey: ['supplier-me'],
        queryFn: getMyProfile,
        enabled: role === 'supplier',
    });

    const { data: suggestionsData } = useQuery({
        queryKey: ['group-order-suggestions'],
        queryFn: listSuggestions,
        enabled: role === 'president',
        refetchInterval: 30_000,
    });
    const suggestions = suggestionsData?.suggestions ?? [];

    const dismissMutation = useMutation({
        mutationFn: (id) => dismissSuggestion(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['group-order-suggestions'] });
        },
    });

    const handleLaunchSuggestion = (s) => {
        dismissMutation.mutate(s.id);
        router.push({
            pathname: '/(app)/group-orders/create',
            params: {
                productName: s.productName,
                productCategory: s.productCategory || 'GROCERY',
                description: s.note || '',
            },
        });
    };

    const mySupplierId = supplierProfile?.supplier?._id || supplierProfile?.supplier?.id || '';
    const allOrders = data?.orders ?? [];
    const myOrdersCount = useMemo(() => allOrders.filter((o) => o.hasMyOrder).length, [allOrders]);
    const acceptedByMeCount = useMemo(
        () => (mySupplierId ? allOrders.filter((o) => String(o.supplierId || '') === String(mySupplierId)).length : 0),
        [allOrders, mySupplierId]
    );
    const demandOpenCount = useMemo(
        () => allOrders.filter((o) => isOrderTrulyDemandOpen(o)).length,
        [allOrders]
    );

    const filteredOrders = useMemo(() => {
        let list = allOrders;
        if (activeFilter === 'DEMAND_OPEN') {
            list = list.filter((o) => isOrderTrulyDemandOpen(o));
        }
        if (role === 'resident' && scopeTab === 'MINE') {
            list = list.filter((o) => o.hasMyOrder);
        } else if (role === 'supplier' && scopeTab === 'ACCEPTED_ME') {
            list = mySupplierId ? list.filter((o) => String(o.supplierId || '') === String(mySupplierId)) : [];
        } else if (role === 'supplier' && scopeTab === 'DEMAND_OPEN') {
            list = list.filter((o) => isOrderTrulyDemandOpen(o));
        }
        if (activeCategory !== 'ALL') {
            list = list.filter((o) => (o.productCategory || '').toUpperCase() === activeCategory);
        }
        const q = searchQuery.trim().toLowerCase();
        if (!q)
            return list;
        return list.filter((o) =>
            (o.productName || '').toLowerCase().includes(q) ||
            (o.productCategory || '').toLowerCase().includes(q) ||
            (o.description || '').toLowerCase().includes(q)
        );
    }, [allOrders, activeFilter, role, scopeTab, mySupplierId, activeCategory, searchQuery]);

    const stats = useMemo(() => {
        const total = allOrders.length;
        const demandOpen = allOrders.filter((o) => isOrderTrulyDemandOpen(o)).length;
        const completed = allOrders.filter((o) => o.status === 'COMPLETED' || o.status === 'DELIVERED').length;
        return { total, demandOpen, completed };
    }, [allOrders]);

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch}/>}
        >
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <Text variant="headlineSmall" style={styles.heroTitle}>{t('Society Group Buying')}</Text>
                  <Text style={styles.heroSub}>
                    {role === 'supplier'
                      ? t('Review open society bulk deals, submit tiered wholesale quotes, and fulfill dispatches')
                      : t('Pool demand with neighbours to unlock wholesale bulk discounts & doorstep delivery')}
                  </Text>
                </View>
                {role === 'president' ? (
                  <TouchableOpacity
                    style={styles.createBtn}
                    onPress={() => router.push('/(app)/group-orders/create')}
                  >
                    <MaterialCommunityIcons name="plus" size={18} color="#1E40AF"/>
                    <Text style={styles.createBtnText}>{t('Open Demand')}</Text>
                  </TouchableOpacity>
                ) : role === 'resident' ? (
                  <TouchableOpacity
                    style={styles.createBtn}
                    onPress={() => setSuggestVisible(true)}
                  >
                    <MaterialCommunityIcons name="lightbulb-outline" size={18} color="#1E40AF"/>
                    <Text style={styles.createBtnText}>{t('Suggest Deal')}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statTile}>
                  <Text style={styles.statValue}>{stats.total}</Text>
                  <Text style={styles.statLabel}>{t('Total Deals')}</Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statValue}>{stats.demandOpen}</Text>
                  <Text style={styles.statLabel}>{t('Demand Open')}</Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statValue}>{stats.completed}</Text>
                  <Text style={styles.statLabel}>{t('Completed')}</Text>
                </View>
              </View>
            </View>

            {role === 'president' && suggestions.length > 0 ? (
              <View style={styles.suggestionsCard}>
                <View style={styles.suggestionsHeader}>
                  <View style={styles.suggestionsTitleRow}>
                    <MaterialCommunityIcons name="lightbulb-on-outline" size={20} color="#B45309"/>
                    <Text style={styles.suggestionsTitle}>
                      {t('Resident Deal Suggestions')} ({suggestions.length})
                    </Text>
                  </View>
                  <Text style={styles.suggestionsSub}>
                    {t('Launch a bulk demand window from resident requests')}
                  </Text>
                </View>

                <View style={{ gap: 10 }}>
                  {suggestions.map((s) => (
                    <View key={s.id} style={styles.suggestionRow}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <TranslatedText style={styles.suggestionName}>{s.productName}</TranslatedText>
                          <View style={styles.suggestionCatPill}>
                            <Text style={styles.suggestionCatText}>{translateIfKnown(s.productCategory, t(s.productCategory))}</Text>
                          </View>
                        </View>
                        <Text style={styles.suggestionMeta}>
                          {t('Suggested by')} <TranslatedText>{s.suggestedByName}</TranslatedText>{s.suggestedByFlat ? ` • ${t('Flat {{flat}}', { flat: s.suggestedByFlat })}` : ''}
                        </Text>
                        {s.note ? <TranslatedText style={styles.suggestionNote}>{s.note}</TranslatedText> : null}
                      </View>
                      <View style={styles.suggestionActions}>
                        <TouchableOpacity
                          style={styles.launchBtn}
                          activeOpacity={0.85}
                          onPress={() => handleLaunchSuggestion(s)}
                        >
                          <MaterialCommunityIcons name="rocket-launch-outline" size={14} color="#FFFFFF"/>
                          <Text style={styles.launchBtnText}>{t('Launch Deal')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.dismissBtn}
                          activeOpacity={0.85}
                          onPress={() => dismissMutation.mutate(s.id)}
                        >
                          <Text style={styles.dismissBtnText}>{t('Dismiss')}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.controlsCard}>
              {role === 'resident' ? (
                <View style={styles.scopeTabs}>
                  <TouchableOpacity
                    style={[styles.scopeTab, scopeTab === 'ALL' && styles.scopeTabActive]}
                    onPress={() => setScopeTab('ALL')}
                  >
                    <MaterialCommunityIcons
                      name="view-grid-outline"
                      size={16}
                      color={scopeTab === 'ALL' ? '#FFFFFF' : '#475569'}
                    />
                    <Text style={[styles.scopeTabText, scopeTab === 'ALL' && styles.scopeTabTextActive]}>
                      {t('All Society Deals')} ({allOrders.length})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.scopeTab, scopeTab === 'MINE' && styles.scopeTabActive]}
                    onPress={() => setScopeTab('MINE')}
                  >
                    <MaterialCommunityIcons
                      name="cart-check"
                      size={16}
                      color={scopeTab === 'MINE' ? '#FFFFFF' : '#475569'}
                    />
                    <Text style={[styles.scopeTabText, scopeTab === 'MINE' && styles.scopeTabTextActive]}>
                      {t('My Orders')} ({myOrdersCount})
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : role === 'supplier' ? (
                <View style={styles.scopeTabs}>
                  <TouchableOpacity
                    style={[styles.scopeTab, scopeTab === 'ALL' && styles.scopeTabActive]}
                    onPress={() => setScopeTab('ALL')}
                  >
                    <MaterialCommunityIcons
                      name="view-grid-outline"
                      size={15}
                      color={scopeTab === 'ALL' ? '#FFFFFF' : '#475569'}
                    />
                    <Text style={[styles.scopeTabText, scopeTab === 'ALL' && styles.scopeTabTextActive]}>
                      {t('All Deals')} ({allOrders.length})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.scopeTab, scopeTab === 'DEMAND_OPEN' && styles.scopeTabActive]}
                    onPress={() => setScopeTab('DEMAND_OPEN')}
                  >
                    <MaterialCommunityIcons
                      name="hand-front-right-outline"
                      size={15}
                      color={scopeTab === 'DEMAND_OPEN' ? '#FFFFFF' : '#475569'}
                    />
                    <Text style={[styles.scopeTabText, scopeTab === 'DEMAND_OPEN' && styles.scopeTabTextActive]}>
                      {t('Demand Open')} ({demandOpenCount})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.scopeTab, scopeTab === 'ACCEPTED_ME' && styles.scopeTabActive]}
                    onPress={() => setScopeTab('ACCEPTED_ME')}
                  >
                    <MaterialCommunityIcons
                      name="check-decagram-outline"
                      size={15}
                      color={scopeTab === 'ACCEPTED_ME' ? '#FFFFFF' : '#475569'}
                    />
                    <Text style={[styles.scopeTabText, scopeTab === 'ACCEPTED_ME' && styles.scopeTabTextActive]}>
                      {t('Accepted by Me')} ({acceptedByMeCount})
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              <View style={styles.searchWrap}>
                <MaterialCommunityIcons name="magnify" size={20} color="#64748B"/>
                <RNTextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={t('Search products or categories...')}
                  placeholderTextColor="#94A3B8"
                  style={styles.searchInput}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <MaterialCommunityIcons name="close-circle" size={18} color="#94A3B8"/>
                  </TouchableOpacity>
                )}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
              >
                {CATEGORY_FILTERS.map((c) => {
                    const active = activeCategory === c.key;
                    return (
                      <TouchableOpacity
                        key={c.key}
                        onPress={() => setActiveCategory(c.key)}
                        style={[styles.catFilterPill, active && styles.catFilterPillActive]}
                      >
                        <Text style={[styles.catFilterText, active && styles.catFilterTextActive]}>
                          {t(c.label)}
                        </Text>
                      </TouchableOpacity>
                    );
                })}
              </ScrollView>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
              >
                {STATUS_FILTERS.map((f) => {
                    const active = activeFilter === f.key;
                    return (
                      <TouchableOpacity
                        key={f.key}
                        onPress={() => setActiveFilter(f.key)}
                        style={[styles.filterPill, active && styles.filterPillActive]}
                      >
                        <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                          {t(f.label)}
                        </Text>
                      </TouchableOpacity>
                    );
                })}
              </ScrollView>
            </View>

            {isLoading && (
              <View style={styles.stateCard}>
                <ActivityIndicator size="large" color="#1D4ED8"/>
                <Text style={styles.stateSub}>{t('Loading group orders…')}</Text>
              </View>
            )}

            {isError && !isLoading && (
              <View style={styles.stateCard}>
                <View style={[styles.stateIconCircle, { backgroundColor: '#FEF2F2' }]}>
                  <MaterialCommunityIcons name="wifi-alert" size={34} color="#DC2626"/>
                </View>
                <Text variant="titleMedium" style={styles.stateTitle}>
                  {t('Unable to load group orders')}
                </Text>
                <Text style={styles.stateSub}>
                  {t('Please check your connection or backend server and try again.')}
                </Text>
                <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
                  <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF"/>
                  <Text style={styles.retryBtnText}>{t('Retry')}</Text>
                </TouchableOpacity>
              </View>
            )}

            {!isLoading && !isError && filteredOrders.length === 0 && (
              <View style={styles.stateCard}>
                <View style={[styles.stateIconCircle, { backgroundColor: '#EFF6FF' }]}>
                  <MaterialCommunityIcons name="cart-outline" size={34} color="#1D4ED8"/>
                </View>
                <Text variant="titleMedium" style={styles.stateTitle}>
                  {t('No group orders found')}
                </Text>
                <Text style={styles.stateSub}>
                  {searchQuery.trim()
                    ? t('Try clearing your search or switching status filters.')
                    : t('No deals are active in this category right now.')}
                </Text>
              </View>
            )}

            {!isLoading && !isError && filteredOrders.length > 0 && (
              <View style={styles.cardsGrid}>
                {filteredOrders.map((order) => (
                  <OrderCard key={order._id} order={order}/>
                ))}
              </View>
            )}
          </View>
        </ScrollView>

        <Portal>
          <Modal
            visible={suggestVisible}
            onDismiss={() => setSuggestVisible(false)}
            contentContainerStyle={styles.suggestModal}
          >
            <View style={styles.suggestHeader}>
              <View style={styles.suggestIconCircle}>
                <MaterialCommunityIcons name="lightbulb-on-outline" size={22} color="#1D4ED8"/>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="titleMedium" style={styles.suggestTitle}>{t('Suggest a Group Buy')}</Text>
                <Text style={styles.suggestSub}>
                  {t('Ask the Society President to launch a bulk deal for your neighbours.')}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSuggestVisible(false)} style={styles.closeIconBtn}>
                <MaterialCommunityIcons name="close" size={20} color="#64748B"/>
              </TouchableOpacity>
            </View>

            <View style={styles.suggestBody}>
              <Text style={styles.suggestLabel}>{t('Quick Ideas')}</Text>
              <View style={styles.suggestCatRow}>
                {[
                  { name: 'Basmati Rice (10kg)', cat: 'GROCERY' },
                  { name: 'Cold-Pressed Mustard Oil (5L)', cat: 'GROCERY' },
                  { name: 'Organic Honey (1kg)', cat: 'GROCERY' },
                  { name: 'Dishwasher Pods (Pack)', cat: 'HOUSEHOLD' },
                ].map((idea) => (
                  <TouchableOpacity
                    key={idea.name}
                    style={styles.ideaChip}
                    onPress={() => {
                        setSuggestProduct(idea.name);
                        setSuggestCategory(idea.cat);
                    }}
                  >
                    <TranslatedText style={styles.ideaChipText}>{idea.name}</TranslatedText>
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                label={t('Product Name *')}
                value={suggestProduct}
                onChangeText={setSuggestProduct}
                placeholder={t('e.g. Organic Basmati Rice (10kg)')}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                style={styles.suggestInput}
              />

              <Text style={styles.suggestLabel}>{t('Category')}</Text>
              <View style={styles.suggestCatRow}>
                {['GROCERY', 'FRUITS', 'DAIRY', 'HOUSEHOLD'].map((cat) => {
                    const active = suggestCategory === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        style={[styles.catFilterPill, active && styles.suggestCatActive]}
                        onPress={() => setSuggestCategory(cat)}
                      >
                        <Text style={[styles.catFilterText, active && styles.suggestCatTextActive]}>
                          {translateIfKnown(cat, t(cat))}
                        </Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              <TextInput
                label={t('Notes for President (optional)')}
                value={suggestNote}
                onChangeText={setSuggestNote}
                placeholder={t('Preferred brand, pack size, or timing')}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                multiline
                numberOfLines={3}
                style={styles.suggestInput}
              />
            </View>

            <View style={styles.suggestFooter}>
              <TouchableOpacity
                style={styles.suggestCancelBtn}
                onPress={() => setSuggestVisible(false)}
              >
                <Text style={styles.suggestCancelText}>{t('Cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={suggestProduct.trim().length < 2 || suggestMutation.isPending}
                style={[
                  styles.suggestSubmitBtn,
                  (suggestProduct.trim().length < 2 || suggestMutation.isPending) && styles.suggestSubmitDisabled,
                ]}
                onPress={() => suggestMutation.mutate()}
              >
                {suggestMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF"/>
                ) : (
                  <>
                    <MaterialCommunityIcons name="send-outline" size={16} color="#FFFFFF"/>
                    <Text style={styles.suggestSubmitText}>{t('Send Suggestion')}</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </Modal>
        </Portal>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scrollContent: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E40AF',
        borderRadius: 18,
        padding: 18,
        shadowColor: '#1E3A8A',
        shadowOpacity: 0.16,
        shadowRadius: 10,
        elevation: 3,
    },
    heroTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    heroSub: { color: '#DBEAFE', fontSize: 13, marginTop: 4, lineHeight: 18 },
    createBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
    },
    createBtnText: { color: '#1E40AF', fontWeight: '700', fontSize: 13 },
    statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
    statTile: {
        flex: 1,
        minWidth: 92,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    statValue: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
    statLabel: { color: '#DBEAFE', fontSize: 11, fontWeight: '600', marginTop: 2 },
    controlsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 44,
    },
    searchInput: { flex: 1, fontSize: 14, color: '#0F172A' },
    filterRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    filterPill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterPillActive: {
        backgroundColor: '#1D4ED8',
        borderColor: '#1D4ED8',
    },
    filterPillText: { fontSize: 13, fontWeight: '600', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF' },
    scopeTabs: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        padding: 4,
        gap: 6,
    },
    scopeTab: {
        flex: 1,
        minWidth: 115,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 9,
        borderRadius: 9,
    },
    scopeTabActive: { backgroundColor: '#1D4ED8' },
    scopeTabText: { fontSize: 13, fontWeight: '700', color: '#475569', textAlign: 'center', flexShrink: 1 },
    scopeTabTextActive: { color: '#FFFFFF' },
    myOrderPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        maxWidth: '100%',
        flexShrink: 1,
    },
    myOrderPillText: { fontSize: 11, fontWeight: '700', color: '#15803D', flexShrink: 1 },
    pricePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 6,
        maxWidth: '100%',
        flexShrink: 1,
    },
    pricePillText: { fontSize: 11.5, fontWeight: '700', color: '#1D4ED8', flexShrink: 1 },
    catFilterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    catFilterPillActive: { backgroundColor: '#EFF6FF', borderColor: '#1D4ED8' },
    catFilterText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    catFilterTextActive: { color: '#1D4ED8', fontWeight: '700' },
    suggestCatRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    suggestModal: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
        width: '92%',
        maxWidth: 520,
        alignSelf: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#0F172A',
        shadowOpacity: 0.16,
        shadowRadius: 16,
        elevation: 6,
        gap: 14,
    },
    suggestHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    suggestIconCircle: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        justifyContent: 'center',
        alignItems: 'center',
    },
    suggestTitle: { fontWeight: '800', color: '#0F172A' },
    suggestSub: { fontSize: 12, color: '#64748B', marginTop: 2, lineHeight: 17 },
    closeIconBtn: { padding: 4 },
    suggestBody: { gap: 10 },
    suggestLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
    ideaChip: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    ideaChipText: { fontSize: 11, fontWeight: '600', color: '#334155' },
    suggestInput: { backgroundColor: '#FFFFFF' },
    suggestCatActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
    suggestCatTextActive: { color: '#FFFFFF', fontWeight: '700' },
    suggestFooter: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
    suggestCancelBtn: {
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
    },
    suggestCancelText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    suggestSubmitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 18,
        paddingVertical: 11,
        borderRadius: 10,
        backgroundColor: '#1D4ED8',
    },
    suggestSubmitDisabled: { backgroundColor: '#94A3B8' },
    suggestSubmitText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    card: {
        flexGrow: 1,
        flexBasis: 320,
        minWidth: 280,
        maxWidth: '100%',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        shadowColor: '#0F172A',
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
        gap: 10,
    },
    cardHeaderBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    cardHeaderLeft: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        flexShrink: 1,
    },
    cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    iconCircle: {
        width: 38,
        height: 38,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardTitleWrap: { width: '100%', gap: 4 },
    productName: { fontWeight: '800', color: '#0F172A', lineHeight: 22 },
    catRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 },
    catPill: {
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    catPillText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    timePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FFF7ED',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    timePillText: { fontSize: 11, fontWeight: '700', color: '#C2410C' },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        flexShrink: 1,
        maxWidth: '100%',
    },
    statusBadgeText: { fontSize: 11, fontWeight: '700', flexShrink: 1 },
    descText: { color: '#475569', fontSize: 13, lineHeight: 19 },
    progressBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
        gap: 8,
    },
    progressLabelRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
    progressText: { fontSize: 13, color: '#475569', flexShrink: 1 },
    progressBold: { fontWeight: '800', color: '#0F172A' },
    pctText: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
    progressBar: { height: 8, borderRadius: 4, backgroundColor: '#E2E8F0' },
    cardFooter: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        paddingTop: 4,
    },
    footerHint: { fontSize: 12, color: '#64748B', flexGrow: 1, flexShrink: 1 },
    viewBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#1D4ED8',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 9,
        marginLeft: 'auto',
        flexShrink: 0,
    },
    viewBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
    stateCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    stateIconCircle: {
        width: 68,
        height: 68,
        borderRadius: 34,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    stateTitle: { fontWeight: '800', color: '#0F172A', textAlign: 'center' },
    stateSub: { color: '#64748B', fontSize: 13, textAlign: 'center', maxWidth: 400 },
    retryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#1D4ED8',
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 10,
        marginTop: 8,
    },
    retryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
    suggestionsCard: {
        backgroundColor: '#FFFBEB',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#FDE68A',
        gap: 12,
    },
    suggestionsHeader: { gap: 2 },
    suggestionsTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    suggestionsTitle: { fontSize: 16, fontWeight: '800', color: '#92400E' },
    suggestionsSub: { fontSize: 12, color: '#B45309' },
    suggestionRow: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 13,
        borderWidth: 1,
        borderColor: '#FDE68A',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    suggestionName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    suggestionCatPill: {
        backgroundColor: '#EFF6FF',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    suggestionCatText: { fontSize: 10, fontWeight: '800', color: '#1D4ED8' },
    suggestionMeta: { fontSize: 12, color: '#64748B', fontWeight: '600' },
    suggestionNote: { fontSize: 13, color: '#334155', marginTop: 2 },
    suggestionActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    launchBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#1E3A8A',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 9,
    },
    launchBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
    dismissBtn: {
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderRadius: 9,
    },
    dismissBtnText: { fontSize: 12, fontWeight: '700', color: '#475569' },
});
