import React, { useState } from 'react';
import { View, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { Text, Chip, Card, ActivityIndicator, ProgressBar, Button, } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useAuthStore } from '../../../src/store/auth';
import { listGroupOrders } from '../../../src/services/group-orders';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';
import { translateIfKnown } from '../../../src/i18n';
const STATUS_FILTERS = [
    'DEMAND_OPEN',
    'OFFERS_OPEN',
    'SUPPLIER_SELECTED',
    'GROUP_ORDER_OPEN',
    'PAYMENT_WINDOW',
    'DELIVERY_PENDING',
    'DISPATCHED',
    'DELIVERING',
    'DELIVERED',
    'COMPLETED',
    'CANCELLED',
    'FAILED',
    'ALL',
];
const STATUS_COLORS = {
    DEMAND_OPEN: '#1565C0',
    OFFERS_OPEN: '#7B1FA2',
    SUPPLIER_SELECTED: '#E65100',
    GROUP_ORDER_OPEN: '#1B5E20',
    PAYMENT_WINDOW: '#F57F17',
    DELIVERY_PENDING: '#00695C',
    DISPATCHED: '#0277BD',
    DELIVERING: '#00838F',
    DELIVERED: '#2E7D32',
    COMPLETED: '#4CAF50',
    CANCELLED: '#9E9E9E',
    FAILED: '#F44336',
};
const STATUS_LABELS = {
    DEMAND_OPEN: 'Demand Open',
    OFFERS_OPEN: 'Awaiting Offers',
    SUPPLIER_SELECTED: 'Supplier Selected',
    GROUP_ORDER_OPEN: 'Order Open',
    PAYMENT_WINDOW: 'Payment Window',
    DELIVERY_PENDING: 'Delivery Pending',
    DISPATCHED: 'Dispatched',
    DELIVERING: 'Out for Delivery',
    DELIVERED: 'Delivered',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
    FAILED: 'Failed',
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
function OrderCard({ order }) {
    const { t } = useTranslation();
    const color = STATUS_COLORS[order.status] ?? '#9E9E9E';
    const label = STATUS_LABELS[order.status] ? t(STATUS_LABELS[order.status]) : order.status;
    const progress = Math.min(order.totalDemandedQuantity / order.minimumQuantity, 1);
    const pct = Math.round(progress * 100);
    return (<Card style={styles.card} mode="elevated" onPress={() => router.push(`/(app)/group-orders/${order._id}`)}>
      <Card.Content>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleWrap}>
            <TranslatedText variant="titleMedium" style={styles.productName} numberOfLines={1}>
              {order.productName}
            </TranslatedText>
            <TranslatedText variant="bodySmall" style={styles.category}>
              {order.productCategory}
            </TranslatedText>
          </View>
          <Chip compact style={[styles.statusChip, { backgroundColor: color }]} textStyle={styles.statusChipText}>
            {label}
          </Chip>
        </View>

        
        <View style={styles.progressSection}>
          <View style={styles.progressLabelRow}>
            <Text variant="bodySmall" style={styles.progressLabel}>
              {order.totalDemandedQuantity} / {order.minimumQuantity} {translateIfKnown(`unit.${order.unit}`, order.unit)}
            </Text>
            <Text variant="bodySmall" style={[styles.progressLabel, { color }]}>
              {pct}%
            </Text>
          </View>
          <ProgressBar progress={progress} color={progress >= 1 ? '#4CAF50' : color} style={styles.progressBar}/>
        </View>

        {order.status === 'DEMAND_OPEN' && (<Text variant="bodySmall" style={styles.deadline}>
            ⏱ {timeLeft(order.demandCloseAt, t)}
          </Text>)}
      </Card.Content>
    </Card>);
}
export default function GroupOrdersListScreen() {
    const { t } = useTranslation();
    const { user } = useAuthStore();
    const role = user?.role;
    const [activeFilter, setActiveFilter] = useState('DEMAND_OPEN');
    const { data, isLoading, isError, refetch, isFetching } = useQuery({
        queryKey: ['group-orders', activeFilter],
        queryFn: () => listGroupOrders(activeFilter !== 'ALL' ? { status: activeFilter } : undefined),
        refetchInterval: 30_000,
    });
    const renderEmpty = () => {
        if (isLoading)
            return null;
        return (<View style={styles.center}>
        <Text style={styles.emptyText}>{t('No group orders found')}</Text>
      </View>);
    };
    return (<SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.intro}>
        <Text style={styles.introTitle}>{t('Join a community bulk buy')}</Text>
        <Text style={styles.introText}>
          {t('Choose an open demand window to add your quantity. Live totals, minimum quantities and closing deadlines help residents decide together.')}
        </Text>
      </View>

      <FlatList horizontal data={STATUS_FILTERS} keyExtractor={(i) => i} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterList} renderItem={({ item }) => (<Chip selected={activeFilter === item} onPress={() => setActiveFilter(item)} compact style={styles.filterChip}>
            {item === 'ALL' ? t('All') : (STATUS_LABELS[item] ? t(STATUS_LABELS[item]) : item)}
          </Chip>)}/>

      
      {role === 'president' && (<View style={styles.addRow}>
          <Button mode="contained" compact onPress={() => router.push('/(app)/group-orders/create')} icon="plus">
            {t('Open Demand Window')}
          </Button>
        </View>)}

      {isLoading && (<View style={styles.center}>
          <ActivityIndicator size="large"/>
          <Text style={styles.loadingText}>{t('Loading orders…')}</Text>
        </View>)}

      {isError && !isLoading && (<View style={styles.center}>
          <Text style={styles.errorText}>{t('Failed to load. Pull to retry.')}</Text>
        </View>)}

      {!isLoading && !isError && (<FlatList data={data?.orders ?? []} keyExtractor={(i) => i._id} renderItem={({ item }) => <OrderCard order={item}/>} contentContainerStyle={styles.list} ListEmptyComponent={renderEmpty} refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch}/>}/>)}
    </SafeAreaView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    intro: { marginHorizontal: 16, marginTop: 12, padding: 14, borderRadius: 12, backgroundColor: '#E8F1FF', borderWidth: 1, borderColor: '#BFDBFE' },
    introTitle: { fontWeight: '800', color: '#1E3A8A', fontSize: 15 },
    introText: { color: '#334155', fontSize: 12, lineHeight: 18, marginTop: 4 },
    filterList: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
    filterChip: { marginRight: 4 },
    addRow: { paddingHorizontal: 16, paddingBottom: 8, alignItems: 'flex-end' },
    list: { padding: 16, gap: 10 },
    card: { borderRadius: 10, backgroundColor: '#fff' },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
    cardTitleWrap: { flex: 1, marginRight: 8 },
    productName: { fontWeight: '700', color: '#212121' },
    category: { color: '#757575', marginTop: 2 },
    statusChip: { borderRadius: 10 },
    statusChipText: { color: '#fff', fontSize: 11, fontWeight: '700' },
    progressSection: { marginBottom: 6 },
    progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
    progressLabel: { color: '#757575', fontSize: 12 },
    progressBar: { height: 6, borderRadius: 3 },
    deadline: { color: '#E65100', marginTop: 4 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    emptyText: { color: '#9E9E9E', textAlign: 'center' },
    errorText: { color: '#F44336', textAlign: 'center' },
    loadingText: { marginTop: 12, color: '#757575' },
});
