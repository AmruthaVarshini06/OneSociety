import React, { useMemo, useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity, Platform } from 'react-native';
import { Text, Button, ActivityIndicator, TextInput, Modal, Portal } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getGroupOrder } from '../../../src/services/group-orders';
import {
    getCommitmentSummary,
    openOrder,
    openPaymentWindow,
    closePaymentWindow,
} from '../../../src/services/commitments';
import { formatLocaleNumber, translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';

function formatPaise(paise) {
    return `₹${formatLocaleNumber((paise || 0) / 100, undefined, { minimumFractionDigits: 2 })}`;
}

const COMMITMENT_STATUS_META = {
    PAID: { bg: '#DCFCE7', text: '#166534', accent: '#16A34A', label: 'Paid' },
    PENDING: { bg: '#FEF3C7', text: '#92400E', accent: '#D97706', label: 'Pending' },
    CANCELLED: { bg: '#FEE2E2', text: '#991B1B', accent: '#DC2626', label: 'Cancelled' },
    REFUNDED: { bg: '#E0F2FE', text: '#075985', accent: '#0284C7', label: 'Refunded' },
};

export default function GroupOrderCommitmentsScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const queryClient = useQueryClient();
    const [hoursModalVisible, setHoursModalVisible] = useState(false);
    const [paymentHours, setPaymentHours] = useState('48');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    const { data: orderData, isLoading: isOrderLoading } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const {
        data: summary,
        isLoading: isSummaryLoading,
        isError,
        refetch,
    } = useQuery({
        queryKey: ['commitments-summary', id],
        queryFn: () => getCommitmentSummary(id),
        enabled: !!id,
    });

    const order = orderData?.order;

    const openOrderMutation = useMutation({
        mutationFn: () => openOrder(id),
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['commitments-summary', id] });
            const msg = `${t('Created')} ${data.commitmentsCount} ${t('commitments from demand pooling.')}`;
            setFeedback({ type: 'success', text: msg });
            Alert.alert(t('Order Opened'), msg);
        },
        onError: (err) => {
            const msg = err.response?.data?.message ?? err.message ?? t('Failed to open order');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        },
    });

    const openPaymentMutation = useMutation({
        mutationFn: () => openPaymentWindow(id, parseInt(paymentHours, 10) || 48),
        onSuccess: () => {
            setHoursModalVisible(false);
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['commitments-summary', id] });
            const msg = t('Payment window is now OPEN.');
            setFeedback({ type: 'success', text: msg });
            Alert.alert(t('Success'), msg);
        },
        onError: (err) => {
            const msg = err.response?.data?.message ?? err.message ?? t('Failed to open payment window');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        },
    });

    const closePaymentMutation = useMutation({
        mutationFn: () => closePaymentWindow(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['commitments-summary', id] });
            const msg = t('Payment window closed. Orders reconciled.');
            setFeedback({ type: 'success', text: msg });
            Alert.alert(t('Success'), msg);
        },
        onError: (err) => {
            const msg = err.response?.data?.message ?? err.message ?? t('Failed to close payment window');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        },
    });

    const commitments = summary?.commitments ?? [];
    const filteredCommitments = useMemo(() => {
        if (statusFilter === 'ALL') return commitments;
        return commitments.filter((c) => c.status === statusFilter);
    }, [commitments, statusFilter]);

    if (isOrderLoading || isSummaryLoading) {
        return (
            <SafeAreaView style={styles.center}>
                <ActivityIndicator size="large" color="#1E3A8A" />
                <Text style={styles.loadingText}>{t('Loading commitments...')}</Text>
            </SafeAreaView>
        );
    }

    if (isError || !order || !summary) {
        return (
            <SafeAreaView style={styles.center}>
                <MaterialCommunityIcons name="alert-circle-outline" size={40} color="#DC2626" />
                <Text style={styles.errorText}>{t('Failed to load commitments summary.')}</Text>
                <Button mode="contained" buttonColor="#1E3A8A" onPress={() => refetch()} style={{ marginTop: 14 }}>
                    {t('Retry')}
                </Button>
            </SafeAreaView>
        );
    }

    const { counts, totalPaidPaise, totalPaidUnits, totalSocietySavingsPaise = 0 } = summary;
    const minReq = Math.max(1, Number(order.minimumQuantity || 1));
    const progressPct = Math.min(100, Math.round((Number(totalPaidUnits || 0) / minReq) * 100));
    const unitLabel = translateIfKnown(`unit.${order.unit}`, order.unit);
    const statusLabel = translateIfKnown(`groupOrders.status.${order.status}`, order.status);

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.scroll}>
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.heroEyebrow}>
                                    {t('GROUP BUYING • COMMITMENTS & ESCROW')}
                                </Text>
                                <TranslatedText style={styles.heroTitle}>{order.productName}</TranslatedText>
                            </View>
                            <View style={styles.heroRight}>
                                <View style={styles.heroStatusPill}>
                                    <Text style={styles.heroStatusText}>{statusLabel}</Text>
                                </View>
                                <TouchableOpacity
                                    style={styles.refreshBtn}
                                    activeOpacity={0.85}
                                    onPress={() => refetch()}
                                >
                                    <MaterialCommunityIcons name="refresh" size={17} color="#FFFFFF" />
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{counts.paid || 0}</Text>
                                <Text style={styles.kpiLbl}>{t('Paid')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{counts.pending || 0}</Text>
                                <Text style={styles.kpiLbl}>{t('Pending')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{totalPaidUnits || 0} / {minReq}</Text>
                                <Text style={styles.kpiLbl}>{t('Paid Units')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{formatPaise(totalPaidPaise)}</Text>
                                <Text style={styles.kpiLbl}>{t('Escrow Collected')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={[styles.kpiVal, { color: '#86EFAC' }]}>{formatPaise(totalSocietySavingsPaise)}</Text>
                                <Text style={styles.kpiLbl}>{t('Society Savings')}</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.progressCard}>
                        <View style={styles.progressHeader}>
                            <View style={styles.progressTitleRow}>
                                <MaterialCommunityIcons name="chart-line" size={18} color="#1E3A8A" />
                                <Text style={styles.cardTitle}>{t('Collection Progress')}</Text>
                            </View>
                            <Text style={styles.progressSub}>
                                {`${totalPaidUnits} / ${minReq} ${unitLabel} ${t('minimum')}`}
                            </Text>
                        </View>
                        <View style={styles.progressTrack}>
                            <View
                                style={[
                                    styles.progressFill,
                                    {
                                        width: `${Math.max(4, progressPct)}%`,
                                        backgroundColor: progressPct >= 100 ? '#16A34A' : '#1D4ED8',
                                    },
                                ]}
                            />
                        </View>
                        <View style={styles.subStatsRow}>
                            <Text style={styles.subStatText}>
                                {t('Cancelled')}: <Text style={{ fontWeight: '800', color: '#0F172A' }}>{counts.cancelled || 0}</Text>
                            </Text>
                            <Text style={styles.subStatText}>
                                {t('Refunded')}: <Text style={{ fontWeight: '800', color: '#0F172A' }}>{counts.refunded || 0}</Text>
                            </Text>
                        </View>
                    </View>

                    {feedback.text ? (
                        <View
                            style={[
                                styles.feedbackBanner,
                                feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
                            ]}
                        >
                            <MaterialCommunityIcons
                                name={feedback.type === 'error' ? 'alert-circle-outline' : 'check-circle-outline'}
                                size={18}
                                color={feedback.type === 'error' ? '#B91C1C' : '#15803D'}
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

                    {order.status === 'SUPPLIER_SELECTED' && (
                        <View style={[styles.actionCard, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                            <View style={styles.actionHeader}>
                                <MaterialCommunityIcons name="check-decagram-outline" size={20} color="#15803D" />
                                <Text style={[styles.actionTitle, { color: '#14532D' }]}>
                                    {t('Ready to Open Order')}
                                </Text>
                            </View>
                            <Text style={[styles.actionDesc, { color: '#166534' }]}>
                                {t('Supplier is selected. Opening order locks the bulk tier price for all residents and prepares commitments.')}
                            </Text>
                            <TouchableOpacity
                                style={[styles.actionBtn, { backgroundColor: '#15803D' }]}
                                activeOpacity={0.85}
                                disabled={openOrderMutation.isPending}
                                onPress={() => openOrderMutation.mutate()}
                            >
                                {openOrderMutation.isPending ? (
                                    <ActivityIndicator size={16} color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.actionBtnText}>{t('Open Order for Commitments')}</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}

                    {order.status === 'GROUP_ORDER_OPEN' && (
                        <View style={[styles.actionCard, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
                            <View style={styles.actionHeader}>
                                <MaterialCommunityIcons name="cash-clock" size={20} color="#B45309" />
                                <Text style={[styles.actionTitle, { color: '#78350F' }]}>
                                    {t('Ready for Payment')}
                                </Text>
                            </View>
                            <Text style={[styles.actionDesc, { color: '#92400E' }]}>
                                {t('Order is open. Open payment window to notify residents to pay into escrow.')}
                            </Text>
                            <TouchableOpacity
                                style={[styles.actionBtn, { backgroundColor: '#D97706' }]}
                                activeOpacity={0.85}
                                onPress={() => setHoursModalVisible(true)}
                            >
                                <Text style={styles.actionBtnText}>{t('Open Payment Window')}</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {order.status === 'PAYMENT_WINDOW' && (
                        <View style={[styles.actionCard, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                            <View style={styles.actionHeader}>
                                <MaterialCommunityIcons name="timer-sand" size={20} color="#1D4ED8" />
                                <Text style={[styles.actionTitle, { color: '#1E3A8A' }]}>
                                    {t('Payment Window Active')}
                                </Text>
                            </View>
                            <Text style={[styles.actionDesc, { color: '#1E40AF' }]}>
                                {t('Residents are completing payments. You can close the window early once paid commitments meet requirements.')}
                            </Text>
                            <TouchableOpacity
                                style={[styles.actionBtn, { backgroundColor: '#DC2626' }]}
                                activeOpacity={0.85}
                                disabled={closePaymentMutation.isPending}
                                onPress={() => {
                                    if (Platform.OS === 'web') {
                                        closePaymentMutation.mutate();
                                        return;
                                    }
                                    Alert.alert(
                                        t('Close Payment Window?'),
                                        t('This will cancel all unpaid commitments and transition to delivery if minimum units are reached.'),
                                        [
                                            { text: t('Cancel'), style: 'cancel' },
                                            { text: t('Close Now'), onPress: () => closePaymentMutation.mutate() },
                                        ]
                                    );
                                }}
                            >
                                {closePaymentMutation.isPending ? (
                                    <ActivityIndicator size={16} color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.actionBtnText}>{t('Close Payment Window Now')}</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}

                    <View style={styles.listHeaderRow}>
                        <Text style={styles.sectionHeader}>
                            {`${t('Resident Commitments')} (${commitments.length})`}
                        </Text>
                        <View style={styles.filterPills}>
                            {[
                                { key: 'ALL', label: t('All') },
                                { key: 'PAID', label: t('Paid') },
                                { key: 'PENDING', label: t('Pending') },
                            ].map((tab) => {
                                const active = statusFilter === tab.key;
                                return (
                                    <TouchableOpacity
                                        key={tab.key}
                                        style={[styles.filterPill, active && styles.filterPillActive]}
                                        onPress={() => setStatusFilter(tab.key)}
                                    >
                                        <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                                            {tab.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    {filteredCommitments.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <MaterialCommunityIcons name="account-group-outline" size={32} color="#64748B" />
                            <Text style={styles.emptyText}>{t('No commitments matching this filter.')}</Text>
                        </View>
                    ) : (
                        <View style={styles.cardsGrid}>
                            {filteredCommitments.map((c) => {
                                const meta = COMMITMENT_STATUS_META[c.status] || COMMITMENT_STATUS_META.PENDING;
                                const qty = Math.max(1, Number(c.quantityWanted || 1));
                                const rawUnitPrice = Number(c.pricePerUnit || 0);
                                const unitPricePaise =
                                    rawUnitPrice > 0
                                        ? rawUnitPrice
                                        : Math.round(Number(c.totalAmountPaise || 0) / qty);
                                return (
                                    <View
                                        key={c._id}
                                        style={[styles.commitmentCard, { borderLeftColor: meta.accent }]}
                                    >
                                        <View style={styles.cardTopRow}>
                                            <View style={styles.flatPill}>
                                                <MaterialCommunityIcons name="home-outline" size={14} color="#1E3A8A" />
                                                <Text style={styles.flatText}>
                                                    {`${t('Flat')} ${c.flatNumber || '-'}`}
                                                </Text>
                                            </View>
                                            <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                                                <Text style={[styles.statusBadgeText, { color: meta.text }]}>
                                                    {translateIfKnown(`groupOrders.status.${c.status}`, meta.label)}
                                                </Text>
                                            </View>
                                        </View>

                                        {c.residentName ? (
                                            <TranslatedText style={styles.residentName}>
                                                {c.residentName}
                                            </TranslatedText>
                                        ) : (
                                            <Text style={styles.residentName}>
                                                {t('Resident')}
                                            </Text>
                                        )}

                                        <View style={styles.amountRow}>
                                            <Text style={styles.qtyPriceText}>
                                                {`${c.quantityWanted} ${unitLabel} × ${formatPaise(unitPricePaise)}`}
                                            </Text>
                                            <Text style={styles.totalAmountText}>
                                                {formatPaise(c.totalAmountPaise)}
                                            </Text>
                                        </View>
                                        {(c.flatSavingsPaise || 0) > 0 ? (
                                            <View style={styles.savingsRow}>
                                                <MaterialCommunityIcons name="tag-heart-outline" size={14} color="#15803D" />
                                                <Text style={styles.savingsText}>
                                                    {`${t('Flat Saved')} ${formatPaise(c.flatSavingsPaise)} (${c.savingsPercent || 0}% ${t('vs individual')} ${formatPaise(c.individualUnitPaise)})`}
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </View>
            </ScrollView>

            <Portal>
                <Modal
                    visible={hoursModalVisible}
                    onDismiss={() => setHoursModalVisible(false)}
                    contentContainerStyle={styles.modalContent}
                >
                    <Text style={styles.modalTitle}>{t('Open Payment Window')}</Text>
                    <Text style={styles.modalSub}>
                        {t('Specify how many hours residents have to complete payment into escrow:')}
                    </Text>
                    <TextInput
                        label={t('Duration in hours')}
                        value={paymentHours}
                        onChangeText={setPaymentHours}
                        keyboardType="number-pad"
                        mode="outlined"
                        style={{ marginBottom: 16, backgroundColor: '#F8FAFC' }}
                    />
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                        <Button mode="text" onPress={() => setHoursModalVisible(false)}>
                            {t('Cancel')}
                        </Button>
                        <Button
                            mode="contained"
                            buttonColor="#1E3A8A"
                            loading={openPaymentMutation.isPending}
                            onPress={() => openPaymentMutation.mutate()}
                        >
                            {t('Confirm & Open')}
                        </Button>
                    </View>
                </Modal>
            </Portal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 900, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F1F5F9' },
    loadingText: { marginTop: 10, color: '#64748B', fontSize: 13 },
    errorText: { marginTop: 8, color: '#DC2626', fontSize: 15, fontWeight: '700' },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 16,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, color: '#BFDBFE', marginBottom: 4 },
    heroTitle: { fontSize: 21, fontWeight: '800', color: '#FFFFFF' },
    heroRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    heroStatusPill: { backgroundColor: '#DBEAFE', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
    heroStatusText: { fontSize: 11.5, fontWeight: '800', color: '#1E3A8A' },
    refreshBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flex: 1,
        minWidth: 130,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    kpiVal: { fontSize: 18, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11, fontWeight: '700', color: '#DBEAFE', marginTop: 2 },
    progressCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    progressTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    progressSub: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
    progressTrack: { height: 10, borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 999 },
    subStatsRow: { flexDirection: 'row', gap: 16 },
    subStatText: { fontSize: 12, color: '#64748B' },
    feedbackBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
    },
    feedbackSuccess: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    feedbackError: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    feedbackText: { flex: 1, fontSize: 13, fontWeight: '700' },
    actionCard: {
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        gap: 8,
    },
    actionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    actionTitle: { fontSize: 15.5, fontWeight: '800' },
    actionDesc: { fontSize: 13, lineHeight: 19 },
    actionBtn: {
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 4,
    },
    actionBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    listHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 4,
    },
    sectionHeader: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    filterPills: { flexDirection: 'row', gap: 6 },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#E2E8F0',
    },
    filterPillActive: { backgroundColor: '#1E3A8A' },
    filterPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyText: { fontSize: 13.5, color: '#64748B', fontWeight: '600' },
    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    commitmentCard: {
        flex: 1,
        minWidth: 250,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        padding: 16,
        gap: 8,
    },
    cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    flatPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    flatText: { fontSize: 12.5, fontWeight: '800', color: '#1E3A8A' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    residentName: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
    amountRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginTop: 2,
    },
    qtyPriceText: { fontSize: 12.5, color: '#475569', fontWeight: '600' },
    totalAmountText: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
    savingsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#DCFCE7',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    savingsText: { fontSize: 12, fontWeight: '700', color: '#15803D', flex: 1 },
    modalContent: {
        backgroundColor: '#FFFFFF',
        padding: 24,
        margin: 20,
        borderRadius: 18,
        maxWidth: 460,
        width: '100%',
        alignSelf: 'center',
    },
    modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A', marginBottom: 6 },
    modalSub: { fontSize: 13, color: '#64748B', marginBottom: 14, lineHeight: 19 },
});
