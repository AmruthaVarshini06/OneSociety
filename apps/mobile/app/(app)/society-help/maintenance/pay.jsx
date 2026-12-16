import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { getMaintenanceDues, payMaintenanceDue } from '../../../../src/services/society-help';

const formatMonthLabel = (monthStr) => {
    if (!monthStr) return 'Maintenance';
    const parts = String(monthStr).split('-');
    if (parts.length !== 2) return monthStr;
    const year = Number(parts[0]);
    const monthIdx = Number(parts[1]) - 1;
    if (!Number.isFinite(year) || !Number.isFinite(monthIdx) || monthIdx < 0 || monthIdx > 11) {
        return monthStr;
    }
    return new Date(year, monthIdx, 1).toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
    });
};

export default function MaintenancePayScreen() {
    const { t } = useTranslation();
    const [dues, setDues] = useState([]);
    const [loading, setLoading] = useState(true);
    const [payingId, setPayingId] = useState(null);
    const [receiptDue, setReceiptDue] = useState(null);
    const [filter, setFilter] = useState('ALL');

    const loadDues = async () => {
        setLoading(true);
        try {
            const res = await getMaintenanceDues();
            const list = Array.isArray(res.data) ? res.data : (res.data?.dues || []);
            setDues(list);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDues();
    }, []);

    const handlePayInApp = async (due) => {
        setPayingId(due._id);
        try {
            const res = await payMaintenanceDue(due._id);
            const receipt = res.data?.receiptNumber;
            Alert.alert(
                t('Payment Successful'),
                `${t('Maintenance paid for')} ${due.month}.\n${t('Receipt')}: ${receipt}`
            );
            loadDues();
        } catch (err) {
            Alert.alert(t('Payment Failed'), err.response?.data?.error || err.message);
        } finally {
            setPayingId(null);
        }
    };

    const stats = useMemo(() => {
        const totalMonths = dues.length;
        const paidCount = dues.filter((d) => d.status === 'PAID').length;
        const pendingCount = totalMonths - paidCount;
        const pendingAmount = dues
            .filter((d) => d.status !== 'PAID')
            .reduce((sum, d) => sum + Number(d.amount || 0), 0);
        const flatNo = dues[0]?.flatNo || '';
        return { totalMonths, paidCount, pendingCount, pendingAmount, flatNo };
    }, [dues]);

    const filteredDues = useMemo(() => {
        if (filter === 'PAID') return dues.filter((d) => d.status === 'PAID');
        if (filter === 'PENDING') return dues.filter((d) => d.status !== 'PAID');
        return dues;
    }, [dues, filter]);

    const filterTabs = [
        { key: 'ALL', label: t('All'), count: stats.totalMonths },
        { key: 'PENDING', label: t('Pending'), count: stats.pendingCount },
        { key: 'PAID', label: t('Paid'), count: stats.paidCount },
    ];

    return (
        <View style={styles.screen}>
            <Stack.Screen options={{ title: t('Flat Maintenance Dues') }} />
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroTextWrap}>
                                <Text style={styles.heroEyebrow}>SOCIETY HELP • FLAT MAINTENANCE</Text>
                                <Text style={styles.heroTitle}>{t('Flat Maintenance Dues')}</Text>
                                <Text style={styles.heroSub}>
                                    {stats.flatNo ? `${t('Flat')} ${stats.flatNo} • ` : ''}
                                    {t('Pay monthly maintenance dues (₹2,500) online. Digital receipts are stored permanently.')}
                                </Text>
                            </View>
                            <Pressable
                                style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}
                                onPress={loadDues}
                                disabled={loading}
                            >
                                <MaterialCommunityIcons name="refresh" size={16} color="#1E3A8A" />
                                <Text style={styles.refreshBtnText}>{t('Refresh')}</Text>
                            </Pressable>
                        </View>

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiLabel}>{t('Total Months')}</Text>
                                <Text style={styles.kpiValue}>{stats.totalMonths}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiLabel}>{t('Paid')}</Text>
                                <Text style={styles.kpiValue}>{stats.paidCount}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiLabel}>{t('Pending Balance')}</Text>
                                <Text style={styles.kpiValue}>
                                    ₹{stats.pendingAmount.toLocaleString('en-IN')}
                                </Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.filterBar}>
                        {filterTabs.map((tab) => {
                            const active = filter === tab.key;
                            return (
                                <Pressable
                                    key={tab.key}
                                    style={[styles.filterPill, active && styles.filterPillActive]}
                                    onPress={() => setFilter(tab.key)}
                                >
                                    <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                                        {tab.label} ({tab.count})
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>

                    {loading ? (
                        <View style={styles.loadingCard}>
                            <ActivityIndicator size="large" color="#1E3A8A" />
                            <Text style={styles.loadingText}>{t('Loading maintenance dues...')}</Text>
                        </View>
                    ) : filteredDues.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <View style={styles.emptyIconWrap}>
                                <MaterialCommunityIcons name="receipt-text-check-outline" size={32} color="#1E3A8A" />
                            </View>
                            <Text style={styles.emptyTitle}>
                                {dues.length === 0 ? t('No Maintenance Dues Yet') : t('No Matching Dues')}
                            </Text>
                            <Text style={styles.emptySub}>
                                {dues.length === 0
                                    ? t('Your monthly society maintenance records will appear here once generated.')
                                    : t('Try switching the status filter above to view other months.')}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.grid}>
                            {filteredDues.map((due) => {
                                const isPaid = due.status === 'PAID';
                                const isPaying = payingId === due._id;
                                const paidDateLabel = due.paidAt
                                    ? new Date(due.paidAt).toLocaleDateString()
                                    : t('Recorded');
                                const paymentModeLabel = due.paymentMode || 'IN_APP';

                                return (
                                    <View
                                        key={due._id}
                                        style={[
                                            styles.card,
                                            isPaid ? styles.cardPaid : styles.cardPending,
                                        ]}
                                    >
                                        <View style={styles.cardHeader}>
                                            <View style={styles.cardTitleGroup}>
                                                <View
                                                    style={[
                                                        styles.monthIconWrap,
                                                        isPaid ? styles.monthIconPaid : styles.monthIconPending,
                                                    ]}
                                                >
                                                    <MaterialCommunityIcons
                                                        name={isPaid ? 'check-circle-outline' : 'clock-alert-outline'}
                                                        size={20}
                                                        color={isPaid ? '#15803D' : '#B45309'}
                                                    />
                                                </View>
                                                <View style={styles.cardTitleText}>
                                                    <Text style={styles.monthLabel}>
                                                        {formatMonthLabel(due.month)}
                                                    </Text>
                                                    <Text style={styles.flatSub}>
                                                        {due.month} • {t('Flat')} {due.flatNo}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={[styles.badge, isPaid ? styles.badgePaid : styles.badgePending]}>
                                                <Text
                                                    style={[
                                                        styles.badgeText,
                                                        isPaid ? styles.badgeTextPaid : styles.badgeTextPending,
                                                    ]}
                                                >
                                                    {isPaid ? t('PAID') : t('PENDING')}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.amountStrip}>
                                            <Text style={styles.amountCaption}>{t('Total Due')}</Text>
                                            <Text style={styles.amountVal}>
                                                ₹{Number(due.amount || 0).toLocaleString('en-IN')}
                                            </Text>
                                        </View>

                                        {isPaid ? (
                                            <View style={styles.receiptMetaBox}>
                                                <View style={styles.metaRow}>
                                                    <Text style={styles.metaLabel}>{t('Receipt No')}</Text>
                                                    <Text style={styles.metaVal} numberOfLines={1}>
                                                        {due.receiptNumber || '—'}
                                                    </Text>
                                                </View>
                                                <View style={styles.metaRow}>
                                                    <Text style={styles.metaLabel}>{t('Paid On')}</Text>
                                                    <Text style={styles.metaVal}>
                                                        {paidDateLabel} • {paymentModeLabel}
                                                    </Text>
                                                </View>

                                                <Pressable
                                                    style={({ pressed }) => [styles.receiptBtn, pressed && styles.pressed]}
                                                    onPress={() => setReceiptDue(due)}
                                                >
                                                    <MaterialCommunityIcons
                                                        name="file-document-outline"
                                                        size={16}
                                                        color="#1E3A8A"
                                                    />
                                                    <Text style={styles.receiptBtnText}>
                                                        {t('View Official Receipt')}
                                                    </Text>
                                                </Pressable>
                                            </View>
                                        ) : (
                                            <View style={styles.pendingBox}>
                                                <Text style={styles.pendingHint}>
                                                    {t('Instant online settlement with permanent digital receipt.')}
                                                </Text>
                                                <Pressable
                                                    style={({ pressed }) => [
                                                        styles.payBtn,
                                                        isPaying && styles.payBtnDisabled,
                                                        pressed && styles.pressed,
                                                    ]}
                                                    onPress={() => handlePayInApp(due)}
                                                    disabled={isPaying}
                                                >
                                                    {isPaying ? (
                                                        <ActivityIndicator color="#FFFFFF" size="small" />
                                                    ) : (
                                                        <>
                                                            <MaterialCommunityIcons
                                                                name="shield-check-outline"
                                                                size={17}
                                                                color="#FFFFFF"
                                                            />
                                                            <Text style={styles.payBtnText}>
                                                                {t('Pay')} ₹{Number(due.amount || 0).toLocaleString('en-IN')} {t('Now')}
                                                            </Text>
                                                        </>
                                                    )}
                                                </Pressable>
                                            </View>
                                        )}
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </View>
            </ScrollView>

            <Modal visible={Boolean(receiptDue)} transparent animationType="fade">
                <View style={styles.modalBg}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalTopBadge}>
                            <MaterialCommunityIcons name="check-decagram" size={38} color="#16A34A" />
                            <Text style={styles.modalTitle}>{t('Official Payment Receipt')}</Text>
                            <Text style={styles.modalSub}>{t('Society Maintenance Payment')}</Text>
                        </View>

                        <View style={styles.modalDivider} />

                        <View style={styles.modalRows}>
                            <View style={styles.modalRow}>
                                <Text style={styles.modalLabel}>{t('Receipt No')}</Text>
                                <Text style={styles.modalValue}>{receiptDue?.receiptNumber || '—'}</Text>
                            </View>
                            <View style={styles.modalRow}>
                                <Text style={styles.modalLabel}>{t('Flat Number')}</Text>
                                <Text style={styles.modalValue}>{receiptDue?.flatNo || '—'}</Text>
                            </View>
                            <View style={styles.modalRow}>
                                <Text style={styles.modalLabel}>{t('Billing Month')}</Text>
                                <Text style={styles.modalValue}>
                                    {formatMonthLabel(receiptDue?.month)} ({receiptDue?.month})
                                </Text>
                            </View>
                            <View style={styles.modalRow}>
                                <Text style={styles.modalLabel}>{t('Amount Paid')}</Text>
                                <Text style={styles.modalAmountValue}>
                                    ₹{Number(receiptDue?.amount || 0).toLocaleString('en-IN')}
                                </Text>
                            </View>
                            <View style={styles.modalRow}>
                                <Text style={styles.modalLabel}>{t('Payment Mode')}</Text>
                                <Text style={styles.modalValue}>{receiptDue?.paymentMode || 'IN_APP'}</Text>
                            </View>
                            <View style={styles.modalRow}>
                                <Text style={styles.modalLabel}>{t('Paid On')}</Text>
                                <Text style={styles.modalValue}>
                                    {receiptDue?.paidAt
                                        ? new Date(receiptDue.paidAt).toLocaleString()
                                        : t('Recorded')}
                                </Text>
                            </View>
                        </View>

                        <Pressable
                            style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
                            onPress={() => setReceiptDue(null)}
                        >
                            <Text style={styles.closeBtnText}>{t('Done')}</Text>
                        </Pressable>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { flex: 1 },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
        flexWrap: 'wrap',
    },
    heroTextWrap: { flex: 1, minWidth: 220, gap: 4 },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: '800',
        color: '#BFDBFE',
        letterSpacing: 0.8,
    },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DBEAFE', lineHeight: 19 },
    refreshBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
    },
    refreshBtnText: { color: '#1E3A8A', fontWeight: '700', fontSize: 13 },

    kpiRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    kpiTile: {
        flex: 1,
        minWidth: 140,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        padding: 12,
        gap: 2,
    },
    kpiLabel: { fontSize: 12, color: '#DBEAFE', fontWeight: '600' },
    kpiValue: { fontSize: 20, color: '#FFFFFF', fontWeight: '800' },

    filterBar: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    filterPill: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
    },
    filterPillActive: {
        backgroundColor: '#1E3A8A',
        borderColor: '#1E3A8A',
    },
    filterPillText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF' },

    loadingCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 36,
        alignItems: 'center',
        gap: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    loadingText: { fontSize: 13, color: '#64748B', fontWeight: '600' },

    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 36,
        alignItems: 'center',
        gap: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    emptyIconWrap: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 360 },

    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
    card: {
        flexGrow: 1,
        flexBasis: 360,
        minWidth: 280,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        gap: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 1,
    },
    cardPaid: { borderLeftColor: '#16A34A' },
    cardPending: { borderLeftColor: '#D97706' },

    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    cardTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    monthIconWrap: {
        width: 38,
        height: 38,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    monthIconPaid: { backgroundColor: '#DCFCE7' },
    monthIconPending: { backgroundColor: '#FEF3C7' },
    cardTitleText: { flex: 1 },
    monthLabel: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    flatSub: { fontSize: 12, color: '#64748B', marginTop: 1 },

    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgePaid: { backgroundColor: '#DCFCE7' },
    badgePending: { backgroundColor: '#FEF3C7' },
    badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
    badgeTextPaid: { color: '#15803D' },
    badgeTextPending: { color: '#B45309' },

    amountStrip: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    amountCaption: { fontSize: 13, fontWeight: '600', color: '#475569' },
    amountVal: { fontSize: 20, fontWeight: '800', color: '#0F172A' },

    receiptMetaBox: { gap: 8 },
    metaRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    metaLabel: { fontSize: 12, color: '#64748B', fontWeight: '600' },
    metaVal: { fontSize: 12, color: '#0F172A', fontWeight: '700', flexShrink: 1, textAlign: 'right' },

    receiptBtn: {
        marginTop: 4,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingVertical: 10,
        borderRadius: 10,
    },
    receiptBtnText: { color: '#1E3A8A', fontWeight: '700', fontSize: 13 },

    pendingBox: { gap: 10 },
    pendingHint: { fontSize: 12, color: '#64748B', lineHeight: 17 },
    payBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        paddingVertical: 12,
        borderRadius: 10,
    },
    payBtnDisabled: { opacity: 0.65 },
    payBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },

    modalBg: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalCard: {
        width: '100%',
        maxWidth: 440,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 24,
        gap: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.2,
        shadowRadius: 20,
        elevation: 8,
    },
    modalTopBadge: { alignItems: 'center', gap: 4 },
    modalTitle: { fontSize: 19, fontWeight: '800', color: '#0F172A', marginTop: 4 },
    modalSub: { fontSize: 12, color: '#64748B', fontWeight: '600' },
    modalDivider: { height: 1, backgroundColor: '#E2E8F0' },
    modalRows: { gap: 10 },
    modalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    modalLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
    modalValue: { fontSize: 13, color: '#0F172A', fontWeight: '700', textAlign: 'right', flexShrink: 1 },
    modalAmountValue: { fontSize: 16, color: '#15803D', fontWeight: '800' },
    closeBtn: {
        backgroundColor: '#1E3A8A',
        paddingVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
        marginTop: 4,
    },
    closeBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    pressed: { opacity: 0.85 },
});
