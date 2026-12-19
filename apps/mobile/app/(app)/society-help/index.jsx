import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getMaintenanceAccounts, getMaintenanceDues } from '../../../src/services/society-help';
import { useRouter, useFocusEffect } from 'expo-router';
import { useAuthStore } from '../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '../../../src/i18n';

export default function SocietyHelpIndexScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const [pendingDue, setPendingDue] = useState(null);
    const [balanceRs, setBalanceRs] = useState(null);

    const loadData = async () => {
        try {
            if (user?.role === 'resident') {
                const duesRes = await getMaintenanceDues();
                const duesList = Array.isArray(duesRes.data) ? duesRes.data : duesRes.data?.dues || [];
                const pending = duesList.find((d) => d.status !== 'PAID');
                setPendingDue(pending || null);
            }
            const accRes = await getMaintenanceAccounts();
            setBalanceRs(Math.round((accRes.data.currentBalancePaise || 0) / 100));
        } catch {
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [])
    );

    const services = [
        {
            title: t('Visitor Management'),
            category: t('APPROVALS & HISTORY'),
            desc: t('Approve or reject gate visitors with live photo, track currently inside visitors, and search history.'),
            icon: 'shield-account-outline',
            accent: '#0F766E',
            iconBg: '#CCFBF1',
            cta: t('Open Visitor Management'),
            route: '/(app)/society-help/visitor-management',
        },
        ...(user?.role === 'resident'
            ? [{
                title: t('Family Members'),
                category: t('SECONDARY APPROVERS'),
                desc: t('Add secondary family member accounts with independent login for automatic 2-minute escalation.'),
                icon: 'account-multiple-plus-outline',
                accent: '#4338CA',
                iconBg: '#EEF2FF',
                cta: t('Manage Family Members'),
                route: '/(app)/society-help/family-members',
            }]
            : []),
        {
            title: t('Visitor Passes & QR'),
            category: t('GATE ACCESS'),
            desc: t('Create pre-approved guest QR passes with date & time windows and track visitor entry/exit times.'),
            icon: 'qrcode-scan',
            accent: '#1D4ED8',
            iconBg: '#EFF6FF',
            cta: t('Manage Passes'),
            route: '/(app)/society-help/passes',
        },
        {
            title: t('society_help.maintenance_title', 'Maintenance Money'),
            category: t('TRANSPARENCY LEDGER'),
            desc:
                balanceRs !== null
                    ? `${t('society_help.fund_balance', 'Fund Balance')}: ₹${formatLocaleNumber(balanceRs)} • ${t('society_help.maintenance_desc', 'Every rupee with proof & queries.')}`
                    : t('society_help.maintenance_desc', 'Every rupee with proof & queries.'),
            icon: 'chart-pie',
            accent: '#15803D',
            iconBg: '#DCFCE7',
            cta: t('View Accounts'),
            route: '/(app)/society-help/maintenance',
        },
        {
            title: t('society_help.events_title', 'Community Events'),
            category: t('CELEBRATIONS & GUESTS'),
            desc: t(
                'society_help.events_desc',
                'Announce birthdays, pujas, gatherings. Single guest pass with headcount alert.'
            ),
            icon: 'party-popper',
            accent: '#D97706',
            iconBg: '#FEF3C7',
            cta: t('Browse Events'),
            route: '/(app)/society-help/events',
        },
    ];

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroIconWrap}>
                            <MaterialCommunityIcons name="shield-home-outline" size={26} color="#FFFFFF" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.heroEyebrow}>{t('SOCIETY HUB • GATE, ACCOUNTS & EVENTS')}</Text>
                            <Text style={styles.heroTitle}>{t('Society Help')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Manage visitor QR passes, inspect society finances, and coordinate community events.')}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.heroStatsRow}>
                        <TouchableOpacity
                            style={styles.heroStatTile}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/society-help/maintenance')}
                        >
                            <MaterialCommunityIcons name="wallet-outline" size={18} color="#86EFAC" />
                            <View>
                                <Text style={styles.heroStatLabel}>{t('Society Fund Balance')}</Text>
                                <Text style={styles.heroStatValue}>
                                    {balanceRs !== null ? `₹${formatLocaleNumber(balanceRs)}` : t('Loading...')}
                                </Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.heroStatTile}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/society-help/passes')}
                        >
                            <MaterialCommunityIcons name="ticket-account" size={18} color="#93C5FD" />
                            <View>
                                <Text style={styles.heroStatLabel}>{t('Guest Entry')}</Text>
                                <Text style={styles.heroStatValue}>{t('Visitor Passes & QR')}</Text>
                            </View>
                        </TouchableOpacity>
                    </View>
                </View>

                {pendingDue ? (
                    <TouchableOpacity
                        style={styles.dueBanner}
                        activeOpacity={0.85}
                        onPress={() => router.push('/(app)/society-help/maintenance/pay')}
                    >
                        <View style={styles.dueIconBox}>
                            <MaterialCommunityIcons name="alert-circle-outline" size={22} color="#D97706" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.dueBannerTitle}>
                                {t('society_help.maintenance_due', 'Maintenance Due')}: {pendingDue.billingMonth}
                            </Text>
                            <Text style={styles.dueBannerSub}>
                                ₹{formatLocaleNumber(pendingDue.amountPaise / 100)}{' '}
                                {t('society_help.pending_pay_receipt', 'pending • Pay now with receipt')}
                            </Text>
                        </View>
                        <View style={styles.payNowBtn}>
                            <Text style={styles.payNowText}>{t('society_help.pay_btn', 'Pay')}</Text>
                        </View>
                    </TouchableOpacity>
                ) : null}

                <Text style={styles.sectionHeader}>{t('society_help.services_header', 'Society Help Services')}</Text>

                <View style={styles.cardsGrid}>
                    {services.map((item) => (
                        <TouchableOpacity
                            key={item.route}
                            style={[styles.serviceCard, { borderLeftColor: item.accent }]}
                            activeOpacity={0.85}
                            onPress={() => router.push(item.route)}
                        >
                            <View style={styles.cardTopRow}>
                                <View style={[styles.pillarIcon, { backgroundColor: item.iconBg }]}>
                                    <MaterialCommunityIcons name={item.icon} size={24} color={item.accent} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.cardCategory, { color: item.accent }]}>{item.category}</Text>
                                    <Text style={styles.pillarTitle}>{item.title}</Text>
                                </View>
                            </View>

                            <Text style={styles.pillarDesc}>{item.desc}</Text>

                            <View style={[styles.cardCtaBtn, { backgroundColor: item.iconBg }]}>
                                <Text style={[styles.cardCtaText, { color: item.accent }]}>{item.cta}</Text>
                                <MaterialCommunityIcons name="arrow-right" size={16} color={item.accent} />
                            </View>
                        </TouchableOpacity>
                    ))}
                </View>

                {user?.role === 'president' ? (
                    <View style={styles.presidentBox}>
                        <Text style={styles.presidentBoxTitle}>
                            {t('society_help.president_controls', 'President Controls')}
                        </Text>
                        <View style={styles.presBtnRow}>
                            <TouchableOpacity
                                style={styles.presBtn}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/society-help/admin/maintenance-control')}
                            >
                                <MaterialCommunityIcons name="calculator" size={18} color="#1E3A8A" />
                                <Text style={styles.presBtnText}>
                                    {t('society_help.record_expense', 'Record Expense / Payroll')}
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.presBtn}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/society-help/admin/queries')}
                            >
                                <MaterialCommunityIcons name="comment-question-outline" size={18} color="#1E3A8A" />
                                <Text style={styles.presBtnText}>
                                    {t('society_help.resident_queries', 'Resident Queries')}
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.presBtn}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/society-help/admin/visitor-monitoring')}
                            >
                                <MaterialCommunityIcons name="shield-alert-outline" size={18} color="#1E3A8A" />
                                <Text style={styles.presBtnText}>
                                    {t('Escalated Visitors & Gate Log')}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : null}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: 14 },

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
    heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    heroIconWrap: {
        width: 50,
        height: 50,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 1 },
    heroTitle: { fontSize: 23, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 2, lineHeight: 18 },
    heroStatsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    heroStatTile: {
        flex: 1,
        minWidth: 180,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    heroStatLabel: { fontSize: 11, fontWeight: '600', color: '#BFDBFE' },
    heroStatValue: { fontSize: 15, fontWeight: '800', color: '#FFFFFF', marginTop: 1 },

    dueBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#FFFBEB',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    dueIconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#FEF3C7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    dueBannerTitle: { fontSize: 14, fontWeight: '800', color: '#92400E' },
    dueBannerSub: { fontSize: 12, color: '#B45309', marginTop: 2 },
    payNowBtn: {
        backgroundColor: '#D97706',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 10,
    },
    payNowText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },

    sectionHeader: { fontSize: 12, fontWeight: '800', color: '#64748B', letterSpacing: 1, textTransform: 'uppercase' },

    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    serviceCard: {
        flexGrow: 1,
        flexBasis: 260,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        justifyContent: 'space-between',
        gap: 12,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 1,
    },
    cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    pillarIcon: { width: 46, height: 46, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
    cardCategory: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
    pillarTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginTop: 2 },
    pillarDesc: { fontSize: 13, color: '#475569', lineHeight: 19 },
    cardCtaBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 10,
    },
    cardCtaText: { fontSize: 13, fontWeight: '800' },

    presidentBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    presidentBoxTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    presBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    presBtn: {
        flex: 1,
        minWidth: 200,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#EFF6FF',
        borderRadius: 11,
        paddingVertical: 11,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        gap: 7,
    },
    presBtnText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
});
