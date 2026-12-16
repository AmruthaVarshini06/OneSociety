import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    RefreshControl,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getMaintenanceAccounts, getMaintenanceDues } from '../../../src/services/society-help';
import { Stack, useRouter, useFocusEffect } from 'expo-router';
import { useAuthStore } from '../../../src/store/auth';
import { useTranslation } from 'react-i18next';

export default function SocietyHelpIndexScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const [pendingDue, setPendingDue] = useState(null);
    const [balanceRs, setBalanceRs] = useState(null);
    const [refreshing, setRefreshing] = useState(false);

    const loadData = async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        try {
            if (user?.role === 'resident') {
                const duesRes = await getMaintenanceDues();
                const duesList = Array.isArray(duesRes.data)
                    ? duesRes.data
                    : (duesRes.data?.dues || []);
                const pending = duesList.find((d) => d.status !== 'PAID');
                setPendingDue(pending || null);
            }
            const accRes = await getMaintenanceAccounts();
            setBalanceRs(Math.round((accRes.data.currentBalancePaise || 0) / 100));
        } catch {
        } finally {
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [])
    );

    const pendingAmountRs = pendingDue
        ? pendingDue.amountPaise
            ? Math.round(pendingDue.amountPaise / 100)
            : Number(pendingDue.amount || 0)
        : 0;

    const services = [
        {
            key: 'passes',
            tag: t('GATE ACCESS'),
            title: t('society_help.passes_title', 'Visitor Passes & QR'),
            desc: t(
                'society_help.passes_desc',
                'Create and share visitor QR passes with links, and track guest entry/exit times.'
            ),
            cta: t('Open Visitor Passes'),
            icon: 'qrcode-scan',
            iconBg: '#DBEAFE',
            iconColor: '#1E40AF',
            tagBg: '#EFF6FF',
            tagColor: '#1E3A8A',
            route: '/(app)/society-help/passes',
        },
        {
            key: 'maintenance',
            tag: t('TRANSPARENCY'),
            title: t('society_help.maintenance_title', 'Maintenance Money'),
            desc:
                (balanceRs !== null
                    ? `${t('society_help.fund_balance', 'Fund Balance')}: ₹${balanceRs.toLocaleString('en-IN')} • `
                    : '') +
                t('society_help.maintenance_desc', 'Every rupee with proof & queries.'),
            cta: t('View Fund & Bills'),
            icon: 'chart-pie',
            iconBg: '#DCFCE7',
            iconColor: '#15803D',
            tagBg: '#F0FDF4',
            tagColor: '#15803D',
            route: '/(app)/society-help/maintenance',
        },
        {
            key: 'events',
            tag: t('NEIGHBOURHOOD'),
            title: t('society_help.events_title', 'Community Events'),
            desc: t(
                'society_help.events_desc',
                'Announce birthdays, pujas, gatherings. Single guest pass with headcount alert.'
            ),
            cta: t('Browse Events'),
            icon: 'party-popper',
            iconBg: '#FEF3C7',
            iconColor: '#B45309',
            tagBg: '#FFFBEB',
            tagColor: '#B45309',
            route: '/(app)/society-help/events',
        },
    ];

    return (
        <View style={styles.screen}>
            <Stack.Screen options={{ title: t('Society Help') }} />
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadData(true)}
                        colors={['#1E3A8A']}
                    />
                }
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroTextWrap}>
                                <Text style={styles.heroEyebrow}>{t('ONE SOCIETY • SOCIETY HELP')}</Text>
                                <Text style={styles.heroTitle}>{t('Society Help & Services')}</Text>
                                <Text style={styles.heroSubtitle}>
                                    {t(
                                        'Issue visitor QR passes, inspect society maintenance funds with proof, and stay updated on community events.'
                                    )}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.refreshBtn}
                                onPress={() => loadData(true)}
                                disabled={refreshing}
                                activeOpacity={0.8}
                            >
                                <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiLabel}>
                                    {t('society_help.fund_balance', 'Fund Balance')}
                                </Text>
                                <Text style={styles.kpiValue}>
                                    {balanceRs !== null
                                        ? `₹${balanceRs.toLocaleString('en-IN')}`
                                        : t('common.loading', 'Loading...')}
                                </Text>
                            </View>

                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiLabel}>
                                    {user?.role === 'resident'
                                        ? t('Your Maintenance')
                                        : t('Active Modules')}
                                </Text>
                                <Text style={styles.kpiValue}>
                                    {user?.role === 'resident'
                                        ? pendingDue
                                            ? `₹${pendingAmountRs.toLocaleString('en-IN')} ${t('Due')}`
                                            : t('All Paid')
                                        : t('3 Services')}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {pendingDue ? (
                        <TouchableOpacity
                            style={styles.dueBanner}
                            onPress={() => router.push('/(app)/society-help/maintenance/pay')}
                            activeOpacity={0.85}
                        >
                            <View style={styles.dueIconBox}>
                                <MaterialCommunityIcons name="alert-circle" size={22} color="#B45309" />
                            </View>
                            <View style={styles.dueTextWrap}>
                                <Text style={styles.dueBannerTitle}>
                                    {t('society_help.maintenance_due', 'Maintenance Due')}:{' '}
                                    {pendingDue.billingMonth || pendingDue.month}
                                </Text>
                                <Text style={styles.dueBannerSub}>
                                    ₹{pendingAmountRs.toLocaleString('en-IN')}{' '}
                                    {t('society_help.pending_pay_receipt', 'pending • Pay now with receipt')}
                                </Text>
                            </View>
                            <View style={styles.payNowBtn}>
                                <Text style={styles.payNowText}>{t('society_help.pay_btn', 'Pay')}</Text>
                            </View>
                        </TouchableOpacity>
                    ) : null}

                    <View style={styles.sectionRow}>
                        <Text style={styles.sectionHeader}>
                            {t('society_help.services_header', 'Society Help Services')}
                        </Text>
                        <Text style={styles.sectionSub}>{t('Choose a module to continue')}</Text>
                    </View>

                    <View style={styles.cardsGrid}>
                        {services.map((item) => (
                            <TouchableOpacity
                                key={item.key}
                                style={styles.serviceCard}
                                onPress={() => router.push(item.route)}
                                activeOpacity={0.85}
                            >
                                <View style={styles.cardTopRow}>
                                    <View style={[styles.pillarIcon, { backgroundColor: item.iconBg }]}>
                                        <MaterialCommunityIcons
                                            name={item.icon}
                                            size={24}
                                            color={item.iconColor}
                                        />
                                    </View>
                                    <View style={[styles.tagPill, { backgroundColor: item.tagBg }]}>
                                        <Text style={[styles.tagText, { color: item.tagColor }]}>
                                            {item.tag}
                                        </Text>
                                    </View>
                                </View>

                                <Text style={styles.pillarTitle}>{item.title}</Text>
                                <Text style={styles.pillarDesc}>{item.desc}</Text>

                                <View style={styles.cardFooter}>
                                    <Text style={styles.cardCta}>{item.cta}</Text>
                                    <MaterialCommunityIcons
                                        name="arrow-right"
                                        size={18}
                                        color="#1E3A8A"
                                    />
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>

                    {user?.role === 'president' ? (
                        <View style={styles.presidentBox}>
                            <View style={styles.presHeader}>
                                <MaterialCommunityIcons name="shield-account" size={20} color="#1E3A8A" />
                                <Text style={styles.presidentBoxTitle}>
                                    {t('society_help.president_controls', 'President Controls')}
                                </Text>
                            </View>
                            <View style={styles.presBtnRow}>
                                <TouchableOpacity
                                    style={styles.presBtn}
                                    onPress={() =>
                                        router.push('/(app)/society-help/admin/maintenance-control')
                                    }
                                    activeOpacity={0.85}
                                >
                                    <MaterialCommunityIcons name="calculator" size={19} color="#1E3A8A" />
                                    <Text style={styles.presBtnText}>
                                        {t('society_help.record_expense', 'Record Expense / Payroll')}
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.presBtn}
                                    onPress={() => router.push('/(app)/society-help/admin/queries')}
                                    activeOpacity={0.85}
                                >
                                    <MaterialCommunityIcons
                                        name="comment-question"
                                        size={19}
                                        color="#1E3A8A"
                                    />
                                    <Text style={styles.presBtnText}>
                                        {t('society_help.resident_queries', 'Resident Queries')}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : null}
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: '#F1F5F9' },
    container: { flex: 1 },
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
    },
    heroTextWrap: { flex: 1 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1 },
    heroTitle: { fontSize: 24, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
    heroSubtitle: { fontSize: 13, color: '#DBEAFE', marginTop: 4, lineHeight: 19 },
    refreshBtn: {
        width: 38,
        height: 38,
        borderRadius: 11,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    kpiRow: { flexDirection: 'row', gap: 10 },
    kpiTile: {
        flex: 1,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
    },
    kpiLabel: { fontSize: 12, fontWeight: '700', color: '#DBEAFE' },
    kpiValue: { fontSize: 20, fontWeight: '900', color: '#FFFFFF', marginTop: 3 },

    dueBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFBEB',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#FDE68A',
        gap: 12,
    },
    dueIconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#FEF3C7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    dueTextWrap: { flex: 1 },
    dueBannerTitle: { fontSize: 14, fontWeight: '800', color: '#92400E' },
    dueBannerSub: { fontSize: 12, color: '#B45309', marginTop: 2 },
    payNowBtn: {
        backgroundColor: '#D97706',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 10,
    },
    payNowText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },

    sectionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        paddingHorizontal: 2,
        marginTop: 2,
    },
    sectionHeader: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    sectionSub: { fontSize: 12, fontWeight: '600', color: '#64748B' },

    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    serviceCard: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 250,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 2,
    },
    cardTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    pillarIcon: {
        width: 46,
        height: 46,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tagPill: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 7,
    },
    tagText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
    pillarTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    pillarDesc: {
        fontSize: 13,
        color: '#64748B',
        marginTop: 6,
        lineHeight: 19,
        flex: 1,
    },
    cardFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 16,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    cardCta: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },

    presidentBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        gap: 12,
    },
    presHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    presidentBoxTitle: { fontSize: 15, fontWeight: '800', color: '#1E3A8A' },
    presBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    presBtn: {
        flexGrow: 1,
        flexBasis: 220,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#EFF6FF',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    presBtnText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
});
