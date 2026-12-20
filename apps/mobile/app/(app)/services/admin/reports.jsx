import React, { useState } from 'react';
import {
    StyleSheet,
    ScrollView,
    View,
    RefreshControl,
    TouchableOpacity,
    ActivityIndicator,
} from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { getAdminReports } from '../../../../src/services/service-hub-admin';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../../src/components/TranslatedText';
import { translateIfKnown } from '../../../../src/i18n';

export default function AdminReportsScreen() {
    const { t } = useTranslation();
    const [tab, setTab] = useState('ACTIVE');

    const { data: reports, isLoading, isRefetching, refetch } = useQuery({
        queryKey: ['admin-reports-full'],
        queryFn: async () => {
            const res = await getAdminReports();
            return res.data;
        },
    });

    const activeServices = reports?.activeServices ?? [];
    const overduePayments = reports?.overduePayments ?? [];
    const byCategory = reports?.byCategory ?? [];

    const tabs = [
        { key: 'ACTIVE', label: `${t('Active')} (${activeServices.length})`, icon: 'file-check-outline' },
        { key: 'OVERDUE', label: `${t('Overdue')} (${overduePayments.length})`, icon: 'alert-circle-outline' },
        { key: 'CATEGORIES', label: `${t('Categories')} (${byCategory.length})`, icon: 'shape-outline' },
    ];

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={
                <RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={['#0284C7']} />
            }
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroTextCol}>
                            <Text style={styles.heroEyebrow}>{t('SKILLS MARKETPLACE • AUDIT & ANALYTICS')}</Text>
                            <Text style={styles.heroTitle}>{t('ServiceHub Reports & Audit')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Active society engagements, category distributions, and overdue audits.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.refreshBtn}
                            activeOpacity={0.85}
                            onPress={() => refetch()}
                            disabled={isRefetching}
                        >
                            {isRefetching ? (
                                <ActivityIndicator size={15} color="#E0F2FE" />
                            ) : (
                                <MaterialCommunityIcons name="refresh" size={17} color="#E0F2FE" />
                            )}
                            <Text style={styles.refreshBtnText}>{t('Refresh')}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.statsGrid}>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{activeServices.length}</Text>
                            <Text style={styles.statLabel}>{t('Active Agreements')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{overduePayments.length}</Text>
                            <Text style={styles.statLabel}>{t('Overdue Payments')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{byCategory.length}</Text>
                            <Text style={styles.statLabel}>{t('Verified Categories')}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.tabBar}>
                    {tabs.map((item) => {
                        const active = tab === item.key;
                        return (
                            <TouchableOpacity
                                key={item.key}
                                style={[styles.tabPill, active && styles.tabPillActive]}
                                activeOpacity={0.85}
                                onPress={() => setTab(item.key)}
                            >
                                <MaterialCommunityIcons
                                    name={item.icon}
                                    size={16}
                                    color={active ? '#FFFFFF' : '#475569'}
                                />
                                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                                    {item.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {isLoading ? (
                    <View style={styles.loadingBox}>
                        <ActivityIndicator size="large" color="#0284C7" />
                    </View>
                ) : null}

                {!isLoading && tab === 'ACTIVE' ? (
                    <View style={styles.listCol}>
                        {activeServices.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <View style={styles.emptyIconWrap}>
                                    <MaterialCommunityIcons name="file-document-outline" size={30} color="#64748B" />
                                </View>
                                <Text style={styles.emptyTitle}>{t('No Active Agreements')}</Text>
                                <Text style={styles.emptySub}>
                                    {t('No active locked service agreements.')}
                                </Text>
                            </View>
                        ) : (
                            activeServices.map((ag, idx) => {
                                const agId = ag._id || ag.id || idx;
                                const flatCode = ag.seekerFlatCode || ag.seeker_flat_code || ag.seeker_username || '—';
                                const providerName =
                                    ag.providerProfileId?.name || ag.provider_name || t('Provider');
                                const categoryName =
                                    ag.categorySlug || ag.category || t('General');
                                const workType = ag.workType || ag.work_type || 'RECURRING';
                                const ratePaise = Number(ag.pricePaise || ag.price_paise || 0);
                                const billingUnit = (ag.billingUnit || ag.billing_unit || 'MONTH').toLowerCase();

                                return (
                                    <View key={agId} style={[styles.itemCard, { borderLeftColor: '#0284C7' }]}>
                                        <View style={styles.cardHeader}>
                                            <View style={styles.identityRow}>
                                                <View style={[styles.iconBox, { backgroundColor: '#E0F2FE' }]}>
                                                    <MaterialCommunityIcons
                                                        name="file-sign"
                                                        size={20}
                                                        color="#0369A1"
                                                    />
                                                </View>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.cardTitle}>
                                                        {t('Flat')} {flatCode}
                                                    </Text>
                                                    <Text style={styles.cardSub}>
                                                        <TranslatedText style={styles.cardSub}>{providerName}</TranslatedText> • <TranslatedText style={styles.cardSub}>{categoryName}</TranslatedText>
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={[styles.badge, { backgroundColor: '#DCFCE7' }]}>
                                                <Text style={[styles.badgeText, { color: '#15803D' }]}>
                                                    {translateIfKnown(workType, t(workType))}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.infoGrid}>
                                            <View style={styles.infoTile}>
                                                <Text style={styles.infoLabel}>{t('Provider')}</Text>
                                                <TranslatedText style={styles.infoVal}>{providerName}</TranslatedText>
                                            </View>
                                            <View style={styles.infoTile}>
                                                <Text style={styles.infoLabel}>{t('Category')}</Text>
                                                <TranslatedText style={styles.infoVal}>{categoryName}</TranslatedText>
                                            </View>
                                            <View style={styles.infoTile}>
                                                <Text style={styles.infoLabel}>{t('Agreed Rate')}</Text>
                                                <Text style={[styles.infoVal, { color: '#15803D' }]}>
                                                    ₹{Math.round(ratePaise / 100)} / {translateIfKnown(billingUnit, t(billingUnit))}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </View>
                ) : null}

                {!isLoading && tab === 'OVERDUE' ? (
                    <View style={styles.listCol}>
                        {overduePayments.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <View style={[styles.emptyIconWrap, { backgroundColor: '#DCFCE7' }]}>
                                    <MaterialCommunityIcons name="check-decagram-outline" size={30} color="#15803D" />
                                </View>
                                <Text style={styles.emptyTitle}>{t('All Payments On Track')}</Text>
                                <Text style={styles.emptySub}>
                                    {t('Zero overdue payments in the society!')}
                                </Text>
                            </View>
                        ) : (
                            overduePayments.map((p, idx) => {
                                const pid = p._id || p.id || idx;
                                const amountRs = Math.round(Number(p.amountPaise || p.amount_paise || 0) / 100);
                                const endDate = p.windowEnd || p.due_date || p.created_at;
                                const seekerName = p.seeker_username || p.seekerName || t('Resident');
                                const providerName = p.provider_username || p.providerName || t('Provider');

                                return (
                                    <View key={pid} style={[styles.itemCard, { borderLeftColor: '#DC2626' }]}>
                                        <View style={styles.cardHeader}>
                                            <View style={styles.identityRow}>
                                                <View style={[styles.iconBox, { backgroundColor: '#FEE2E2' }]}>
                                                    <MaterialCommunityIcons
                                                        name="cash-remove"
                                                        size={20}
                                                        color="#DC2626"
                                                    />
                                                </View>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={[styles.cardTitle, { color: '#B91C1C' }]}>
                                                        {t('Overdue')}: ₹{amountRs}
                                                    </Text>
                                                    <Text style={styles.cardSub}>
                                                        <TranslatedText style={styles.cardSub}>{seekerName}</TranslatedText> → <TranslatedText style={styles.cardSub}>{providerName}</TranslatedText>
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={[styles.badge, { backgroundColor: '#FEE2E2' }]}>
                                                <Text style={[styles.badgeText, { color: '#B91C1C' }]}>
                                                    {t('OVERDUE')}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.alertBanner}>
                                            <MaterialCommunityIcons name="alert-outline" size={16} color="#B91C1C" />
                                            <Text style={styles.alertBannerText}>
                                                {endDate
                                                    ? `${t('Due Date')}: ${new Date(endDate).toLocaleDateString()} • `
                                                    : ''}
                                                {t('Reminder sent to resident. Society intervention may be initiated.')}
                                            </Text>
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </View>
                ) : null}

                {!isLoading && tab === 'CATEGORIES' ? (
                    <View style={styles.listCol}>
                        {byCategory.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <View style={styles.emptyIconWrap}>
                                    <MaterialCommunityIcons name="shape-outline" size={30} color="#64748B" />
                                </View>
                                <Text style={styles.emptyTitle}>{t('No Category Data')}</Text>
                                <Text style={styles.emptySub}>
                                    {t('Verified provider categories will appear here once approved.')}
                                </Text>
                            </View>
                        ) : (
                            byCategory.map((cat, idx) => {
                                const name = String(cat._id || cat.category || 'General').replace(/-/g, ' ');
                                const avgRateRs = cat.avgRate ? Math.round(Number(cat.avgRate) / 100) : 0;

                                return (
                                    <View key={cat._id || idx} style={[styles.itemCard, { borderLeftColor: '#1E3A8A' }]}>
                                        <View style={styles.cardHeader}>
                                            <View style={styles.identityRow}>
                                                <View style={[styles.iconBox, { backgroundColor: '#EFF6FF' }]}>
                                                    <MaterialCommunityIcons
                                                        name="briefcase-outline"
                                                        size={20}
                                                        color="#1E3A8A"
                                                    />
                                                </View>
                                                <View style={{ flex: 1 }}>
                                                    <TranslatedText style={[styles.cardTitle, { textTransform: 'capitalize' }]}>
                                                        {name}
                                                    </TranslatedText>
                                                    <Text style={styles.cardSub}>
                                                        {avgRateRs > 0
                                                            ? `${t('Avg. Hourly Rate')}: ₹${avgRateRs}`
                                                            : cat.avgRating
                                                              ? `${t('Average Rating')}: ★ ${Number(cat.avgRating).toFixed(1)} / 5`
                                                              : t('Verified Society Category')}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={[styles.badge, { backgroundColor: '#DCFCE7' }]}>
                                                <Text style={[styles.badgeText, { color: '#15803D' }]}>
                                                    {cat.count || 0} {t('Verified')}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </View>
                ) : null}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 48 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#0369A1',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#0C4A6E',
        shadowOpacity: 0.16,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroTextCol: { flex: 1, gap: 4 },
    heroEyebrow: { fontSize: 11, fontWeight: '700', color: '#BAE6FD', letterSpacing: 1 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#E0F2FE', lineHeight: 19 },
    refreshBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    refreshBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    statTile: {
        flexGrow: 1,
        flexBasis: 160,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        padding: 12,
        gap: 2,
    },
    statValue: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    statLabel: { fontSize: 11, fontWeight: '600', color: '#E0F2FE' },

    tabBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 5,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    tabPill: {
        flex: 1,
        minWidth: 120,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 10,
    },
    tabPillActive: { backgroundColor: '#0369A1' },
    tabText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    tabTextActive: { color: '#FFFFFF' },

    loadingBox: { paddingVertical: 40, alignItems: 'center' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    emptyIconWrap: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },

    listCol: { gap: 12 },
    itemCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        gap: 12,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
    iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    cardTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    cardSub: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 2 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeText: { fontSize: 11, fontWeight: '800' },

    infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    infoTile: {
        flex: 1,
        minWidth: 150,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 2,
    },
    infoLabel: { fontSize: 11, fontWeight: '600', color: '#64748B' },
    infoVal: { fontSize: 13, fontWeight: '700', color: '#0F172A' },

    alertBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 10,
        padding: 10,
    },
    alertBannerText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#991B1B' },
});
