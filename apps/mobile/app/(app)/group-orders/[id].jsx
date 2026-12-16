import React, { useState, useEffect } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity, } from 'react-native';
import { Text, Button, ActivityIndicator, TextInput, Dialog, Portal, } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../src/store/auth';
import { getGroupOrder, getMyDemand, upsertDemand, retractDemand, cancelGroupOrder, } from '../../../src/services/group-orders';
import { getSocket } from '../../../src/services/socket';

const DEAL_STEPS = [
    { key: 'DEMAND', label: 'Demand' },
    { key: 'OFFERS', label: 'Supplier Bids' },
    { key: 'PAYMENT', label: 'Escrow Pay' },
    { key: 'DELIVERY', label: 'Delivery' },
    { key: 'DONE', label: 'Completed' },
];

function getStepIndex(status) {
    if (status === 'DEMAND_OPEN')
        return 0;
    if (status === 'OFFERS_OPEN' || status === 'SUPPLIER_SELECTED')
        return 1;
    if (status === 'GROUP_ORDER_OPEN' || status === 'PAYMENT_WINDOW')
        return 2;
    if (status === 'DELIVERY_PENDING' || status === 'DISPATCHED' || status === 'DELIVERING' || status === 'DELIVERED')
        return 3;
    if (status === 'COMPLETED')
        return 4;
    return 0;
}

const STATUS_META = {
    DEMAND_OPEN: { color: '#1D4ED8', bg: '#DBEAFE', label: 'Demand Open', icon: 'hand-front-right-outline', guide: 'Neighbours are pooling their quantities. Add your demand before the timer ends.' },
    OFFERS_OPEN: { color: '#7C3AED', bg: '#EDE9FE', label: 'Awaiting Offers', icon: 'storefront-outline', guide: 'Demand pooling is complete. Verified suppliers are bidding and the President will select the best offer.' },
    SUPPLIER_SELECTED: { color: '#C2410C', bg: '#FFEDD5', label: 'Supplier Selected', icon: 'check-decagram-outline', guide: 'A winning supplier has been chosen. The President will open the group order and payment window shortly.' },
    GROUP_ORDER_OPEN: { color: '#15803D', bg: '#DCFCE7', label: 'Order Open', icon: 'cart-check', guide: 'Bulk order is open. Review your commitment details before payment begins.' },
    PAYMENT_WINDOW: { color: '#B45309', bg: '#FEF3C7', label: 'Payment Window', icon: 'credit-card-clock-outline', guide: 'Pay your share into society escrow before the deadline to confirm your order.' },
    DELIVERY_PENDING: { color: '#0F766E', bg: '#CCFBF1', label: 'Delivery Pending', icon: 'truck-delivery-outline', guide: 'Payments are locked. The supplier is preparing bulk dispatch to the society gate.' },
    DISPATCHED: { color: '#0369A1', bg: '#E0F2FE', label: 'Dispatched', icon: 'truck-fast-outline', guide: 'Bulk shipment is on the way! Keep your Delivery Pass QR ready for pickup.' },
    DELIVERING: { color: '#0369A1', bg: '#E0F2FE', label: 'Delivering', icon: 'truck-fast-outline', guide: 'Delivery is in progress at the society. Use your Delivery Pass QR at handover.' },
    DELIVERED: { color: '#15803D', bg: '#DCFCE7', label: 'Delivered', icon: 'package-variant-closed-check', guide: 'Order delivered! Rate the supplier or report any issue within 24 hours.' },
    COMPLETED: { color: '#166534', bg: '#DCFCE7', label: 'Completed', icon: 'check-circle-outline', guide: 'This group order is completed and settled.' },
    CANCELLED: { color: '#475569', bg: '#F1F5F9', label: 'Cancelled', icon: 'close-circle-outline', guide: 'This group order was cancelled.' },
    FAILED: { color: '#DC2626', bg: '#FEE2E2', label: 'Failed', icon: 'alert-circle-outline', guide: 'This group order could not be fulfilled.' },
};

