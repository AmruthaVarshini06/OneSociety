import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getPresidentReports, getComplaintsFeed, getPresidentDashboard, downloadPresidentAuditReportPdf } from '../../../../src/services/complaints';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber, translateIfKnown } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';
import { downloadAuthenticatedPdf, getActivePdfLanguage } from '../../../../src/utils/downloadPdf';

const formatCategoryLabel = (raw) => {
    const str = String(raw || 'General').trim();
    if (str.toLowerCase().includes('clubhouse')) return 'Clubhouse & Gym';
    if (str === str.toUpperCase() && str.length > 2) {
        return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
    }
    return str;
};

const CATEGORY_META = [
    { match: 'security', icon: 'shield-account-outline', color: '#4F46E5', bg: '#EEF2FF' },
    { match: 'lift', icon: 'elevator-passenger-outline', color: '#D97706', bg: '#FEF3C7' },
    { match: 'clean', icon: 'broom', color: '#059669', bg: '#D1FAE5' },
    { match: 'electric', icon: 'lightning-bolt-outline', color: '#EA580C', bg: '#FFEDD5' },
    { match: 'water', icon: 'water-outline', color: '#0284C7', bg: '#E0F2FE' },
    { match: 'clubhouse', icon: 'pool', color: '#7C3AED', bg: '#F3E8FF' },
    { match: 'parking', icon: 'car-outline', color: '#475569', bg: '#F1F5F9' },
    { match: 'drain', icon: 'pipe-leak', color: '#0D9488', bg: '#CCFBF1' },
    { match: 'garden', icon: 'flower-outline', color: '#16A34A', bg: '#DCFCE7' },
    { match: 'fire', icon: 'fire-extinguisher', color: '#DC2626', bg: '#FEE2E2' },
];

