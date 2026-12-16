import React from 'react';
import {
    View,
    ScrollView,
    StyleSheet,
    Alert,
    TouchableOpacity,
    Platform,
    RefreshControl,
} from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { listOffers, selectOffer } from '../../../../src/services/offers';
import { getGroupOrder } from '../../../../src/services/group-orders';

function formatPaise(p) {
    const num = Number(p);
    if (!Number.isFinite(num)) return '₹0';
    return `₹${(num / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

const STATUS_STYLE = {
    PENDING: { bg: '#FEF3C7', text: '#B45309', label: 'Pending' },
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D', label: 'Selected' },
    REJECTED: { bg: '#F1F5F9', text: '#64748B', label: 'Not Selected' },
};

function getApplicableTier(offer, totalDemand) {
    const sorted = [...(offer.tiers || [])].sort((a, b) => a.minQuantity - b.minQuantity);
    return sorted.filter((tier) => totalDemand >= tier.minQuantity).at(-1) || sorted[0] || null;
}

function getEffectiveRate(offer, totalDemand) {
    const tier = getApplicableTier(offer, totalDemand);
    return tier ? Number(tier.pricePerUnit) : Infinity;
}

function OfferCard({ offer, unit, totalDemand, canSelect, onSelect, selecting, isBest }) {
    const { t } = useTranslation();
    const supplier = typeof offer.supplierId === 'object' ? offer.supplierId : null;
    const st = STATUS_STYLE[offer.status] ?? { bg: '#F1F5F9', text: '#64748B', label: offer.status };
    const activeTier = getApplicableTier(offer, totalDemand);

    return (
        <View style={[styles.card, offer.status === 'ACCEPTED' && styles.acceptedCard]}>
            <View style={styles.cardHeader}>
                <View style={styles.supplierIdentity}>
                    <View style={styles.supplierAvatar}>
                        <MaterialCommunityIcons name="storefront-outline" size={20} color="#1D4ED8" />
                    </View>
                    <View style={styles.flex1}>
                        <Text style={styles.businessName} numberOfLines={1}>
                            {supplier?.businessName ?? t('Supplier')}
                        </Text>
                        <Text style={styles.mutedText} numberOfLines={1}>
                            {supplier?.contactName || '—'} • {supplier?.contactPhone || '—'}
                        </Text>
                    </View>
                </View>

                <View style={styles.badgesCol}>
                    {isBest && offer.status === 'PENDING' ? (
                        <View style={styles.bestBadge}>
                            <MaterialCommunityIcons name="star" size={12} color="#15803D" />
                            <Text style={styles.bestBadgeText}>{t('Best Rate')}</Text>
                        </View>
                    ) : null}
                    <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                        <Text style={[styles.statusBadgeText, { color: st.text }]}>{t(st.label)}</Text>
                    </View>
                </View>
            </View>

            {activeTier ? (
                <View style={styles.highlightBox}>
                    <View>
                        <Text style={styles.highlightLabel}>
                            {t('Rate at {{totalDemand}} {{unit}}', { totalDemand, unit })}
                        </Text>
                        <Text style={styles.highlightSub}>
                            {t('Tier {{min}}+ {{unit}} applied', { min: activeTier.minQuantity, unit })}
                        </Text>
                    </View>
                    <Text style={styles.highlightPrice}>
                        {formatPaise(activeTier.pricePerUnit)}
                        <Text style={styles.highlightUnit}> / {unit}</Text>
                    </Text>
                </View>
            ) : null}

            <View style={styles.tiersBox}>
                <Text style={styles.tierHeading}>{t('All Price Tiers')}</Text>
                {(offer.tiers || []).map((tier, i) => {
                    const isActive = tier === activeTier;
                    return (
                        <View key={i} style={[styles.tierRow, isActive && styles.tierActive]}>
                            <Text style={isActive ? styles.tierTextActive : styles.tierText}>
                                {tier.minQuantity}+ {unit}
                            </Text>
                            <Text style={isActive ? styles.tierTextActive : styles.tierText}>
                                {formatPaise(tier.pricePerUnit)} / {unit}
                            </Text>
                        </View>
                    );
                })}
            </View>

            <View style={styles.metaRow}>
                <View style={styles.deliveryPill}>
                    <MaterialCommunityIcons name="truck-fast-outline" size={14} color="#1D4ED8" />
                    <Text style={styles.deliveryText}>
                        {offer.deliveryDays === 1
                            ? t('{{days}} day delivery', { days: offer.deliveryDays })
                            : t('{{days}} days delivery', { days: offer.deliveryDays })}
                    </Text>
                </View>
                {supplier?.gstVerified ? (
                    <View style={styles.gstPill}>
                        <MaterialCommunityIcons name="shield-check-outline" size={14} color="#15803D" />
                        <Text style={styles.gstPillText}>{t('GST Verified')}</Text>
                    </View>
                ) : null}
            </View>

            {!!offer.note ? (
                <View style={styles.noteBox}>
                    <MaterialCommunityIcons name="message-text-outline" size={14} color="#64748B" />
                    <Text style={styles.noteText} numberOfLines={2}>
                        {offer.note}
                    </Text>
                </View>
            ) : null}

            {canSelect && offer.status === 'PENDING' ? (
                <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={selecting}
                    style={[styles.selectBtn, selecting && { opacity: 0.7 }]}
                    onPress={onSelect}
                >
                    <MaterialCommunityIcons name="check-decagram-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.selectBtnText}>{t('Select This Supplier')}</Text>
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

export default function OffersListScreen() {
    const { t } = useTranslation();
    const { orderId } = useLocalSearchParams();
    const queryClient = useQueryClient();

    const { data: orderData } = useQuery({
        queryKey: ['group-order', orderId],
        queryFn: () => getGroupOrder(orderId),
        enabled: !!orderId,
    });

    const { data, isLoading, isError, refetch, isFetching } = useQuery({
        queryKey: ['offers', orderId],
        queryFn: () => listOffers(orderId),
        enabled: !!orderId,
    });

    const selectMutation = useMutation({
        mutationFn: (offerId) => selectOffer(orderId, offerId),
        onSuccess: (result) => {
            queryClient.invalidateQueries({ queryKey: ['offers', orderId] });
            queryClient.invalidateQueries({ queryKey: ['group-order', orderId] });
            queryClient.invalidateQueries({ queryKey: ['group-orders'] });
            if (Platform.OS !== 'web') Alert.alert(t('Supplier Selected'), result.message);
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? err?.response?.data?.error ?? t('Failed to select supplier.');
            if (Platform.OS === 'web') window.alert(msg);
            else Alert.alert(t('Error'), msg);
        },
    });

    const handleSelect = (offer) => {
        if (Platform.OS === 'web') {
            selectMutation.mutate(offer._id);
            return;
        }
        const supplier = typeof offer.supplierId === 'object' ? offer.supplierId : null;
        Alert.alert(
            t('Confirm Selection'),
            t('Select {{name}} for this order? All other offers will be rejected.', {
                name: supplier?.businessName ?? t('this supplier'),
            }),
            [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Select'), onPress: () => selectMutation.mutate(offer._id) },
            ]
        );
    };

    const order = orderData?.order;
    const unit = order?.unit ?? 'unit';
    const totalDemand = order?.totalDemandedQuantity ?? 0;
    const canSelect = order?.status === 'OFFERS_OPEN';
    const offers = data?.offers ?? [];
    const sorted = [...offers].sort(
        (a, b) => getEffectiveRate(a, totalDemand) - getEffectiveRate(b, totalDemand)
    );
    const bestRate = sorted.length > 0 ? getEffectiveRate(sorted[0], totalDemand) : Infinity;

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={
                    <RefreshControl
                        refreshing={isFetching && !isLoading}
                        onRefresh={refetch}
                        colors={['#1D4ED8']}
                    />
                }
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroTextCol}>
                                <Text style={styles.heroEyebrow}>
                                    {t('BULK ORDERS • SUPPLIER BIDS')}
                                </Text>
                                <Text style={styles.heroTitle}>
                                    {order?.productName || t('Supplier Offers')}
                                </Text>
                                <Text style={styles.heroSub}>
                                    {t('Compare wholesale rate tiers, delivery lead times, and select the best partner.')}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.refreshBtn}
                                activeOpacity={0.8}
                                onPress={() => refetch()}
                                disabled={isFetching}
                            >
                                <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiValue}>{offers.length}</Text>
                                <Text style={styles.kpiLabel}>{t('Offers Received')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiValue}>
                                    {totalDemand} {unit}
                                </Text>
                                <Text style={styles.kpiLabel}>{t('Pooled Demand')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiValue}>
                                    {Number.isFinite(bestRate) ? formatPaise(bestRate) : '—'}
                                </Text>
                                <Text style={styles.kpiLabel}>{t('Lowest Rate')}</Text>
                            </View>
                        </View>
                    </View>

                    {isLoading ? (
                        <View style={styles.stateCard}>
                            <ActivityIndicator size="large" color="#1D4ED8" />
                            <Text style={styles.stateSub}>{t('Loading supplier offers...')}</Text>
                        </View>
                    ) : isError ? (
                        <View style={styles.stateCard}>
                            <View style={[styles.stateIconWrap, { backgroundColor: '#FEE2E2' }]}>
                                <MaterialCommunityIcons name="alert-circle-outline" size={30} color="#DC2626" />
                            </View>
                            <Text style={styles.stateTitle}>{t('Failed to Load Offers')}</Text>
                            <Text style={styles.stateSub}>
                                {t('Please check your connection and try again.')}
                            </Text>
                            <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
                                <Text style={styles.retryBtnText}>{t('Retry')}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : sorted.length === 0 ? (
                        <View style={styles.stateCard}>
                            <View style={[styles.stateIconWrap, { backgroundColor: '#EFF6FF' }]}>
                                <MaterialCommunityIcons name="tag-multiple-outline" size={30} color="#1D4ED8" />
                            </View>
                            <Text style={styles.stateTitle}>{t('No Offers Submitted Yet')}</Text>
                            <Text style={styles.stateSub}>
                                {t('Onboarded suppliers can submit tiered wholesale quotes while offers are open.')}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.cardsGrid}>
                            {sorted.map((offer) => (
                                <OfferCard
                                    key={offer._id}
                                    offer={offer}
                                    unit={unit}
                                    totalDemand={totalDemand}
                                    canSelect={canSelect}
                                    isBest={getEffectiveRate(offer, totalDemand) === bestRate}
                                    selecting={selectMutation.isPending}
                                    onSelect={() => handleSelect(offer)}
                                />
                            ))}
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

    heroCard: {
        backgroundColor: '#1D4ED8',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroTextCol: { flex: 1 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1 },
    heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 4, lineHeight: 19 },
    refreshBtn: {
        width: 38,
        height: 38,
        borderRadius: 11,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flexGrow: 1,
        flexBasis: 130,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 11,
        paddingHorizontal: 14,
    },
    kpiValue: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    kpiLabel: { fontSize: 12, color: '#DBEAFE', fontWeight: '600', marginTop: 2 },

    stateCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 36,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    stateIconWrap: { width: 58, height: 58, borderRadius: 29, justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
    stateTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    stateSub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 360 },
    retryBtn: { backgroundColor: '#1D4ED8', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10, marginTop: 6 },
    retryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },

    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    card: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 360,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    acceptedCard: { borderColor: '#16A34A', borderWidth: 2 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    supplierIdentity: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    supplierAvatar: {
        width: 40,
        height: 40,
        borderRadius: 11,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    flex1: { flex: 1 },
    businessName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    mutedText: { fontSize: 12, color: '#64748B', marginTop: 2 },
    badgesCol: { alignItems: 'flex-end', gap: 5 },
    bestBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    bestBadgeText: { fontSize: 10, fontWeight: '800', color: '#15803D' },
    statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },

    highlightBox: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#EFF6FF',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    highlightLabel: { fontSize: 12, fontWeight: '800', color: '#1E40AF' },
    highlightSub: { fontSize: 11, color: '#3B82F6', marginTop: 2 },
    highlightPrice: { fontSize: 20, fontWeight: '900', color: '#1D4ED8' },
    highlightUnit: { fontSize: 12, fontWeight: '700', color: '#1E40AF' },

    tiersBox: { gap: 5 },
    tierHeading: { fontSize: 11, fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: 0.4 },
    tierRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: '#F8FAFC',
    },
    tierActive: { backgroundColor: '#DCFCE7' },
    tierText: { fontSize: 12, color: '#475569', fontWeight: '600' },
    tierTextActive: { fontSize: 12, fontWeight: '800', color: '#15803D' },

    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    deliveryPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    deliveryText: { fontSize: 12, fontWeight: '700', color: '#1E40AF' },
    gstPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    gstPillText: { fontSize: 12, fontWeight: '700', color: '#15803D' },

    noteBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 7,
        backgroundColor: '#F8FAFC',
        padding: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    noteText: { flex: 1, fontSize: 12, color: '#475569', lineHeight: 17 },

    selectBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#16A34A',
        borderRadius: 11,
        paddingVertical: 12,
        marginTop: 'auto',
    },
    selectBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
