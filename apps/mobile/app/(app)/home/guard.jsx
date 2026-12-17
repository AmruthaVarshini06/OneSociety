import React, { useState, useEffect, useCallback } from 'react';
import {
    StyleSheet,
    ScrollView,
    View,
    TouchableOpacity,
    RefreshControl,
    ActivityIndicator,
} from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/store/auth';
import { getLiveGateDashboard } from '../../../src/services/society-help';

export default function GuardHomeScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const [headcount, setHeadcount] = useState(0);
    const [breakdown, setBreakdown] = useState({
        residentsInside: 0,
        visitorsInside: 0,
        providersInside: 0,
        deliveryInside: 0,
    });
    const [refreshing, setRefreshing] = useState(false);

    const loadGateSummary = useCallback(async () => {
        try {
            const res = await getLiveGateDashboard();
            const d = res.data || {};
            const total = d.totalPeopleInside ?? d.totalInside;
            if (total !== undefined) {
                setHeadcount(Number(total));
            }
            if (d.breakdown) {
                setBreakdown({
                    residentsInside: Number(d.breakdown.residentsInside || 0),
                    visitorsInside: Number(d.breakdown.visitorsInside || 0),
                    providersInside: Number(d.breakdown.providersInside || 0),
                    deliveryInside: Number(d.breakdown.deliveryInside || 0),
                });
            }
        } catch {
        } finally {
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadGateSummary();
    }, [loadGateSummary]);

    const onRefresh = () => {
        setRefreshing(true);
        loadGateSummary();
    };

    const guardName = user?.fullName || user?.username || 'Ramu Guard (Gate 1)';
    const societyLabel = user?.societyName || 'Green Valley Main Security Desk';

    const headcountTiles = [
        { label: t('Residents'), value: breakdown.residentsInside, dot: '#1D4ED8' },
        { label: t('Visitors'), value: breakdown.visitorsInside, dot: '#B45309' },
        { label: t('Providers'), value: breakdown.providersInside, dot: '#0F766E' },
        { label: t('Delivery'), value: breakdown.deliveryInside, dot: '#0284C7' },
    ];

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1E3A8A']} />}
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTop}>
                            <TouchableOpacity
                                style={styles.heroShieldBox}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/profile')}
                            >
                                <MaterialCommunityIcons name="shield-account" size={26} color="#FFFFFF" />
                            </TouchableOpacity>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.eyebrow}>{t('GATE SECURITY COMMAND')}</Text>
                                <Text style={styles.guardName}>{guardName}</Text>
                                <Text style={styles.subText}>
                                    {t('Gate 1')} • {societyLabel}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.headcountCard}>
                            <View style={styles.headcountHeader}>
                                <View style={styles.headcountTitleRow}>
                                    <View style={styles.liveDot} />
                                    <Text style={styles.headcountLabel}>{t('SOCIETY HEADCOUNT NOW:')}</Text>
                                </View>
                                <View style={styles.headcountRight}>
                                    <View style={styles.insidePill}>
                                        <Text style={styles.insidePillText}>
                                            {headcount} {t('People Inside')}
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.refreshIconBtn}
                                        activeOpacity={0.8}
                                        onPress={onRefresh}
                                        disabled={refreshing}
                                    >
                                        {refreshing ? (
                                            <ActivityIndicator size={14} color="#1E3A8A" />
                                        ) : (
                                            <MaterialCommunityIcons name="refresh" size={16} color="#1E3A8A" />
                                        )}
                                    </TouchableOpacity>
                                </View>
                            </View>

                            <View style={styles.breakdownGrid}>
                                {headcountTiles.map((item) => (
                                    <TouchableOpacity
                                        key={item.label}
                                        style={styles.breakdownTile}
                                        activeOpacity={0.85}
                                        onPress={() => router.push('/(app)/guard/currently-inside')}
                                    >
                                        <View style={[styles.tileDot, { backgroundColor: item.dot }]} />
                                        <Text style={styles.tileValue}>{item.value}</Text>
                                        <Text style={styles.tileLabel} numberOfLines={1}>
                                            {item.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    </View>

                    <View style={styles.sectionBlock}>
                        <Text style={styles.sectionTitle}>{t('QUICK SECURITY ACTIONS')}</Text>

                        <TouchableOpacity
                            style={styles.scanPassCard}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/guard/scan')}
                        >
                            <View style={styles.scanIconBox}>
                                <MaterialCommunityIcons name="qrcode-scan" size={22} color="#FFFFFF" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.scanTitle}>{t('Scan Pass')}</Text>
                                <Text style={styles.scanSub}>{t('Verify QR / Code')}</Text>
                            </View>
                            <MaterialCommunityIcons name="chevron-right" size={22} color="#64748B" />
                        </TouchableOpacity>

                        <View style={styles.twoActionRow}>
                            <TouchableOpacity
                                style={styles.halfActionCard}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/guard/manual-log')}
                            >
                                <View style={[styles.halfIconBox, { backgroundColor: '#E0F2FE' }]}>
                                    <MaterialCommunityIcons name="notebook-edit-outline" size={20} color="#0284C7" />
                                </View>
                                <Text style={styles.halfActionLabel}>{t('Visitor Notepad')}</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.halfActionCard}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/guard/currently-inside')}
                            >
                                <View style={[styles.halfIconBox, { backgroundColor: '#CCFBF1' }]}>
                                    <MaterialCommunityIcons name="account-group-outline" size={20} color="#0F766E" />
                                </View>
                                <Text style={styles.halfActionLabel}>{t('Inside (1-Tap Exit)')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View style={[styles.moduleCard, { borderLeftColor: '#1E3A8A' }]}>
                        <View style={styles.cardHeaderRow}>
                            <View style={[styles.iconBox, { backgroundColor: '#EEF2FF' }]}>
                                <MaterialCommunityIcons name="shield-lock-outline" size={22} color="#1E3A8A" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.cardTitle}>{t('Live Gate Security Stream')}</Text>
                                <Text style={styles.cardSubtitle}>{t('Real-time entry/exit logs & active pass scanner')}</Text>
                            </View>
                        </View>
                        <Text style={styles.cardBody}>
                            {t('View continuous gate events, smart direction suggestion, and live society headcount statistics.')}
                        </Text>
                        <TouchableOpacity
                            style={styles.navyFullBtn}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/guard/gate-dashboard')}
                        >
                            <MaterialCommunityIcons name="view-grid-outline" size={18} color="#FFFFFF" />
                            <Text style={styles.navyFullBtnText}>{t('Open Gate Dashboard')}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={[styles.moduleCard, { borderLeftColor: '#D97706' }]}>
                        <View style={styles.cardHeaderRow}>
                            <View style={[styles.iconBox, { backgroundColor: '#FEF3C7' }]}>
                                <MaterialCommunityIcons name="calendar-clock-outline" size={22} color="#D97706" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.cardTitle}>{t("Today's Society Events & Notes")}</Text>
                                <Text style={styles.cardSubtitle}>{t('Check flat guest numbers, sound limits & handover')}</Text>
                            </View>
                        </View>
                        <Text style={styles.cardBody}>
                            {t('Review gatherings past 22:00, monitor expected vehicle arrivals, and view official guard salary slips.')}
                        </Text>
                        <View style={styles.twoBtnRow}>
                            <TouchableOpacity
                                style={styles.outlineBtn}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/guard/events')}
                            >
                                <MaterialCommunityIcons name="calendar-outline" size={16} color="#D97706" />
                                <Text style={styles.outlineBtnText}>{t('Events')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.outlineBtn}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/guard/handover')}
                            >
                                <MaterialCommunityIcons name="swap-horizontal" size={16} color="#0284C7" />
                                <Text style={styles.outlineBtnText}>{t('Handover')}</Text>
                            </TouchableOpacity>
                        </View>
                        <TouchableOpacity
                            style={styles.mintFullBtn}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/guard/salary')}
                        >
                            <MaterialCommunityIcons name="cash-check" size={17} color="#0F766E" />
                            <Text style={styles.mintFullBtnText}>{t('My Salary')}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={[styles.moduleCard, { borderLeftColor: '#0F766E' }]}>
                        <View style={styles.cardHeaderRow}>
                            <View style={[styles.iconBox, { backgroundColor: '#CCFBF1' }]}>
                                <MaterialCommunityIcons name="truck-delivery-outline" size={22} color="#0F766E" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.cardTitle}>{t('Group Buying Gate Consignments')}</Text>
                                <Text style={styles.cardSubtitle}>{t('Accept supplier consignments & verify resident pickups')}</Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            style={styles.mintFullBtn}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/guard/deliveries')}
                        >
                            <MaterialCommunityIcons name="clipboard-check-outline" size={17} color="#0F766E" />
                            <Text style={styles.mintFullBtnText}>{t('Open Gate Deliveries & Pickups')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 820, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 18,
        gap: 14,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    heroShieldBox: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    eyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 1 },
    guardName: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    subText: { fontSize: 12, color: '#DBEAFE', marginTop: 2 },

    headcountCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 12,
        gap: 12,
    },
    headcountHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 8,
    },
    headcountTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#16A34A' },
    headcountLabel: { fontSize: 11, fontWeight: '800', color: '#334155', letterSpacing: 0.4 },
    headcountRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    insidePill: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    insidePillText: { fontSize: 12, fontWeight: '800', color: '#15803D' },
    refreshIconBtn: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    breakdownGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    breakdownTile: {
        flex: 1,
        minWidth: 74,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
        gap: 3,
    },
    tileDot: { width: 6, height: 6, borderRadius: 3 },
    tileValue: { fontSize: 17, fontWeight: '900', color: '#0F172A' },
    tileLabel: { fontSize: 11, fontWeight: '600', color: '#64748B' },

    sectionBlock: { gap: 10 },
    sectionTitle: { fontSize: 12, fontWeight: '800', color: '#64748B', letterSpacing: 1 },

    scanPassCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    scanIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#1E3A8A',
        alignItems: 'center',
        justifyContent: 'center',
    },
    scanTitle: { fontSize: 15, fontWeight: '800', color: '#1E3A8A' },
    scanSub: { fontSize: 12, color: '#1D4ED8', marginTop: 1 },

    twoActionRow: { flexDirection: 'row', gap: 10 },
    halfActionCard: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    halfIconBox: {
        width: 38,
        height: 38,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    halfActionLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },

    moduleCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        gap: 10,
    },
    cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    cardSubtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
    cardBody: { fontSize: 13, color: '#475569', lineHeight: 19 },

    navyFullBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 11,
        paddingVertical: 12,
        marginTop: 2,
    },
    navyFullBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },

    twoBtnRow: { flexDirection: 'row', gap: 10 },
    outlineBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingVertical: 11,
    },
    outlineBtnText: { fontSize: 13, fontWeight: '800', color: '#0F172A' },

    mintFullBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        borderRadius: 10,
        paddingVertical: 11,
    },
    mintFullBtnText: { fontSize: 13, fontWeight: '800', color: '#0F766E' },
});