const getCategoryVisual = (cat, index) => {
    const lower = String(cat || '').toLowerCase();
    const found = CATEGORY_META.find((m) => lower.includes(m.match));
    if (found) return found;
    const fallbacks = [
        { icon: 'wrench-outline', color: '#B45309', bg: '#FEF3C7' },
        { icon: 'tools', color: '#1D4ED8', bg: '#DBEAFE' },
        { icon: 'hammer-wrench', color: '#0F766E', bg: '#CCFBF1' },
    ];
    return fallbacks[index % fallbacks.length];
};
export default function ComplaintsReportsScreen() {
    const { t } = useTranslation();
    const accessToken = useAuthStore((s) => s.accessToken);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [reports, setReports] = useState(null);
    const [issues, setIssues] = useState([]);
    const [dashboard, setDashboard] = useState(null);
    const [authError, setAuthError] = useState(false);
    const [downloadingPdf, setDownloadingPdf] = useState(false);

    const handleDownloadAuditPdf = async () => {
        try {
            setDownloadingPdf(true);
            const lang = getActivePdfLanguage();
            await downloadAuthenticatedPdf({
                requestFn: () => downloadPresidentAuditReportPdf(lang),
                fallbackFilename: 'facility-audit-report.pdf',
                fallbackError: t('Failed to download report PDF.'),
            });
        } finally {
            setDownloadingPdf(false);
        }
    };

    const fetchReports = useCallback(async () => {
        if (!useAuthStore.getState().accessToken) {
            setLoading(false);
            setRefreshing(false);
            return;
        }
        try {
            setAuthError(false);
            const [repRes, feedRes, dashRes] = await Promise.all([
                getPresidentReports(),
                getComplaintsFeed().catch(() => ({ data: { feed: [] } })),
                getPresidentDashboard().catch(() => ({ data: null })),
            ]);
            setReports(repRes.data || {});
            setIssues(feedRes.data?.feed || []);
            setDashboard(dashRes.data || null);
        } catch (err) {
            if (err?.response?.status === 401) {
                setAuthError(true);
                setReports({});
            } else {
                console.warn('Failed to load reports:', err?.message || err);
                setReports((prev) => prev || {});
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        if (accessToken) {
            fetchReports();
        }
    }, [accessToken, fetchReports]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchReports();
    };

    if (loading || !reports) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#D97706" />
            </View>
        );
    }

    if (authError) {
        return (
            <View style={styles.centerContainer}>
                <View style={styles.authErrorCard}>
                    <MaterialCommunityIcons name="lock-alert-outline" size={32} color="#B45309" />
                    <Text style={styles.sectionTitle}>{t('Session Expired')}</Text>
                    <Text style={styles.emptyText}>
                        {t('Please sign in again or tap Retry to reload Reports & Audits.')}
                    </Text>
                    <TouchableOpacity style={styles.retryBtn} onPress={onRefresh}>
                        <Text style={styles.retryBtnText}>{t('Retry')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    const computeCategoryBreakdown = () => {
        const existing = reports.byCategory || {};
        if (Object.keys(existing).length > 0) return existing;
        const map = {};
        issues.forEach((i) => {
            const key = i.category || 'General';
            map[key] = (map[key] || 0) + 1;
        });
        return map;
    };

    const computeBlockBreakdown = () => {
        const existing = reports.byBlock || {};
        if (Object.keys(existing).length > 0) return existing;
        const map = {};
        issues.forEach((i) => {
            const area = `${i.location?.specificArea || ''} ${i.title || ''}`;
            const match = area.match(/Block\s+([A-Z0-9]+)/i);
            const block = match ? match[1].toUpperCase() : 'Common';
            map[block] = (map[block] || 0) + 1;
        });
        return map;
    };

    const byCategory = computeCategoryBreakdown();
    const byBlock = computeBlockBreakdown();
    const spendingByCategory = reports.spendingByCategory || {};
    const repeatAreas = reports.repeatProblemAreas || [];
    const vendorPerformance = reports.vendorPerformance || [];

    const totalIssues = dashboard?.totalIssuesCount || issues.length;
    const reopenedCount = issues.filter((i) => i.status === 'REOPENED').length;
    const reopenRate =
        typeof reports.reopenRatePercent === 'number'
            ? reports.reopenRatePercent
            : totalIssues > 0
              ? Math.round((reopenedCount / totalIssues) * 100)
              : 0;

    const totalSpentPaise =
        Object.values(spendingByCategory).reduce((acc, v) => acc + (Number(v) || 0), 0) ||
        dashboard?.totalSpentThisMonthPaise ||
        0;

    const categoryEntries = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
    const maxCategoryCount = Math.max(1, ...categoryEntries.map(([, c]) => c));
    const totalCategoryCount = Math.max(1, categoryEntries.reduce((acc, [, c]) => acc + c, 0));

    const spendingEntries = Object.entries(spendingByCategory).sort((a, b) => b[1] - a[1]);
    const maxSpendPaise = Math.max(1, ...spendingEntries.map(([, p]) => p));

    const blockEntries = Object.entries(byBlock).sort((a, b) => b[1] - a[1]);
    const maxBlockCount = Math.max(1, ...blockEntries.map(([, c]) => c));
    const totalBlockCount = Math.max(1, blockEntries.reduce((acc, [, c]) => acc + c, 0));
    const hasSecondaryAuditData =
        spendingEntries.length > 0 || repeatAreas.length > 0 || vendorPerformance.length > 0;

    const statusSummary = [
        { key: 'NEW', label: t('New'), color: '#4338CA', bg: '#EEF2FF', count: issues.filter((i) => i.status === 'NEW').length },
        { key: 'CONTACTED', label: t('Contacted'), color: '#0369A1', bg: '#E0F2FE', count: issues.filter((i) => i.status === 'CONTACTED').length },
        { key: 'IN_PROGRESS', label: t('In Progress'), color: '#B45309', bg: '#FEF3C7', count: issues.filter((i) => i.status === 'IN_PROGRESS').length },
        { key: 'SOLVED', label: t('Solved'), color: '#15803D', bg: '#DCFCE7', count: issues.filter((i) => i.status === 'SOLVED').length },
        { key: 'REOPENED', label: t('Reopened'), color: '#B91C1C', bg: '#FEE2E2', count: reopenedCount },
    ];

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#D97706']} />}
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroTextCol}>
                            <Text style={styles.heroEyebrow}>{t('FACILITY REPAIRS • AUDIT & ANALYTICS')}</Text>
                            <Text style={styles.heroTitle}>{t('Reports & Audits')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Track issue distribution, block hotspots, repair expenditure, and vendor SLA performance.')}
                            </Text>
                        </View>
                        <View style={{ gap: 8, alignItems: 'flex-end' }}>
                            <TouchableOpacity
                                style={styles.refreshBtn}
                                activeOpacity={0.85}
                                onPress={onRefresh}
                                disabled={refreshing}
                            >
                                {refreshing ? (
                                    <ActivityIndicator size={15} color="#FEF3C7" />
                                ) : (
                                    <MaterialCommunityIcons name="refresh" size={17} color="#FEF3C7" />
                                )}
                                <Text style={styles.refreshBtnText}>{t('Refresh')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.refreshBtn, { backgroundColor: '#15803D', borderColor: '#BBF7D0' }, downloadingPdf && { opacity: 0.7 }]}
                                activeOpacity={0.85}
                                onPress={handleDownloadAuditPdf}
                                disabled={downloadingPdf}
                            >
                                <MaterialCommunityIcons name="file-pdf-box" size={17} color="#FFFFFF" />
                                <Text style={[styles.refreshBtnText, { color: '#FFFFFF' }]}>
                                    {downloadingPdf ? t('Downloading...') : t('Download Audit Report (PDF)')}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View style={styles.statsGrid}>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{totalIssues}</Text>
                            <Text style={styles.statLabel}>{t('Total Issues')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{reopenRate}%</Text>
                            <Text style={styles.statLabel}>{t('Reopen Rate')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{repeatAreas.length}</Text>
                            <Text style={styles.statLabel}>{t('Repeat Areas')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>
                                ₹{Math.round(totalSpentPaise / 100).toLocaleString('en-IN')}
                            </Text>
                            <Text style={styles.statLabel}>{t('Total Repair Spend')}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.statusStrip}>
                    {statusSummary.map((st) => (
                        <View key={st.key} style={[styles.statusPill, { backgroundColor: st.bg }]}>
                            <Text style={[styles.statusPillCount, { color: st.color }]}>{st.count}</Text>
                            <Text style={[styles.statusPillLabel, { color: st.color }]}>{st.label}</Text>
                        </View>
                    ))}
                </View>

                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={[styles.sectionIconWrap, { backgroundColor: '#EEF2FF' }]}>
                            <MaterialCommunityIcons name="clock-outline" size={18} color="#4338CA" />
                        </View>
                        <View style={styles.sectionHeaderText}>
                            <Text style={styles.sectionTitle}>{t('Category Avg Resolution Time & Ratings')}</Text>
                            <Text style={styles.sectionSub}>{t('Live database averages per category (active vs total elapsed)')}</Text>
                        </View>
                    </View>
                    <View style={{ gap: 8, marginTop: 8 }}>
                        {(reports.categoryResolutionStats || []).map((cs) => (
                            <View key={cs.category} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#E2E8F0' }}>
                                <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F172A' }}>
                                        {translateIfKnown(cs.category, t(cs.category))} ({cs.resolvedCount}/{cs.totalComplaints} {t('resolved')} • {cs.overdueCount} {t('overdue')})
                                    </Text>
                                    <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                                        {t('Avg Total:')} {cs.avgResolutionHours !== null ? `${cs.avgResolutionHours}${t('h')}` : '—'} • {t('Active Work:')} {cs.avgActiveWorkHours !== null ? `${cs.avgActiveWorkHours}${t('h')}` : '—'}
                                    </Text>
                                </View>
                                <View style={{ backgroundColor: '#FFFBEB', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: '#FDE68A' }}>
                                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#B45309' }}>
                                        {cs.avgRating !== null ? `★ ${cs.avgRating} (${cs.ratingCount})` : t('No ratings')}
                                    </Text>
                                </View>
                            </View>
                        ))}
                    </View>
                </View>

                {vendorPerformance.length > 0 ? (
                    <View style={styles.sectionCard}>
                        <View style={styles.sectionHeader}>
                            <View style={[styles.sectionIconWrap, { backgroundColor: '#DCFCE7' }]}>
                                <MaterialCommunityIcons name="account-hard-hat" size={18} color="#15803D" />
                            </View>
                            <View style={styles.sectionHeaderText}>
                                <Text style={styles.sectionTitle}>{t('Service Provider Performance')}</Text>
                                <Text style={styles.sectionSub}>{t('Jobs completed, resolution time & resident ratings per worker')}</Text>
                            </View>
                        </View>
                        <View style={{ gap: 8, marginTop: 8 }}>
                            {vendorPerformance.map((v, idx) => (
                                <View key={v.providerUserId || idx} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#E2E8F0' }}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F172A' }}>
                                            <TranslatedText>{v.vendor}</TranslatedText> {v.category ? <>• {translateIfKnown(v.category, t(v.category))}</> : ''}
                                        </Text>
                                        <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                                            {v.jobs} {t('done')} / {v.activeJobs || 0} {t('active')}
                                            {v.avgResolutionHours !== null && v.avgResolutionHours !== undefined ? ` • ${t('Avg')} ${v.avgResolutionHours}${t('h')}` : ''}
                                        </Text>
                                    </View>
                                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#B45309' }}>
                                        {v.avgRating !== null && v.avgRating !== undefined ? `★ ${v.avgRating} (${v.ratingCount})` : '—'}
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </View>
                ) : null}

                <View style={styles.twoColGrid}>
                    <View style={styles.gridCard}>
                        <View style={styles.sectionHeader}>
                            <View style={[styles.sectionIconWrap, { backgroundColor: '#FEF3C7' }]}>
                                <MaterialCommunityIcons name="chart-bar" size={18} color="#B45309" />
                            </View>
                            <View style={styles.sectionHeaderText}>
                                <Text style={styles.sectionTitle}>{t('Issues by Category')}</Text>
                                <Text style={styles.sectionSub}>{t('Distribution of complaint clusters by trade')}</Text>
                            </View>
                        </View>

                        {categoryEntries.length === 0 ? (
                            <View style={styles.emptyBox}>
                                <MaterialCommunityIcons name="chart-box-outline" size={20} color="#64748B" />
                                <Text style={styles.emptyText}>{t('No issue categories recorded yet.')}</Text>
                            </View>
                        ) : (
                            <View style={styles.catRankedList}>
                                {categoryEntries.map(([cat, count], idx) => {
                                    const vis = getCategoryVisual(cat, idx);
                                    const barPct = Math.max(14, Math.round((count / maxCategoryCount) * 100));
                                    const sharePct = Math.round((count / totalCategoryCount) * 100);
                                    return (
                                        <View key={idx} style={styles.catRankedRow}>
                                            <View style={[styles.catRankedIcon, { backgroundColor: vis.bg }]}>
                                                <MaterialCommunityIcons name={vis.icon} size={17} color={vis.color} />
                                            </View>
                                            <View style={styles.catRankedMid}>
                                                <Text style={styles.catRankedName} numberOfLines={1}>
                                                    {t(formatCategoryLabel(cat))}
                                                </Text>
                                                <View style={styles.catRankedTrack}>
                                                    <View
                                                        style={[
                                                            styles.catRankedFill,
                                                            { width: `${barPct}%`, backgroundColor: vis.color },
                                                        ]}
                                                    />
                                                </View>
                                            </View>
                                            <View style={styles.catRankedRight}>
                                                <Text style={styles.catRankedCount}>{count}</Text>
                                                <View style={[styles.catSharePill, { backgroundColor: vis.bg }]}>
                                                    <Text style={[styles.catShareText, { color: vis.color }]}>
                                                        {sharePct}%
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </View>

                    <View style={styles.gridCard}>
                        <View style={styles.sectionHeader}>
                            <View style={[styles.sectionIconWrap, { backgroundColor: '#DBEAFE' }]}>
                                <MaterialCommunityIcons name="office-building-outline" size={18} color="#1D4ED8" />
                            </View>
                            <View style={styles.sectionHeaderText}>
                                <Text style={styles.sectionTitle}>{t('Issues by Block')}</Text>
                                <Text style={styles.sectionSub}>{t('Volume across residential blocks & common zones')}</Text>
                            </View>
                        </View>

                        {blockEntries.length === 0 ? (
                            <View style={styles.emptyBox}>
                                <MaterialCommunityIcons name="home-city-outline" size={20} color="#64748B" />
                                <Text style={styles.emptyText}>{t('No block data available yet.')}</Text>
                            </View>
                        ) : (
                            <View style={styles.catRankedList}>
                                {blockEntries.map(([block, count], idx) => {
                                    const barPct = Math.max(14, Math.round((count / maxBlockCount) * 100));
                                    const sharePct = Math.round((count / totalBlockCount) * 100);
                                    const isCommon = block === 'Common';
                                    const color = isCommon ? '#1D4ED8' : '#0284C7';
                                    const bg = isCommon ? '#DBEAFE' : '#E0F2FE';
                                    return (
                                        <View key={idx} style={styles.catRankedRow}>
                                            <View style={[styles.catRankedIcon, { backgroundColor: bg }]}>
                                                <MaterialCommunityIcons
                                                    name={isCommon ? 'home-city-outline' : 'office-building-outline'}
                                                    size={17}
                                                    color={color}
                                                />
                                            </View>
                                            <View style={styles.catRankedMid}>
                                                <Text style={styles.catRankedName} numberOfLines={1}>
                                                    {isCommon ? t('Common Areas') : t('Block {{block}}', { block })}
                                                </Text>
                                                <View style={styles.catRankedTrack}>
                                                    <View
                                                        style={[
                                                            styles.catRankedFill,
                                                            { width: `${barPct}%`, backgroundColor: color },
                                                        ]}
                                                    />
                                                </View>
                                            </View>
                                            <View style={styles.catRankedRight}>
                                                <Text style={styles.catRankedCount}>{count}</Text>
                                                <View style={[styles.catSharePill, { backgroundColor: bg }]}>
                                                    <Text style={[styles.catShareText, { color }]}>
                                                        {sharePct}%
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </View>
                </View>

                {!hasSecondaryAuditData ? (
                    <View style={styles.sectionCard}>
                        <View style={styles.sectionHeader}>
                            <View style={[styles.sectionIconWrap, { backgroundColor: '#DCFCE7' }]}>
                                <MaterialCommunityIcons name="clipboard-check-outline" size={18} color="#15803D" />
                            </View>
                            <View style={styles.sectionHeaderText}>
                                <Text style={styles.sectionTitle}>{t('Spending, Hotspots & Vendor Audit')}</Text>
                                <Text style={styles.sectionSub}>
                                    {t('Repair expenses, repeat problem areas, and vendor SLA metrics')}
                                </Text>
                            </View>
                        </View>
                        <View style={styles.emptyBox}>
                            <MaterialCommunityIcons name="check-circle-outline" size={20} color="#16A34A" />
                            <Text style={styles.emptyText}>
                                {t('No repair expenses, repeat hotspots, or vendor audits recorded yet.')}
                            </Text>
                        </View>
                    </View>
                ) : (
                    <>
                        <View style={styles.twoColGrid}>
                            <View style={styles.gridCard}>
                                <View style={styles.sectionHeader}>
                                    <View style={[styles.sectionIconWrap, { backgroundColor: '#DCFCE7' }]}>
                                        <MaterialCommunityIcons name="cash-multiple" size={18} color="#15803D" />
                                    </View>
                                    <View style={styles.sectionHeaderText}>
                                        <Text style={styles.sectionTitle}>{t('Repair Spending by Category')}</Text>
                                        <Text style={styles.sectionSub}>{t('Verified repair payouts by trade')}</Text>
                                    </View>
                                </View>

                                {spendingEntries.length === 0 ? (
                                    <View style={styles.emptyBox}>
                                        <MaterialCommunityIcons name="receipt-text-outline" size={20} color="#64748B" />
                                        <Text style={styles.emptyText}>{t('No repair expenses recorded yet.')}</Text>
                                    </View>
                                ) : (
                                    <View style={styles.barsList}>
                                        {spendingEntries.map(([cat, paise], idx) => {
                                            const pct = Math.max(10, Math.round((paise / maxSpendPaise) * 100));
                                            return (
                                                <View key={idx} style={styles.barItem}>
                                                    <View style={styles.barLabelRow}>
                                                        <Text style={styles.barLabel}>{t(formatCategoryLabel(cat))}</Text>
                                                        <Text style={styles.spendVal}>
                                                            ₹{Math.round(paise / 100).toLocaleString('en-IN')}
                                                        </Text>
                                                    </View>
                                                    <View style={styles.barTrack}>
                                                        <View style={[styles.barFillGreen, { width: `${pct}%` }]} />
                                                    </View>
                                                </View>
                                            );
                                        })}
                                    </View>
                                )}
                            </View>

                            <View style={styles.gridCard}>
                                <View style={styles.sectionHeader}>
                                    <View style={[styles.sectionIconWrap, { backgroundColor: '#FEE2E2' }]}>
                                        <MaterialCommunityIcons name="repeat" size={18} color="#B91C1C" />
                                    </View>
                                    <View style={styles.sectionHeaderText}>
                                        <Text style={styles.sectionTitle}>{t('Repeat Problem Areas')}</Text>
                                        <Text style={styles.sectionSub}>{t('Hotspots needing structural fixes')}</Text>
                                    </View>
                                </View>

                                {repeatAreas.length === 0 ? (
                                    <View style={styles.emptyBox}>
                                        <MaterialCommunityIcons name="check-circle-outline" size={20} color="#16A34A" />
                                        <Text style={styles.emptyText}>{t('No repeat hotspot areas detected.')}</Text>
                                    </View>
                                ) : (
                                    <View style={styles.barsList}>
                                        {repeatAreas.map((item, idx) => (
                                            <View key={idx} style={styles.repeatItem}>
                                                <View style={styles.repeatLeft}>
                                                    <View style={styles.repeatTitleRow}>
                                                        <MaterialCommunityIcons name="map-marker-alert-outline" size={15} color="#B91C1C" />
                                                        <TranslatedText style={styles.repeatArea}>{item.area}</TranslatedText>
                                                    </View>
                                                    <Text style={styles.repeatCat}>
                                                        {t('Category: {{category}}', { category: t(formatCategoryLabel(item.category)) })}
                                                    </Text>
                                                </View>
                                                <View style={styles.repeatBadge}>
                                                    <Text style={styles.repeatBadgeText}>
                                                        {t('{{count}} reports', { count: item.count })}
                                                    </Text>
                                                </View>
                                            </View>
                                        ))}
                                    </View>
                                )}
                            </View>
                        </View>

                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeader}>
                                <View style={[styles.sectionIconWrap, { backgroundColor: '#F3E8FF' }]}>
                                    <MaterialCommunityIcons name="account-hard-hat" size={18} color="#7E22CE" />
                                </View>
                                <View style={styles.sectionHeaderText}>
                                    <Text style={styles.sectionTitle}>{t('Vendor Performance Audit')}</Text>
                                    <Text style={styles.sectionSub}>{t('Resolution speed and reopen rate per assigned vendor')}</Text>
                                </View>
                            </View>

                            {vendorPerformance.length === 0 ? (
                                <View style={styles.emptyBox}>
                                    <MaterialCommunityIcons name="wrench-clock" size={20} color="#64748B" />
                                    <Text style={styles.emptyText}>{t('No vendor jobs completed yet.')}</Text>
                                </View>
                            ) : (
                                vendorPerformance.map((v, idx) => (
                                    <View key={idx} style={styles.vendorAuditRow}>
                                        <View style={styles.vendorAuditLeft}>
                                            <TranslatedText style={styles.vendorAuditName}>{v.vendor}</TranslatedText>
                                            <Text style={styles.vendorAuditStats}>
                                                {t('Avg resolution: {{days}}d • Reopen rate: {{rate}}%', {
                                                    days: v.avgDaysToSolve,
                                                    rate: v.reopenRate,
                                                })}
                                            </Text>
                                        </View>
                                        <View style={styles.vendorJobsBadge}>
                                            <Text style={styles.vendorJobsText}>{t('{{count}} jobs', { count: v.jobs })}</Text>
                                        </View>
                                    </View>
                                ))
                            )}
                        </View>
                    </>
                )}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent', padding: 16 },
    authErrorCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 24,
        alignItems: 'center',
        gap: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        maxWidth: 400,
        width: '100%',
    },
    retryBtn: { backgroundColor: '#D97706', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, marginTop: 4 },
    retryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
    content: { padding: 16, paddingBottom: 60 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#B45309',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#78350F',
        shadowOpacity: 0.16,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroTextCol: { flex: 1 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#FDE68A', letterSpacing: 0.8, marginBottom: 4 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginBottom: 4 },
    heroSub: { fontSize: 13, color: '#FEF3C7', lineHeight: 19 },
    refreshBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.18)',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.22)',
    },
    refreshBtnText: { fontSize: 12, fontWeight: '700', color: '#FEF3C7' },

    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    statTile: {
        flex: 1,
        minWidth: 140,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 11,
        paddingHorizontal: 14,
    },
    statValue: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
    statLabel: { fontSize: 11, fontWeight: '600', color: '#FEF3C7', marginTop: 2 },

    statusStrip: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    statusPill: {
        flex: 1,
        minWidth: 96,
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 10,
        alignItems: 'center',
        gap: 2,
    },
    statusPillCount: { fontSize: 16, fontWeight: '800' },
    statusPillLabel: { fontSize: 11, fontWeight: '700' },

    twoColGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
    gridCard: {
        flexGrow: 1,
        flexBasis: 300,
        minWidth: 260,
        maxWidth: '100%',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    sectionHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    sectionIconWrap: { width: 38, height: 38, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
    sectionHeaderText: { flex: 1, gap: 2 },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    sectionSub: { fontSize: 12, color: '#64748B', lineHeight: 17 },

    emptyBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    emptyText: { fontSize: 13, color: '#64748B', flex: 1 },

    catRankedList: { gap: 8 },
    catRankedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        paddingVertical: 9,
        paddingHorizontal: 11,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    catRankedIcon: { width: 34, height: 34, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
    catRankedMid: { flex: 1, gap: 5 },
    catRankedName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
    catRankedTrack: { height: 6, backgroundColor: '#E2E8F0', borderRadius: 999, overflow: 'hidden' },
    catRankedFill: { height: '100%', borderRadius: 999 },
    catRankedRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    catRankedCount: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    catSharePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
    catShareText: { fontSize: 11, fontWeight: '800' },

    barsList: { gap: 11 },
    barItem: { gap: 5 },
    barLabelRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    barLabel: { fontSize: 13, fontWeight: '700', color: '#1E293B', flex: 1, minWidth: 100 },
    barMetaRight: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    sharePctText: { fontSize: 11, fontWeight: '600', color: '#64748B' },
    spendVal: { fontSize: 13, fontWeight: '800', color: '#15803D' },
    countBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999 },
    countBadgeText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
    barTrack: { height: 8, backgroundColor: '#F1F5F9', borderRadius: 999, overflow: 'hidden' },
    barFillAmber: { height: '100%', backgroundColor: '#D97706', borderRadius: 999 },
    barFillGreen: { height: '100%', backgroundColor: '#16A34A', borderRadius: 999 },

    blockGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    blockItem: {
        flexGrow: 1,
        minWidth: 130,
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 4,
    },
    blockTopRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
    blockName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    blockCountPill: { backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
    blockCountPillText: { fontSize: 11, fontWeight: '800', color: '#1D4ED8' },
    blockCount: { fontSize: 12, fontWeight: '500', color: '#64748B' },

    repeatItem: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        padding: 12,
        borderRadius: 12,
        gap: 10,
    },
    repeatLeft: { flex: 1, minWidth: 150, gap: 3 },
    repeatTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    repeatArea: { fontSize: 14, fontWeight: '700', color: '#0F172A', flexShrink: 1 },
    repeatCat: { fontSize: 12, color: '#64748B' },
    repeatBadge: { backgroundColor: '#FEE2E2', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    repeatBadgeText: { fontSize: 12, fontWeight: '800', color: '#B91C1C' },

    vendorAuditRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        padding: 12,
        borderRadius: 12,
        gap: 10,
    },
    vendorAuditLeft: { flex: 1, minWidth: 150, gap: 2 },
    vendorAuditName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    vendorAuditStats: { fontSize: 12, color: '#64748B' },
    vendorJobsBadge: { backgroundColor: '#F3E8FF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    vendorJobsText: { fontSize: 12, fontWeight: '700', color: '#7E22CE' },
});
