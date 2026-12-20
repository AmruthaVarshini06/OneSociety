import React, { useState, useEffect } from 'react';
import {
    View,
    ScrollView,
    StyleSheet,
    Alert,
    TouchableOpacity,
    TextInput as RNTextInput,
    Modal,
    Platform,
    ActivityIndicator,
} from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../src/store/auth';
import {
    getGroupOrder,
    getMyDemand,
    upsertDemand,
    retractDemand,
    cancelGroupOrder,
} from '../../../src/services/group-orders';
import { getSocket } from '../../../src/services/socket';
import { formatLocaleNumber, translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';

const STATUS_META = {
    DEMAND_OPEN: { bg: '#DBEAFE', text: '#1D4ED8', label: 'Demand Open' },
    OFFERS_OPEN: { bg: '#F3E8FF', text: '#7E22CE', label: 'Awaiting Offers' },
    SUPPLIER_SELECTED: { bg: '#FFEDD5', text: '#C2410C', label: 'Supplier Selected' },
    GROUP_ORDER_OPEN: { bg: '#DBEAFE', text: '#1D4ED8', label: 'Order Open' },
    PAYMENT_WINDOW: { bg: '#FEF3C7', text: '#B45309', label: 'Payment Window' },
    DELIVERY_PENDING: { bg: '#CCFBF1', text: '#0F766E', label: 'Delivery Pending' },
    DELIVERED: { bg: '#DCFCE7', text: '#15803D', label: 'Delivered' },
    COMPLETED: { bg: '#DCFCE7', text: '#15803D', label: 'Completed' },
    CANCELLED: { bg: '#F1F5F9', text: '#64748B', label: 'Cancelled' },
    FAILED: { bg: '#FEE2E2', text: '#B91C1C', label: 'Failed' },
};

function timeLeft(closeAt, t) {
    const diff = new Date(closeAt).getTime() - Date.now();
    if (diff <= 0) return t('Demand window closed');
    const h = Math.floor(diff / 3_600_000);
    const m = Math.floor((diff % 3_600_000) / 60_000);
    if (h > 48) return t('{{days}} days left', { days: Math.floor(h / 24) });
    if (h > 0) return t('{{hours}}h {{mins}}m left', { hours: h, mins: m });
    return t('{{mins}}m left', { mins: m });
}

function formatPaise(paise) {
    return `₹${formatLocaleNumber((paise || 0) / 100, undefined, { minimumFractionDigits: 2 })}`;
}

export default function GroupOrderDetailScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const { user } = useAuthStore();
    const role = user?.role;
    const queryClient = useQueryClient();

    const [liveTotal, setLiveTotal] = useState(null);
    const [quantityInput, setQuantityInput] = useState('1');
    const [quantityError, setQuantityError] = useState('');
    const [feedback, setFeedback] = useState({ type: '', text: '' });
    const [cancelModalVisible, setCancelModalVisible] = useState(false);
    const [cancelReason, setCancelReason] = useState('');

    const { data: orderData, isLoading, isError, refetch } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const { data: myDemandData, refetch: refetchMyDemand } = useQuery({
        queryKey: ['my-demand', id],
        queryFn: () => getMyDemand(id),
        enabled: !!id && (role === 'resident' || role === 'president'),
    });

    useEffect(() => {
        if (myDemandData?.item) {
            setQuantityInput(String(myDemandData.item.quantityWanted));
        }
    }, [myDemandData]);

    useEffect(() => {
        const socket = getSocket();
        if (!socket) return;
        const handler = (payload) => {
            if (payload.groupOrderId === id) {
                setLiveTotal(payload.totalDemandedQuantity);
                queryClient.invalidateQueries({ queryKey: ['group-orders'] });
            }
        };
        socket.on('grouporder:demand_updated', handler);
        return () => {
            socket.off('grouporder:demand_updated', handler);
        };
    }, [id, queryClient]);

    const upsertMutation = useMutation({
        mutationFn: () => {
            const qty = parseInt(quantityInput, 10);
            if (!qty || qty < 1) throw new Error(t('Enter a valid quantity'));
            return upsertDemand(id, qty);
        },
        onSuccess: (result) => {
            setLiveTotal(result.totalDemandedQuantity);
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            refetchMyDemand();
            setFeedback({ type: 'success', text: t('Your demand has been recorded.') });
            if (Platform.OS !== 'web') Alert.alert(t('Done'), t('Your demand has been recorded.'));
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? err.message ?? t('Failed');
            setFeedback({ type: 'error', text: msg });
        },
    });

    const retractMutation = useMutation({
        mutationFn: () => retractDemand(id),
        onSuccess: (result) => {
            setLiveTotal(result.totalDemandedQuantity);
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            refetchMyDemand();
            setFeedback({ type: 'success', text: t('Your demand has been retracted.') });
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? t('Failed');
            setFeedback({ type: 'error', text: msg });
        },
    });

    const cancelMutation = useMutation({
        mutationFn: (reason) => cancelGroupOrder(id, reason),
        onSuccess: () => {
            setCancelModalVisible(false);
            setCancelReason('');
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['group-orders'] });
            setFeedback({ type: 'success', text: t('The demand window has been cancelled.') });
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? t('Failed');
            setFeedback({ type: 'error', text: msg });
        },
    });

    if (isLoading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#1E3A8A" />
                <Text style={styles.loadingText}>{t('Loading order…')}</Text>
            </View>
        );
    }

    if (isError || !orderData) {
        return (
            <View style={styles.center}>
                <View style={styles.errorCard}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={34} color="#DC2626" />
                    <Text style={styles.errorText}>{t('Failed to load order.')}</Text>
                    <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
                        <Text style={styles.retryBtnText}>{t('Retry')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    const { order } = orderData;
    const total = liveTotal ?? order.totalDemandedQuantity;
    const minQty = Math.max(1, order.minimumQuantity || 1);
    const progress = Math.min(total / minQty, 1);
    const pct = Math.round(progress * 100);
    const unitLabel = translateIfKnown(`unit.${order.unit}`, order.unit);
    const isDemandOpen = order.status === 'DEMAND_OPEN';
    const isDemandDeadlinePassed = Boolean(order.demandCloseAt && new Date(order.demandCloseAt).getTime() <= Date.now());
    const st = isDemandOpen && isDemandDeadlinePassed
        ? { bg: '#FEE2E2', text: '#B91C1C', label: 'Demand Closed' }
        : (STATUS_META[order.status] || { bg: '#F1F5F9', text: '#334155', label: order.status });
    const canInteract = isDemandOpen && !isDemandDeadlinePassed && (role === 'resident' || role === 'president');
    const myQty = myDemandData?.item?.quantityWanted ?? 0;

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.scroll}>
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.heroEyebrow}>
                                    {t('GROUP BUYING')} • <TranslatedText style={styles.heroEyebrow}>{order.productCategory}</TranslatedText>
                                </Text>
                                <TranslatedText style={styles.heroTitle}>{order.productName}</TranslatedText>
                                {order.description ? (
                                    <TranslatedText style={styles.heroSub}>{order.description}</TranslatedText>
                                ) : null}
                            </View>
                            <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                                <Text style={[styles.statusBadgeText, { color: st.text }]}>
                                    {t(st.label)}
                                </Text>
                            </View>
                        </View>

                        {isDemandOpen ? (
                            <View style={styles.timerPill}>
                                <MaterialCommunityIcons name="clock-outline" size={14} color="#FDE68A" />
                                <Text style={styles.timerText}>{timeLeft(order.demandCloseAt, t)}</Text>
                            </View>
                        ) : null}

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>
                                    {total} {unitLabel}
                                </Text>
                                <Text style={styles.kpiLbl}>{t('Total Pooled')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>
                                    {order.minimumQuantity} {unitLabel}
                                </Text>
                                <Text style={styles.kpiLbl}>{t('Minimum Target')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{pct}%</Text>
                                <Text style={styles.kpiLbl}>{t('Target Reached')}</Text>
                            </View>
                        </View>
                    </View>

                    {feedback.text ? (
                        <View
                            style={[
                                styles.feedbackBanner,
                                feedback.type === 'error' ? styles.feedbackErr : styles.feedbackOk,
                            ]}
                        >
                            <MaterialCommunityIcons
                                name={feedback.type === 'error' ? 'alert-circle-outline' : 'check-circle-outline'}
                                size={18}
                                color={feedback.type === 'error' ? '#DC2626' : '#15803D'}
                            />
                            <Text
                                style={[
                                    styles.feedbackText,
                                    { color: feedback.type === 'error' ? '#B91C1C' : '#15803D' },
                                ]}
                            >
                                {feedback.text}
                            </Text>
                        </View>
                    ) : null}

                    <View style={styles.card}>
                        <View style={styles.cardHeaderRow}>
                            <MaterialCommunityIcons name="chart-line" size={19} color="#1E3A8A" />
                            <Text style={styles.sectionTitle}>{t('Demand Progress')}</Text>
                            {progress >= 1 ? (
                                <View style={styles.metPill}>
                                    <MaterialCommunityIcons name="check-circle" size={13} color="#15803D" />
                                    <Text style={styles.metPillText}>{t('Minimum met!')}</Text>
                                </View>
                            ) : null}
                        </View>

                        <View style={styles.progressLabelRow}>
                            <Text style={styles.boldText}>
                                {total} {unitLabel}
                            </Text>
                            <Text style={styles.mutedText}>
                                {t('of {{min}} {{unit}} minimum', { min: order.minimumQuantity, unit: unitLabel })}
                            </Text>
                        </View>

                        <View style={styles.progressTrack}>
                            <View
                                style={[
                                    styles.progressFill,
                                    {
                                        width: `${Math.max(4, pct)}%`,
                                        backgroundColor: progress >= 1 ? '#16A34A' : '#1D4ED8',
                                    },
                                ]}
                            />
                        </View>

                        <Text style={[styles.pctText, { color: progress >= 1 ? '#15803D' : '#1D4ED8' }]}>
                            {t('{{pct}}% of minimum reached', { pct })}
                        </Text>

                        {(order.savingsPerUnitPaise || 0) > 0 ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#DCFCE7', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginTop: 8 }}>
                                <MaterialCommunityIcons name="tag-heart-outline" size={16} color="#15803D" />
                                <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#166534', flex: 1 }}>
                                    {`${t('Per-Flat Savings:')} ${formatPaise(order.savingsPerUnitPaise)} / ${unitLabel} (${order.savingsPercent || 0}% ${t('off individual price')} ${formatPaise(order.individualPricePaise)})`}
                                </Text>
                            </View>
                        ) : null}

                        {order.tiers && order.tiers.length > 0 ? (
                            <View style={styles.tierSection}>
                                <Text style={styles.tierTitle}>{t('Price Tiers')}</Text>
                                <View style={{ gap: 6 }}>
                                    {order.tiers.map((tier, i) => {
                                        const tierMin = Number(tier.minQuantity ?? tier.minQty ?? 0);
                                        const tierPrice = Number(tier.pricePerUnit ?? tier.pricePaise ?? 0);
                                        const active = total >= tierMin;
                                        return (
                                            <View key={i} style={[styles.tierRow, active && styles.tierActive]}>
                                                <Text style={active ? styles.tierActiveText : styles.tierText}>
                                                    {tierMin}+ {unitLabel}
                                                </Text>
                                                <Text style={active ? styles.tierActiveText : styles.tierText}>
                                                    {formatPaise(tierPrice)} / {unitLabel}
                                                </Text>
                                            </View>
                                        );
                                    })}
                                </View>
                            </View>
                        ) : null}
                    </View>

                    {canInteract ? (
                        <View style={styles.card}>
                            <View style={styles.cardHeaderRow}>
                                <MaterialCommunityIcons name="cart-plus" size={19} color="#1E3A8A" />
                                <Text style={styles.sectionTitle}>{t('My Demand')}</Text>
                            </View>

                            {myQty > 0 ? (
                                <View style={styles.myQtyBanner}>
                                    <Text style={styles.myQtyText}>
                                        {t('Current: {{qty}} {{unit}}', { qty: myQty, unit: unitLabel })}
                                    </Text>
                                </View>
                            ) : null}

                            <View style={styles.qtyBox}>
                                <Text style={styles.qtyLabel}>{t('Quantity ({{unit}})', { unit: unitLabel })}</Text>
                                <RNTextInput
                                    value={quantityInput}
                                    onChangeText={(v) => {
                                        setQuantityInput(v.replace(/[^0-9]/g, ''));
                                        setQuantityError('');
                                    }}
                                    keyboardType="number-pad"
                                    style={styles.qtyInput}
                                />
                            </View>
                            {quantityError ? <Text style={styles.qtyError}>{quantityError}</Text> : null}

                            <View style={styles.demandActions}>
                                <TouchableOpacity
                                    style={[styles.primaryBtn, { flex: 1 }]}
                                    activeOpacity={0.85}
                                    disabled={upsertMutation.isPending || retractMutation.isPending}
                                    onPress={() => {
                                        const qty = parseInt(quantityInput, 10);
                                        if (!qty || qty < 1) {
                                            setQuantityError(t('Enter a valid quantity'));
                                            return;
                                        }
                                        setQuantityError('');
                                        upsertMutation.mutate();
                                    }}
                                >
                                    <Text style={styles.primaryBtnText}>
                                        {myQty > 0 ? t('Update Demand') : t('Express Demand')}
                                    </Text>
                                </TouchableOpacity>

                                {myQty > 0 ? (
                                    <TouchableOpacity
                                        style={styles.dangerOutlineBtn}
                                        activeOpacity={0.85}
                                        disabled={upsertMutation.isPending || retractMutation.isPending}
                                        onPress={() => retractMutation.mutate()}
                                    >
                                        <Text style={styles.dangerOutlineText}>{t('Retract')}</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        </View>
                    ) : null}

                    <View style={styles.actionsStack}>
                        {(role === 'resident' || role === 'president') &&
                        ['GROUP_ORDER_OPEN', 'PAYMENT_WINDOW', 'DELIVERY_PENDING'].includes(order.status) ? (
                            <TouchableOpacity
                                style={styles.primaryBtn}
                                activeOpacity={0.85}
                                onPress={() => router.push(`/(app)/group-orders/payment?id=${order._id}`)}
                            >
                                <MaterialCommunityIcons name="credit-card-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>
                                    {order.status === 'PAYMENT_WINDOW'
                                        ? t('Pay Now via Escrow')
                                        : t('View My Commitment')}
                                </Text>
                            </TouchableOpacity>
                        ) : null}

                        {role === 'president' && isDemandOpen ? (
                            <TouchableOpacity
                                style={styles.dangerOutlineBtn}
                                activeOpacity={0.85}
                                onPress={() => setCancelModalVisible(true)}
                            >
                                <MaterialCommunityIcons name="close-circle-outline" size={18} color="#DC2626" />
                                <Text style={styles.dangerOutlineText}>{t('Cancel Demand Window')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {role === 'president' && order.status === 'OFFERS_OPEN' ? (
                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: '#7E22CE' }]}
                                activeOpacity={0.85}
                                onPress={() => router.push(`/(app)/group-orders/offers/list?orderId=${order._id}`)}
                            >
                                <MaterialCommunityIcons name="gavel" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('View Supplier Offers')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {role === 'supplier' && order.status === 'OFFERS_OPEN' ? (
                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: '#7E22CE' }]}
                                activeOpacity={0.85}
                                onPress={() => router.push(`/(app)/group-orders/offers/submit?orderId=${order._id}`)}
                            >
                                <MaterialCommunityIcons name="tag-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('Submit / Update Offer')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {role === 'supplier' &&
                        ['OFFERS_OPEN', 'SUPPLIER_SELECTED', 'GROUP_ORDER_OPEN'].includes(order.status) ? (
                            <TouchableOpacity
                                style={styles.secondaryBtn}
                                activeOpacity={0.85}
                                onPress={() => router.push(`/(app)/group-orders/offers/mine?orderId=${order._id}`)}
                            >
                                <MaterialCommunityIcons name="eye-outline" size={18} color="#1E3A8A" />
                                <Text style={styles.secondaryBtnText}>{t('View My Offer')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {role === 'president' &&
                        [
                            'SUPPLIER_SELECTED',
                            'GROUP_ORDER_OPEN',
                            'PAYMENT_WINDOW',
                            'DELIVERY_PENDING',
                            'DELIVERED',
                            'COMPLETED',
                            'FAILED',
                        ].includes(order.status) ? (
                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: '#15803D' }]}
                                activeOpacity={0.85}
                                onPress={() => router.push(`/(app)/group-orders/commitments?id=${order._id}`)}
                            >
                                <MaterialCommunityIcons name="shield-check-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('Manage Commitments & Escrow')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {(role === 'supplier' || role === 'president') && order.status === 'DELIVERY_PENDING' ? (
                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: '#15803D' }]}
                                activeOpacity={0.85}
                                onPress={() => router.push(`/(app)/group-orders/dispatch?id=${order._id}`)}
                            >
                                <MaterialCommunityIcons name="truck-fast-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('Dispatch Order & Generate Passes')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {(role === 'resident' || role === 'president') &&
                        ['DISPATCHED', 'DELIVERING', 'DELIVERED'].includes(order.status) ? (
                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: '#0284C7' }]}
                                activeOpacity={0.85}
                                onPress={() => router.push(`/(app)/group-orders/pickup?id=${order._id}`)}
                            >
                                <MaterialCommunityIcons name="qrcode-scan" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('View Delivery Pass & QR')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {role === 'guard' ? (
                            <TouchableOpacity
                                style={styles.primaryBtn}
                                activeOpacity={0.85}
                                onPress={() =>
                                    router.push({
                                        pathname: '/(app)/guard/deliveries',
                                        params: { from: `/(app)/group-orders/${order._id}` },
                                    })
                                }
                            >
                                <MaterialCommunityIcons name="shield-account-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('Gate Deliveries & Pickups')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {(role === 'resident' || role === 'president') &&
                        ['DELIVERED', 'COMPLETED'].includes(order.status) ? (
                            <View style={{ gap: 10 }}>
                                <TouchableOpacity
                                    style={[styles.primaryBtn, { backgroundColor: '#D97706' }]}
                                    activeOpacity={0.85}
                                    onPress={() => router.push(`/(app)/group-orders/rate?id=${order._id}`)}
                                >
                                    <MaterialCommunityIcons name="star-outline" size={18} color="#FFFFFF" />
                                    <Text style={styles.primaryBtnText}>{t('Rate Product & Supplier')}</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.dangerOutlineBtn}
                                    activeOpacity={0.85}
                                    onPress={() => router.push(`/(app)/group-orders/issue?id=${order._id}`)}
                                >
                                    <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#DC2626" />
                                    <Text style={styles.dangerOutlineText}>{t('Report Delivery Issue (24h)')}</Text>
                                </TouchableOpacity>
                            </View>
                        ) : null}

                        {role === 'supplier' && ['DELIVERED', 'COMPLETED'].includes(order.status) ? (
                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: '#7E22CE' }]}
                                activeOpacity={0.85}
                                onPress={() => router.push(`/(app)/group-orders/supplier-issues?id=${order._id}`)}
                            >
                                <MaterialCommunityIcons name="clipboard-alert-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('Review Resident Issues')}</Text>
                            </TouchableOpacity>
                        ) : null}

                        {role === 'president' && ['DELIVERED', 'COMPLETED'].includes(order.status) ? (
                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: '#15803D' }]}
                                activeOpacity={0.85}
                                onPress={() => router.push(`/(app)/group-orders/settlement?id=${order._id}`)}
                            >
                                <MaterialCommunityIcons name="cash-check" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('Review Disputes & Settle Escrow')}</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </View>
            </ScrollView>

            <Modal
                visible={cancelModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setCancelModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>{t('Cancel Order')}</Text>
                        <Text style={styles.modalSub}>{t('Enter a reason for cancellation:')}</Text>
                        <RNTextInput
                            value={cancelReason}
                            onChangeText={setCancelReason}
                            placeholder={t('e.g. Insufficient demand')}
                            placeholderTextColor="#94A3B8"
                            multiline
                            numberOfLines={3}
                            style={styles.modalInput}
                        />
                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setCancelModalVisible(false)}
                            >
                                <Text style={styles.modalCancelText}>{t('Close')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalConfirmBtn, cancelMutation.isPending && { opacity: 0.7 }]}
                                disabled={cancelMutation.isPending}
                                onPress={() => {
                                    if (cancelReason.trim()) cancelMutation.mutate(cancelReason.trim());
                                }}
                            >
                                <Text style={styles.modalConfirmText}>{t('Confirm Cancel')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F1F5F9' },
    loadingText: { marginTop: 12, color: '#64748B', fontWeight: '600' },
    errorCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    errorText: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
    retryBtn: { backgroundColor: '#1E3A8A', paddingHorizontal: 18, paddingVertical: 9, borderRadius: 10 },
    retryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        gap: 14,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 1 },
    heroTitle: { fontSize: 23, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 4, lineHeight: 19 },
    statusBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
    statusBadgeText: { fontSize: 12, fontWeight: '800' },
    timerPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
        backgroundColor: 'rgba(255,255,255,0.14)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    timerText: { fontSize: 12, fontWeight: '700', color: '#FDE68A' },

    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flex: 1,
        minWidth: 110,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    kpiVal: { fontSize: 18, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11, fontWeight: '600', color: '#DBEAFE', marginTop: 2 },

    feedbackBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
    },
    feedbackOk: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
    feedbackErr: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    feedbackText: { flex: 1, fontSize: 13, fontWeight: '700' },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', flex: 1 },
    metPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 999,
    },
    metPillText: { fontSize: 11, fontWeight: '800', color: '#15803D' },

    progressLabelRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 },
    boldText: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    mutedText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
    progressTrack: {
        height: 10,
        borderRadius: 999,
        backgroundColor: '#E2E8F0',
        overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 999 },
    pctText: { fontWeight: '700', fontSize: 12 },

    tierSection: { marginTop: 4, gap: 8 },
    tierTitle: { fontSize: 13, fontWeight: '800', color: '#334155' },
    tierRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    tierActive: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
    tierText: { fontSize: 13, fontWeight: '600', color: '#475569' },
    tierActiveText: { fontSize: 13, fontWeight: '800', color: '#15803D' },

    myQtyBanner: {
        backgroundColor: '#EFF6FF',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    myQtyText: { fontSize: 13, fontWeight: '700', color: '#1D4ED8' },
    qtyBox: { gap: 6 },
    qtyLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
    qtyInput: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 11,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15,
        fontWeight: '700',
        color: '#0F172A',
    },
    qtyError: { color: '#DC2626', fontSize: 12, fontWeight: '600' },
    demandActions: { flexDirection: 'row', gap: 10 },

    actionsStack: { gap: 10 },
    primaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 13,
        paddingHorizontal: 16,
    },
    primaryBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
    secondaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    secondaryBtnText: { fontSize: 14, fontWeight: '800', color: '#1E3A8A' },
    dangerOutlineBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    dangerOutlineText: { fontSize: 14, fontWeight: '800', color: '#DC2626' },

    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.55)',
        justifyContent: 'center',
        padding: 16,
    },
    modalCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 20,
        maxWidth: 460,
        width: '100%',
        alignSelf: 'center',
        gap: 10,
    },
    modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    modalSub: { fontSize: 13, color: '#64748B' },
    modalInput: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        padding: 12,
        minHeight: 80,
        textAlignVertical: 'top',
        fontSize: 14,
        color: '#0F172A',
    },
    modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
    modalCancelBtn: { backgroundColor: '#F1F5F9', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
    modalCancelText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    modalConfirmBtn: { backgroundColor: '#DC2626', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
    modalConfirmText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