function timeLeft(closeAt, t) {
    const diff = new Date(closeAt).getTime() - Date.now();
    if (diff <= 0)
        return t('Demand window closed');
    const h = Math.floor(diff / 3_600_000);
    const m = Math.floor((diff % 3_600_000) / 60_000);
    if (h > 48)
        return t('{{days}} days left', { days: Math.floor(h / 24) });
    if (h > 0)
        return t('{{hours}}h {{mins}}m left', { hours: h, mins: m });
    return t('{{mins}}m left', { mins: m });
}

function formatPaise(paise) {
    const num = Number(paise);
    if (!Number.isFinite(num))
        return '₹0';
    return `₹${(num / 100).toLocaleString('en-IN', { minimumFractionDigits: num % 100 === 0 ? 0 : 2 })}`;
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
    const [feedbackMsg, setFeedbackMsg] = useState('');
    const [cancelDialogVisible, setCancelDialogVisible] = useState(false);
    const [cancelReason, setCancelReason] = useState('');

    const { data: orderData, isLoading, isError, refetch } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const { data: myDemandData, refetch: refetchMyDemand } = useQuery({
        queryKey: ['my-demand', id],
        queryFn: () => getMyDemand(id),
        enabled: !!id && role === 'resident',
    });

    useEffect(() => {
        if (myDemandData?.item) {
            setQuantityInput(String(myDemandData.item.quantityWanted));
        }
    }, [myDemandData]);

    useEffect(() => {
        const socket = getSocket();
        if (!socket)
            return;
        const handler = (payload) => {
            if (payload.groupOrderId === id) {
                setLiveTotal(payload.totalDemandedQuantity);
                queryClient.invalidateQueries({ queryKey: ['group-orders'] });
            }
        };
        socket.on('grouporder:demand_updated', handler);
        return () => { socket.off('grouporder:demand_updated', handler); };
    }, [id, queryClient]);

    const upsertMutation = useMutation({
        mutationFn: () => {
            const qty = parseInt(quantityInput, 10);
            if (!qty || qty < 1)
                throw new Error(t('Enter a valid quantity'));
            return upsertDemand(id, qty);
        },
        onSuccess: (result) => {
            setLiveTotal(result.totalDemandedQuantity);
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['group-orders'] });
            refetchMyDemand();
            setFeedbackMsg(t('Your demand has been recorded.'));
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? err.message ?? t('Failed');
            setQuantityError(msg);
        },
    });

    const retractMutation = useMutation({
        mutationFn: () => retractDemand(id),
        onSuccess: (result) => {
            setLiveTotal(result.totalDemandedQuantity);
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['group-orders'] });
            refetchMyDemand();
            setQuantityInput('1');
            setFeedbackMsg(t('Your demand has been retracted.'));
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? t('Failed');
            Alert.alert(t('Error'), msg);
        },
    });

    const cancelMutation = useMutation({
        mutationFn: (reason) => cancelGroupOrder(id, reason),
        onSuccess: () => {
            setCancelDialogVisible(false);
            setCancelReason('');
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['group-orders'] });
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? t('Failed');
            Alert.alert(t('Error'), msg);
        },
    });

    if (isLoading) {
        return (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
            <Text style={styles.loadingText}>{t('Loading order…')}</Text>
          </View>
        );
    }

    if (isError || !orderData) {
        return (
          <View style={styles.center}>
            <MaterialCommunityIcons name="alert-circle-outline" size={40} color="#DC2626"/>
            <Text style={styles.errorText}>{t('Failed to load order.')}</Text>
            <Button mode="contained" buttonColor="#1D4ED8" onPress={() => refetch()} style={{ marginTop: 12 }}>
              {t('Retry')}
            </Button>
          </View>
        );
    }

    const { order } = orderData;
    const total = liveTotal ?? order.totalDemandedQuantity ?? 0;
    const minQty = Math.max(order.minimumQuantity || 1, 1);
    const progress = Math.min(total / minQty, 1);
    const pct = Math.round(progress * 100);
    const meta = STATUS_META[order.status] ?? {
        color: '#475569',
        bg: '#F1F5F9',
        label: order.status,
        icon: 'tag-outline',
        guide: '',
    };
    const isDemandOpen = order.status === 'DEMAND_OPEN';
    const canInteract = isDemandOpen && role === 'resident';
    const myQty = myDemandData?.item?.quantityWanted ?? 0;

    const adjustQty = (delta) => {
        const cur = parseInt(quantityInput, 10) || 1;
        setQuantityInput(String(Math.max(1, cur + delta)));
        setQuantityError('');
    };

    const actionItems = [];
    if (role === 'president' && order.status === 'OFFERS_OPEN') {
        actionItems.push({
            key: 'view-offers',
            label: t('View Supplier Offers'),
            sub: t('Compare bulk quotes and pick the winning vendor'),
            icon: 'gavel',
            color: '#7C3AED',
            onPress: () => router.push(`/(app)/group-orders/offers/list?orderId=${order._id}`),
        });
    }
    if (role === 'supplier' && order.status === 'OFFERS_OPEN') {
        actionItems.push({
            key: 'submit-offer',
            label: t('Submit / Update Offer'),
            sub: t('Send your tiered wholesale pricing for this deal'),
            icon: 'tag-outline',
            color: '#7C3AED',
            onPress: () => router.push(`/(app)/group-orders/offers/submit?orderId=${order._id}`),
        });
    }
    if (role === 'supplier' && ['OFFERS_OPEN', 'SUPPLIER_SELECTED', 'GROUP_ORDER_OPEN'].includes(order.status)) {
        actionItems.push({
            key: 'my-offer',
            label: t('View My Offer'),
            sub: t('Check the status of your submitted quote'),
            icon: 'eye-outline',
            color: '#1D4ED8',
            outlined: true,
            onPress: () => router.push(`/(app)/group-orders/offers/mine?orderId=${order._id}`),
        });
    }
    if (role === 'resident' && ['GROUP_ORDER_OPEN', 'PAYMENT_WINDOW', 'DELIVERY_PENDING'].includes(order.status)) {
        actionItems.push({
            key: 'payment',
            label: order.status === 'PAYMENT_WINDOW' ? t('Pay Now via Escrow') : t('View My Commitment'),
            sub: order.status === 'PAYMENT_WINDOW' ? t('Complete escrow payment before deadline') : t('Review your locked quantity and payment status'),
            icon: 'credit-card-outline',
            color: '#1D4ED8',
            onPress: () => router.push(`/(app)/group-orders/payment?id=${order._id}`),
        });
    }
    if (role === 'president' && ['SUPPLIER_SELECTED', 'GROUP_ORDER_OPEN', 'PAYMENT_WINDOW', 'DELIVERY_PENDING', 'DELIVERED', 'COMPLETED', 'FAILED'].includes(order.status)) {
        actionItems.push({
            key: 'commitments',
            label: t('Manage Commitments & Escrow'),
            sub: t('Open or close order & payment windows'),
            icon: 'shield-check-outline',
            color: '#15803D',
            onPress: () => router.push(`/(app)/group-orders/commitments?id=${order._id}`),
        });
    }
    if ((role === 'supplier' || role === 'president') && order.status === 'DELIVERY_PENDING') {
        actionItems.push({
            key: 'dispatch',
            label: t('Dispatch Order & Generate Passes'),
            sub: t('Mark shipment dispatched and issue resident QR passes'),
            icon: 'truck-fast-outline',
            color: '#15803D',
            onPress: () => router.push(`/(app)/group-orders/dispatch?id=${order._id}`),
        });
    }
    if (role === 'resident' && ['DISPATCHED', 'DELIVERING', 'DELIVERED'].includes(order.status)) {
        actionItems.push({
            key: 'pickup',
            label: t('View Delivery Pass & QR'),
            sub: t('Show this QR code at pickup handover'),
            icon: 'qrcode-scan',
            color: '#0369A1',
            onPress: () => router.push(`/(app)/group-orders/pickup?id=${order._id}`),
        });
    }
    if (role === 'guard') {
        actionItems.push({
            key: 'guard',
            label: t('Gate Deliveries & Pickups'),
            sub: t('Accept supplier manifest and verify resident QR/OTP'),
            icon: 'shield-account-outline',
            color: '#1D4ED8',
            onPress: () => router.push('/(app)/guard/deliveries'),
        });
    }
    if (role === 'resident' && ['DELIVERED', 'COMPLETED'].includes(order.status)) {
        actionItems.push({
            key: 'rate',
            label: t('Rate Product & Supplier'),
            sub: t('Share quality feedback with your society'),
            icon: 'star-outline',
            color: '#D97706',
            onPress: () => router.push(`/(app)/group-orders/rate?id=${order._id}`),
        });
        actionItems.push({
            key: 'issue',
            label: t('Report Delivery Issue (24h)'),
            sub: t('Flag missing or damaged items'),
            icon: 'alert-circle-outline',
            color: '#DC2626',
            outlined: true,
            onPress: () => router.push(`/(app)/group-orders/issue?id=${order._id}`),
        });
    }
    if (role === 'supplier' && ['DELIVERED', 'COMPLETED'].includes(order.status)) {
        actionItems.push({
            key: 'supplier-issues',
            label: t('Review Resident Issues'),
            sub: t('Respond to any reported delivery issues'),
            icon: 'clipboard-alert-outline',
            color: '#7C3AED',
            onPress: () => router.push(`/(app)/group-orders/supplier-issues?id=${order._id}`),
        });
    }
    if (role === 'president' && ['DELIVERED', 'COMPLETED'].includes(order.status)) {
        actionItems.push({
            key: 'settlement',
            label: t('Review Disputes & Settle Escrow'),
            sub: t('Release final payout to supplier after resolving disputes'),
            icon: 'cash-check',
            color: '#166534',
            onPress: () => router.push(`/(app)/group-orders/settlement?id=${order._id}`),
        });
    }

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroBadges}>
                <View style={styles.catPill}>
                  <Text style={styles.catPillText}>{(order.productCategory || 'GENERAL').toUpperCase()}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                  <MaterialCommunityIcons name={meta.icon} size={14} color={meta.color}/>
                  <Text style={[styles.statusBadgeText, { color: meta.color }]}>{t(meta.label)}</Text>
                </View>
                {isDemandOpen && (
                  <View style={styles.timerPill}>
                    <MaterialCommunityIcons name="clock-outline" size={14} color="#FDE68A"/>
                    <Text style={styles.timerText}>{timeLeft(order.demandCloseAt, t)}</Text>
                  </View>
                )}
              </View>

              <Text variant="headlineSmall" style={styles.productName}>{order.productName}</Text>
              {!!order.description && (
                <Text style={styles.description}>{order.description}</Text>
              )}

              {!!meta.guide && (
                <View style={styles.guideBox}>
                  <MaterialCommunityIcons name="information-outline" size={16} color="#DBEAFE"/>
                  <Text style={styles.guideText}>{t(meta.guide)}</Text>
                </View>
              )}

              <View style={styles.heroMetaRow}>
                <View style={styles.heroMetaItem}>
                  <MaterialCommunityIcons name="calendar-clock" size={14} color="#BFDBFE"/>
                  <Text style={styles.heroMetaText}>
                    {t('Closes')}: {new Date(order.demandCloseAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                  </Text>
                </View>
                <View style={styles.heroMetaItem}>
                  <MaterialCommunityIcons name="package-variant" size={14} color="#BFDBFE"/>
                  <Text style={styles.heroMetaText}>
                    {t('Unit')}: {order.unit}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <Text variant="titleMedium" style={styles.sectionTitle}>{t('Demand Progress')}</Text>
                {progress >= 1 && (
                  <View style={styles.metBadge}>
                    <MaterialCommunityIcons name="check-circle" size={14} color="#15803D"/>
                    <Text style={styles.metBadgeText}>{t('Minimum Met')}</Text>
                  </View>
                )}
              </View>

              <View style={styles.compactProgressRow}>
                <Text style={styles.compactProgressText}>
                  <Text style={{ fontWeight: '800', color: '#0F172A' }}>{total}</Text>
                  {` / ${order.minimumQuantity} ${order.unit} ${t('pooled')}`}
                </Text>
                <Text style={[styles.compactPctText, { color: progress >= 1 ? '#15803D' : '#1D4ED8' }]}>
                  {pct}%
                </Text>
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${pct}%`,
                      backgroundColor: progress >= 1 ? '#16A34A' : '#1D4ED8',
                    },
                  ]}
                />
              </View>

              {order.tiers && order.tiers.length > 0 ? (
                <View style={styles.tierSection}>
                  <Text style={styles.tierTitle}>{t('Wholesale Price Tiers')}</Text>
                  <View style={styles.tierList}>
                    {order.tiers.map((tier, i) => {
                        const tierMin = tier.minQuantity ?? tier.minQty ?? 1;
                        const tierPrice = tier.pricePerUnit ?? tier.pricePaise ?? 0;
                        const active = total >= tierMin;
                        return (
                          <View key={i} style={[styles.tierRow, active && styles.tierActive]}>
                            <View style={styles.tierLeft}>
                              <MaterialCommunityIcons
                                name={active ? 'check-decagram' : 'lock-outline'}
                                size={16}
                                color={active ? '#15803D' : '#64748B'}
                              />
                              <Text style={[styles.tierText, active && styles.tierActiveText]}>
                                {tierMin}+ {order.unit}
                              </Text>
                            </View>
                            <View style={styles.tierRight}>
                              <Text style={[styles.tierPrice, active && styles.tierActiveText]}>
                                {formatPaise(tierPrice)} / {order.unit}
                              </Text>
                              {active && (
                                <View style={styles.unlockedPill}>
                                  <Text style={styles.unlockedText}>{t('Unlocked')}</Text>
                                </View>
                              )}
                            </View>
                          </View>
                        );
                    })}
                  </View>
                </View>
              ) : (
                <Text style={styles.noTiersHint}>
                  {t('Wholesale price tiers will be finalized once verified suppliers submit offers.')}
                </Text>
              )}
            </View>

            {canInteract && (
              <View style={styles.card}>
                <Text variant="titleMedium" style={styles.sectionTitle}>{t('My Demand')}</Text>
                {myQty > 0 ? (
                  <View style={styles.currentQtyBanner}>
                    <MaterialCommunityIcons name="check-circle-outline" size={16} color="#1D4ED8"/>
                    <Text style={styles.myQtyText}>
                      {t('Your share: {{qty}} {{unit}} • Neighbours: {{others}} {{unit}}', {
                          qty: myQty,
                          unit: order.unit,
                          others: Math.max(0, total - myQty),
                      })}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.noChargeHint}>
                    {t('No upfront payment now — you only pay into escrow once a supplier is selected.')}
                  </Text>
                )}

                <View style={styles.stepperRow}>
                  <View style={styles.stepper}>
                    <TouchableOpacity style={styles.stepperBtn} onPress={() => adjustQty(-1)}>
                      <MaterialCommunityIcons name="minus" size={18} color="#0F172A"/>
                    </TouchableOpacity>
                    <TextInput
                      value={quantityInput}
                      onChangeText={(v) => {
                          setQuantityInput(v.replace(/[^0-9]/g, ''));
                          setQuantityError('');
                      }}
                      keyboardType="number-pad"
                      mode="flat"
                      underlineColor="transparent"
                      activeUnderlineColor="transparent"
                      style={styles.stepperInput}
                    />
                    <TouchableOpacity style={styles.stepperBtn} onPress={() => adjustQty(1)}>
                      <MaterialCommunityIcons name="plus" size={18} color="#0F172A"/>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.unitSuffix}>{order.unit}</Text>
                </View>

                {!!quantityError && <Text style={styles.qtyError}>{quantityError}</Text>}
                {!!feedbackMsg && <Text style={styles.feedbackText}>{feedbackMsg}</Text>}

                <View style={styles.demandActions}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={upsertMutation.isPending || retractMutation.isPending}
                    style={styles.primaryBtn}
                    onPress={() => {
                        const qty = parseInt(quantityInput, 10);
                        if (!qty || qty < 1) {
                            setQuantityError(t('Enter a valid quantity'));
                            return;
                        }
                        setQuantityError('');
                        setFeedbackMsg('');
                        upsertMutation.mutate();
                    }}
                  >
                    {upsertMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF"/>
                    ) : (
                      <Text style={styles.primaryBtnText}>
                        {myQty > 0 ? t('Update Demand') : t('Join Group Buy')}
                      </Text>
                    )}
                  </TouchableOpacity>

                  {myQty > 0 && (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      disabled={upsertMutation.isPending || retractMutation.isPending}
                      style={styles.retractBtn}
                      onPress={() => retractMutation.mutate()}
                    >
                      <Text style={styles.retractBtnText}>{t('Retract')}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {actionItems.length > 0 && (
              <View style={styles.card}>
                <Text variant="titleMedium" style={styles.sectionTitle}>{t('Next Actions')}</Text>
                <View style={styles.actionsList}>
                  {actionItems.map((act) => (
                    <TouchableOpacity
                      key={act.key}
                      activeOpacity={0.85}
                      style={[
                        styles.actionTile,
                        act.outlined ? { backgroundColor: '#FFFFFF', borderColor: act.color } : { backgroundColor: act.color, borderColor: act.color },
                      ]}
                      onPress={act.onPress}
                    >
                      <View style={[styles.actionIconBox, { backgroundColor: act.outlined ? '#FEF2F2' : 'rgba(255,255,255,0.2)' }]}>
                        <MaterialCommunityIcons name={act.icon} size={20} color={act.outlined ? act.color : '#FFFFFF'}/>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.actionLabel, { color: act.outlined ? act.color : '#FFFFFF' }]}>
                          {act.label}
                        </Text>
                        <Text style={[styles.actionSub, { color: act.outlined ? '#64748B' : 'rgba(255,255,255,0.85)' }]}>
                          {act.sub}
                        </Text>
                      </View>
                      <MaterialCommunityIcons name="chevron-right" size={20} color={act.outlined ? act.color : '#FFFFFF'}/>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {role === 'president' && isDemandOpen && (
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.cancelWindowBtn}
                onPress={() => setCancelDialogVisible(true)}
              >
                <MaterialCommunityIcons name="close-circle-outline" size={18} color="#DC2626"/>
                <Text style={styles.cancelWindowText}>{t('Cancel Demand Window')}</Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>

        <Portal>
          <Dialog visible={cancelDialogVisible} onDismiss={() => setCancelDialogVisible(false)}>
            <Dialog.Title>{t('Cancel Group Order')}</Dialog.Title>
            <Dialog.Content>
              <Text variant="bodySmall" style={{ marginBottom: 8 }}>
                {t('Provide a reason for cancelling this demand window.')}
              </Text>
              <TextInput
                label={t('Cancellation Reason')}
                value={cancelReason}
                onChangeText={setCancelReason}
                mode="outlined"
                multiline
              />
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setCancelDialogVisible(false)}>{t('Back')}</Button>
              <Button
                mode="contained"
                buttonColor="#DC2626"
                loading={cancelMutation.isPending}
                disabled={!cancelReason.trim() || cancelMutation.isPending}
                onPress={() => cancelMutation.mutate(cancelReason.trim())}
              >
                {t('Confirm Cancel')}
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F1F5F9' },
    loadingText: { marginTop: 12, color: '#64748B' },
    errorText: { color: '#DC2626', fontWeight: '700', marginTop: 8 },
    heroCard: {
        backgroundColor: '#1E40AF',
        borderRadius: 18,
        padding: 18,
        gap: 10,
        shadowColor: '#1E3A8A',
        shadowOpacity: 0.16,
        shadowRadius: 10,
        elevation: 3,
    },
    heroBadges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    catPill: { backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
    catPillText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
    statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    timerPill: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' },
    timerText: { color: '#FDE68A', fontSize: 12, fontWeight: '700' },
    productName: { color: '#FFFFFF', fontWeight: '800' },
    description: { color: '#DBEAFE', fontSize: 14, lineHeight: 20 },
    guideBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(255,255,255,0.12)',
        borderRadius: 10,
        padding: 10,
        marginTop: 2,
    },
    guideText: { flex: 1, color: '#EFF6FF', fontSize: 12, lineHeight: 17 },
    heroMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 2 },
    heroMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    heroMetaText: { fontSize: 12, color: '#DBEAFE', fontWeight: '600' },
    closedBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    closedBannerText: { flex: 1, fontSize: 13, fontWeight: '700' },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    metBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    metBadgeText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
    progressStats: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    progressCount: { fontSize: 14, color: '#334155' },
    progressCountBold: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    progressTarget: { fontSize: 12, color: '#64748B', fontWeight: '600' },
    progressTrack: {
        height: 10,
        borderRadius: 5,
        backgroundColor: '#E2E8F0',
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 5,
    },
    compactProgressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    compactProgressText: { fontSize: 13, color: '#475569' },
    compactPctText: { fontSize: 13, fontWeight: '800' },
    unitSuffix: { fontSize: 14, fontWeight: '600', color: '#475569' },
    noTiersHint: { fontSize: 12, color: '#64748B', fontStyle: 'italic' },
    quickQtyRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    quickQtyPill: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    quickQtyPillActive: { backgroundColor: '#DBEAFE', borderColor: '#1D4ED8' },
    quickQtyText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    quickQtyTextActive: { color: '#1D4ED8' },
    tierSection: { gap: 8, marginTop: 4 },
    tierTitle: { fontSize: 13, fontWeight: '700', color: '#334155' },
    tierList: { gap: 8 },
    tierRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 12,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    tierActive: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    tierLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    tierRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    tierText: { fontSize: 13, fontWeight: '600', color: '#475569' },
    tierPrice: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    tierActiveText: { color: '#15803D', fontWeight: '800' },
    unlockedPill: { backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
    unlockedText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
    currentQtyBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        padding: 10,
        borderRadius: 10,
    },
    myQtyText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
    stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    stepper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        overflow: 'hidden',
    },
    stepperBtn: { width: 42, height: 42, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' },
    stepperInput: { width: 60, height: 42, backgroundColor: '#FFFFFF', textAlign: 'center', fontSize: 16, fontWeight: '700' },
    noChargeHint: { fontSize: 13, color: '#475569', lineHeight: 18 },
    trustCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
    },
    trustItem: { flex: 1, minWidth: 240, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    trustIconBox: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
    trustTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    trustSub: { fontSize: 12, color: '#64748B', lineHeight: 16, marginTop: 1 },
    qtyError: { color: '#DC2626', fontSize: 12, fontWeight: '600' },
    feedbackText: { color: '#15803D', fontSize: 13, fontWeight: '700' },
    demandActions: { flexDirection: 'row', gap: 10 },
    primaryBtn: {
        flex: 1,
        backgroundColor: '#1D4ED8',
        paddingVertical: 13,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    retractBtn: {
        paddingHorizontal: 18,
        paddingVertical: 13,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#FECACA',
        backgroundColor: '#FEF2F2',
        justifyContent: 'center',
        alignItems: 'center',
    },
    retractBtnText: { color: '#DC2626', fontWeight: '700', fontSize: 14 },
    actionsList: { gap: 10 },
    actionTile: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
    },
    actionIconBox: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
    actionLabel: { fontSize: 14, fontWeight: '800' },
    actionSub: { fontSize: 12, marginTop: 2 },
    cancelWindowBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingVertical: 12,
        borderRadius: 12,
    },
    cancelWindowText: { color: '#DC2626', fontWeight: '700', fontSize: 13 },
});
