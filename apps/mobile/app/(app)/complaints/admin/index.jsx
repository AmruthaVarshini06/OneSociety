import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, TextInput, Modal, Image } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { getPresidentDashboard, getComplaintsFeed, getClusterDetails } from '../../../../src/services/complaints';
import apiClient from '../../../../src/api/client';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime, translateIfKnown } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';

const PRIORITY_STYLES = {
    CRITICAL: { color: '#B91C1C', bg: '#FEE2E2', border: '#FECACA' },
    HIGH: { color: '#B45309', bg: '#FEF3C7', border: '#FDE68A' },
    MEDIUM: { color: '#1D4ED8', bg: '#DBEAFE', border: '#BFDBFE' },
    LOW: { color: '#475569', bg: '#F1F5F9', border: '#E2E8F0' },
};

const STATUS_STYLES = {
    NEW: { color: '#4338CA', bg: '#EEF2FF' },
    REOPENED: { color: '#B91C1C', bg: '#FEE2E2' },
    CONTACTED: { color: '#0369A1', bg: '#E0F2FE' },
    IN_PROGRESS: { color: '#B45309', bg: '#FEF3C7' },
    SOLVED: { color: '#15803D', bg: '#DCFCE7' },
};

const PRIORITY_RANK = {
    CRITICAL: 4,
    HIGH: 3,
    MEDIUM: 2,
    LOW: 1,
};

const sortByPriority = (a, b) => {
    const rankDiff = (PRIORITY_RANK[b.priorityLevel] || 0) - (PRIORITY_RANK[a.priorityLevel] || 0);
    if (rankDiff !== 0) return rankDiff;
    const scoreDiff = (b.priorityScore || 0) - (a.priorityScore || 0);
    if (scoreDiff !== 0) return scoreDiff;
    const reportDiff = (b.reportCount || 0) - (a.reportCount || 0);
    if (reportDiff !== 0) return reportDiff;
    return (b.daysOpen || 0) - (a.daysOpen || 0);
};

export default function PresidentComplaintsCenter() {
    const { t, i18n } = useTranslation();
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [metrics, setMetrics] = useState(null);
    const [issues, setIssues] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [queueFilter, setQueueFilter] = useState('ALL');
    const [reportersModalItem, setReportersModalItem] = useState(null);
    const [reportersDetail, setReportersDetail] = useState(null);
    const [reportersLoading, setReportersLoading] = useState(false);
    const [reportersError, setReportersError] = useState('');

    const handleOpenReporters = async (item) => {
        setReportersModalItem(item);
        setReportersDetail(null);
        setReportersError('');
        setReportersLoading(true);
        try {
            const res = await getClusterDetails(item._id);
            setReportersDetail(res.data);
        } catch (err) {
            setReportersError(err.response?.data?.error || t('Failed to load resident report details.'));
        } finally {
            setReportersLoading(false);
        }
    };

    const fetchData = useCallback(async () => {
        try {
            const [dashRes, feedRes] = await Promise.all([
                getPresidentDashboard(),
                getComplaintsFeed(),
            ]);
            setMetrics(dashRes.data);
            setIssues(feedRes.data.feed || []);
        } catch (err) {
            console.warn('Failed to load president data:', err?.message || err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchData();
    };

    const getPriorityMeta = (level) => PRIORITY_STYLES[level] || PRIORITY_STYLES.LOW;
    const getStatusMeta = (status) => STATUS_STYLES[status] || { color: '#475569', bg: '#F1F5F9' };

    const getDaysOpen = (item) => {
        if (typeof item.daysOpen === 'number') return item.daysOpen;
        if (item.firstReportedAt) {
            return Math.max(0, Math.floor((Date.now() - new Date(item.firstReportedAt).getTime()) / 86400000));
        }
        return 0;
    };

    const getSlaBadge = (item, daysOpen) => {
        if (item.status === 'SOLVED' || item.status === 'CLOSED') return null;
        if (daysOpen >= 5) return { label: t('SLA Overdue'), color: '#B91C1C', bg: '#FEE2E2' };
        if (daysOpen >= 3) return { label: t('SLA Risk'), color: '#B45309', bg: '#FEF3C7' };
        return null;
    };

    if (loading) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#D97706" />
            </View>
        );
    }

    const actionNeededIssues = issues
        .filter((i) => i.status === 'NEW' || i.status === 'REOPENED')
        .sort(sortByPriority);

    const inProgressIssues = issues
        .filter((i) => i.status === 'CONTACTED' || i.status === 'IN_PROGRESS')
        .sort(sortByPriority);
    const awaitingCostIssues = issues
        .filter((i) => i.status === 'SOLVED')
        .sort(sortByPriority);

    const getFilteredQueueIssues = () => {
        const sortedAll = [...issues].sort(sortByPriority);
        const base = queueFilter === 'ALL'
            ? sortedAll
            : sortedAll.filter((i) => i.status === queueFilter);

        const q = searchQuery.trim().toLowerCase();
        if (!q) return base;
        return base.filter((i) => {
            const idStr = String(i.clusterNumber || '').toLowerCase();
            const titleStr = String(i.title || '').toLowerCase();
            const locStr = String(i.location?.specificArea || '').toLowerCase();
            const catStr = String(i.category || '').toLowerCase();
            return idStr.includes(q) || titleStr.includes(q) || locStr.includes(q) || catStr.includes(q);
        });
    };

    const filteredQueueIssues = getFilteredQueueIssues();

    const totalIssuesCount = metrics?.totalIssuesCount || issues.length;
    const slaBreachedCount = metrics?.overdueCount ?? metrics?.pastTargetTimeCount ?? issues.filter((i) => i.slaStatus === 'ESCALATED' || (i.status !== 'SOLVED' && i.status !== 'CLOSED' && getDaysOpen(i) >= 5)).length;
    const spentThisMonthRupees = Math.round((metrics?.totalSpentThisMonthPaise || 0) / 100).toLocaleString();
    const avgResolveLabel = metrics?.avgResolutionHours > 0 ? `${metrics.avgResolutionHours}${t('h')}` : `${metrics?.avgSolvingTimeDays || 0}${t('d')}`;

    const kanbanColumns = [
        { key: 'NEW', label: t('New'), color: '#6366F1', bg: '#EEF2FF' },
        { key: 'CONTACTED', label: t('Contacted'), color: '#0284C7', bg: '#E0F2FE' },
        { key: 'IN_PROGRESS', label: t('In Progress'), color: '#D97706', bg: '#FEF3C7' },
        { key: 'SOLVED', label: t('Solved'), color: '#16A34A', bg: '#DCFCE7' },
        { key: 'REOPENED', label: t('Reopened'), color: '#DC2626', bg: '#FEE2E2' },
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
                            <Text style={styles.heroEyebrow}>{t('FACILITY REPAIRS • PRESIDENT CONTROL')}</Text>
                            <Text style={styles.heroTitle}>{t('Complaints Queue')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Prioritize resident issue clusters, assign vendors, and monitor repair SLAs.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.refreshBtn}
                            activeOpacity={0.8}
                            onPress={onRefresh}
                            disabled={refreshing}
                        >
                            {refreshing ? (
                                <ActivityIndicator size={16} color="#FEF3C7" />
                            ) : (
                                <MaterialCommunityIcons name="refresh" size={18} color="#FEF3C7" />
                            )}
                            <Text style={styles.refreshBtnText}>{t('Refresh')}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.statsGrid}>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{totalIssuesCount}</Text>
                            <Text style={styles.statLabel}>{t('Total Issues')}</Text>
                        </View>
                        <View style={[styles.statTile, slaBreachedCount > 0 && styles.statTileAlert]}>
                            <Text style={[styles.statValue, slaBreachedCount > 0 && styles.statValueAlert]}>
                                {slaBreachedCount}
                            </Text>
                            <Text style={[styles.statLabel, slaBreachedCount > 0 && styles.statLabelAlert]}>
                                {t('SLA Breached')}
                            </Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{t('Rs.')} {spentThisMonthRupees}</Text>
                            <Text style={styles.statLabel}>{t('Spent This Month')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{avgResolveLabel}</Text>
                            <Text style={styles.statLabel}>{t('Avg Resolve Time')}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.navRow}>
                    <TouchableOpacity
                        style={styles.navCard}
                        activeOpacity={0.85}
                        onPress={() => router.push('/(app)/complaints/admin/reports')}
                    >
                        <View style={[styles.navIconWrap, { backgroundColor: '#EFF6FF' }]}>
                            <MaterialCommunityIcons name="chart-bar" size={20} color="#1D4ED8" />
                        </View>
                        <View style={styles.navTextCol}>
                            <Text style={styles.navTitle}>{t('Reports & Audits')}</Text>
                            <Text style={styles.navSub} numberOfLines={1}>{t('Spend & SLA analytics')}</Text>
                        </View>
                        <MaterialCommunityIcons name="chevron-right" size={20} color="#94A3B8" />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.navCard}
                        activeOpacity={0.85}
                        onPress={() => router.push('/(app)/complaints/admin/service-providers')}
                    >
                        <View style={[styles.navIconWrap, { backgroundColor: '#DCFCE7' }]}>
                            <MaterialCommunityIcons name="account-wrench" size={20} color="#15803D" />
                        </View>
                        <View style={styles.navTextCol}>
                            <Text style={styles.navTitle}>{t('Workers & SLA')}</Text>
                            <Text style={styles.navSub} numberOfLines={1}>{t('Roles, SLA & AI 60-test')}</Text>
                        </View>
                        <MaterialCommunityIcons name="chevron-right" size={20} color="#94A3B8" />
                    </TouchableOpacity>
                </View>

                <View style={styles.tabContent}>
                        <View style={styles.filterPanel}>
                            <View style={styles.searchBox}>
                                <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
                                <TextInput
                                    style={styles.searchInput}
                                    placeholder={t('Search by #ID, title, category, or area...')}
                                    placeholderTextColor="#94A3B8"
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                />
                                {searchQuery.length > 0 ? (
                                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                                        <MaterialCommunityIcons name="close-circle" size={17} color="#94A3B8" />
                                    </TouchableOpacity>
                                ) : null}
                            </View>

                            <View style={styles.pipelineRow}>
                                <TouchableOpacity
                                    style={[
                                        styles.pipelineStageBtn,
                                        queueFilter === 'ALL' && styles.pipelineStageBtnAllActive,
                                    ]}
                                    activeOpacity={0.85}
                                    onPress={() => setQueueFilter('ALL')}
                                >
                                    <Text
                                        style={[
                                            styles.pipelineCount,
                                            queueFilter === 'ALL' && styles.pipelineCountAllActive,
                                        ]}
                                    >
                                        {issues.length}
                                    </Text>
                                    <Text
                                        style={[
                                            styles.pipelineLabel,
                                            queueFilter === 'ALL' && styles.pipelineLabelAllActive,
                                        ]}
                                    >
                                        {t('All Issues')}
                                    </Text>
                                </TouchableOpacity>

                                {kanbanColumns.map((col) => {
                                    const count = issues.filter((i) => i.status === col.key).length;
                                    const active = queueFilter === col.key;
                                    return (
                                        <TouchableOpacity
                                            key={col.key}
                                            style={[
                                                styles.pipelineStageBtn,
                                                active && { backgroundColor: col.bg, borderColor: col.color },
                                            ]}
                                            activeOpacity={0.85}
                                            onPress={() => setQueueFilter(active ? 'ALL' : col.key)}
                                        >
                                            <View style={styles.pipelineCountRow}>
                                                <View style={[styles.pipelineDot, { backgroundColor: col.color }]} />
                                                <Text style={[styles.pipelineCount, active && { color: col.color }]}>
                                                    {count}
                                                </Text>
                                            </View>
                                            <Text
                                                style={[styles.pipelineLabel, active && { color: col.color }]}
                                                numberOfLines={1}
                                            >
                                                {col.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={styles.sectionHeaderRow}>
                            <View style={styles.sectionTitleGroup}>
                                <MaterialCommunityIcons name="fire" size={18} color="#B45309" />
                                <Text style={styles.sectionTitle}>
                                    {queueFilter === 'ALL'
                                        ? t('Society Complaints (Priority Order)')
                                        : (kanbanColumns.find((c) => c.key === queueFilter)?.label || t('Complaints'))}
                                </Text>
                            </View>
                            <View style={styles.countPill}>
                                <Text style={styles.countPillText}>{filteredQueueIssues.length}</Text>
                            </View>
                        </View>

                        {filteredQueueIssues.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <View style={styles.emptyIconWrap}>
                                    <MaterialCommunityIcons name="check-circle-outline" size={32} color="#15803D" />
                                </View>
                                <Text style={styles.emptyTitle}>{t('No Matching Issues')}</Text>
                                <Text style={styles.emptyText}>
                                    {searchQuery
                                        ? t('Try clearing your search or switching filter tabs.')
                                        : t('No pending issues in this view right now.')}
                                </Text>
                            </View>
                        ) : (
                            filteredQueueIssues.map((item) => {
                                const prio = getPriorityMeta(item.priorityLevel);
                                const st = getStatusMeta(item.status);
                                const daysOpen = getDaysOpen(item);
                                const slaBadge = getSlaBadge(item, daysOpen);

                                return (
                                    <TouchableOpacity
                                        key={item._id}
                                        activeOpacity={0.9}
                                        style={[styles.issueCard, { borderLeftColor: prio.color }]}
                                        onPress={() => router.push(`/(app)/complaints/admin/action/${item._id}`)}
                                    >
                                        <View style={styles.issueTopRow}>
                                            <View style={styles.issueIdGroup}>
                                                <Text style={styles.issueId}>#{item.clusterNumber}</Text>
                                                <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                                                    <Text style={[styles.statusBadgeText, { color: st.color }]}>
                                                        {kanbanColumns.find((c) => c.key === item.status)?.label || t(item.status)}
                                                    </Text>
                                                </View>
                                                {slaBadge ? (
                                                    <View style={[styles.slaBadge, { backgroundColor: slaBadge.bg }]}>
                                                        <MaterialCommunityIcons name="alert-circle-outline" size={12} color={slaBadge.color} />
                                                        <Text style={[styles.slaBadgeText, { color: slaBadge.color }]}>
                                                            {slaBadge.label}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                            </View>
                                            <View style={[styles.priorityBadge, { backgroundColor: prio.bg, borderColor: prio.border }]}>
                                                <Text style={[styles.priorityBadgeText, { color: prio.color }]}>
                                                    {t(item.priorityLevel)} ({item.priorityScore})
                                                </Text>
                                            </View>
                                        </View>

                                        <TranslatedText style={styles.issueTitle}>{item.title}</TranslatedText>

                                        <View style={styles.locationRow}>
                                            <MaterialCommunityIcons name="map-marker-outline" size={15} color="#64748B" />
                                            <Text style={styles.locationText}>
                                                {item.residentName ? <><TranslatedText>{item.residentName}</TranslatedText> • </> : ''}
                                                {item.flatCode ? `${t('Flat {{flat}}', { flat: item.flatCode })} • ` : ''}
                                                <TranslatedText>{item.location?.specificArea}</TranslatedText>
                                            </Text>
                                        </View>
                                        {item.description && item.description !== item.title ? (
                                            <TranslatedText style={{ fontSize: 12, color: '#475569', marginTop: 2 }} numberOfLines={2}>
                                                {item.description}
                                            </TranslatedText>
                                        ) : null}

                                        <View style={styles.reasonBox}>
                                            <MaterialCommunityIcons name="robot-outline" size={15} color="#B45309" />
                                            <Text style={styles.reasonText}>
                                                {t('AI')}: {translateIfKnown(item.aiCategory || item.category, t(item.aiCategory || item.category))}
                                                {item.aiConfidence !== null && item.aiConfidence !== undefined ? ` (${Math.round(item.aiConfidence * 100)}%)` : ''}
                                                {item.slaDeadlineAt ? ` • ${t('SLA')}: ${formatLocaleDateTime(item.slaDeadlineAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, i18n.language)}` : ''}
                                            </Text>
                                        </View>

                                        {item.assignedProviderName ? (
                                            <View style={{ backgroundColor: item.step1AutoCompleted ? '#DCFCE7' : '#E0F2FE', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
                                                <Text style={{ fontSize: 12, fontWeight: '700', color: item.step1AutoCompleted ? '#15803D' : '#0369A1' }}>
                                                    {item.step1AutoCompleted ? `✅ ${t('Step 1 Auto-Completed')} • ` : `${t('Assigned:')}`}{' '}
                                                    <TranslatedText>{item.assignedProviderName}</TranslatedText>
                                                    {item.assignedProviderPhone ? ` (${item.assignedProviderPhone})` : ''}
                                                    {item.acceptedAt ? ` • ${t('Accepted')} ${formatLocaleDateTime(item.acceptedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, i18n.language)}` : ''}
                                                </Text>
                                            </View>
                                        ) : item.slaStatus === 'ESCALATED' ? (
                                            <View style={{ backgroundColor: '#FEE2E2', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
                                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#B91C1C' }}>
                                                    ⚠️ {t('SLA Escalated — Manual assignment required in Step 1 (Contact)')}
                                                </Text>
                                            </View>
                                        ) : null}

                                        {item.avgRating !== null && item.avgRating !== undefined ? (
                                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#B45309' }}>
                                                ⭐ {t('Resident Rating:')} {item.avgRating}/5 ({item.ratingCount})
                                            </Text>
                                        ) : null}

                                        <View style={styles.issueFooter}>
                                            <View style={styles.footerPillsRow}>
                                                <TouchableOpacity
                                                    style={styles.reportsPill}
                                                    activeOpacity={0.75}
                                                    onPress={(e) => {
                                                        e?.stopPropagation?.();
                                                        handleOpenReporters(item);
                                                    }}
                                                >
                                                    <MaterialCommunityIcons name="account-group-outline" size={14} color="#1E40AF" />
                                                    <Text style={[styles.reportsPillText, { color: '#1E40AF' }]}>
                                                        {t('{{count}} reports', { count: item.reportCount })}
                                                    </Text>
                                                    <MaterialCommunityIcons name="chevron-right" size={14} color="#1E40AF" />
                                                </TouchableOpacity>
                                                <View style={styles.agePill}>
                                                    <MaterialCommunityIcons name="clock-outline" size={14} color="#475569" />
                                                    <Text style={styles.agePillText}>
                                                        {daysOpen === 0 ? t('Today') : `${daysOpen}d ${t('open')}`}
                                                    </Text>
                                                </View>
                                            </View>

                                            <TouchableOpacity
                                                style={styles.actionBtn}
                                                activeOpacity={0.85}
                                                onPress={() => router.push(`/(app)/complaints/admin/action/${item._id}`)}
                                            >
                                                <Text style={styles.actionBtnText}>{t('Take Action')}</Text>
                                                <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF" />
                                            </TouchableOpacity>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })
                        )}
                    </View>
            </View>

            <Modal
                visible={!!reportersModalItem}
                transparent
                animationType="fade"
                onRequestClose={() => setReportersModalItem(null)}
            >
                <View style={styles.reportersModalBackdrop}>
                    <View style={styles.reportersModalCard}>
                        <View style={styles.reportersModalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.reportersModalEyebrow}>
                                    #{reportersModalItem?.clusterNumber} • {t('Resident Reports')}
                                </Text>
                                <Text style={styles.reportersModalTitle} numberOfLines={2}>
                                    {reportersModalItem?.title}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.reportersCloseBtn}
                                onPress={() => setReportersModalItem(null)}
                            >
                                <MaterialCommunityIcons name="close" size={20} color="#475569" />
                            </TouchableOpacity>
                        </View>

                        {reportersLoading ? (
                            <View style={styles.reportersStateBox}>
                                <ActivityIndicator size="small" color="#B45309" />
                                <Text style={styles.reportersStateText}>{t('Loading resident details...')}</Text>
                            </View>
                        ) : reportersError ? (
                            <View style={styles.reportersStateBox}>
                                <MaterialCommunityIcons name="alert-circle-outline" size={24} color="#DC2626" />
                                <Text style={[styles.reportersStateText, { color: '#DC2626' }]}>{reportersError}</Text>
                            </View>
                        ) : (
                            <ScrollView style={styles.reportersScroll} contentContainerStyle={{ gap: 10 }}>
                                <View style={styles.reportersSummaryBar}>
                                    <Text style={styles.reportersSummaryText}>
                                        {(reportersDetail?.complaintIds?.length ?? reportersModalItem?.reportCount ?? 0)} {t('reports')} • {reportersDetail?.affectedResidentsCount ?? 1} {t('resident(s)')}
                                    </Text>
                                </View>

                                {(reportersDetail?.complaintIds || []).map((rep, idx) => (
                                    <View key={rep.id || idx} style={styles.reporterItemCard}>
                                        <View style={styles.reporterItemTop}>
                                            <View style={styles.reporterAvatar}>
                                                <MaterialCommunityIcons name="account" size={18} color="#1E40AF" />
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <View style={styles.reporterNameRow}>
                                                    <Text style={styles.reporterName}>{rep.residentName || t('Resident')}</Text>
                                                    {rep.flatCode ? (
                                                        <View style={styles.flatPill}>
                                                            <Text style={styles.flatPillText}>{t('Flat')} {rep.flatCode}</Text>
                                                        </View>
                                                    ) : null}
                                                </View>
                                                <Text style={styles.reporterMeta}>
                                                    {rep.residentUsername ? `@${rep.residentUsername} • ` : ''}
                                                    {rep.complaintNumber ? `#${rep.complaintNumber} • ` : ''}
                                                    {rep.createdAt
                                                        ? new Date(rep.createdAt).toLocaleString('en-IN', {
                                                              day: 'numeric',
                                                              month: 'short',
                                                              year: 'numeric',
                                                              hour: '2-digit',
                                                              minute: '2-digit',
                                                          })
                                                        : ''}
                                                </Text>
                                            </View>
                                        </View>

                                        {(rep.residentPhone || rep.residentEmail) ? (
                                            <View style={styles.reporterContactRow}>
                                                {rep.residentPhone ? (
                                                    <View style={styles.contactChip}>
                                                        <MaterialCommunityIcons name="phone-outline" size={13} color="#0369A1" />
                                                        <Text style={styles.contactChipText}>{rep.residentPhone}</Text>
                                                    </View>
                                                ) : null}
                                                {rep.residentEmail ? (
                                                    <View style={styles.contactChip}>
                                                        <MaterialCommunityIcons name="email-outline" size={13} color="#0369A1" />
                                                        <Text style={styles.contactChipText}>{rep.residentEmail}</Text>
                                                    </View>
                                                ) : null}
                                            </View>
                                        ) : null}

                                        {rep.description ? (
                                            <Text style={styles.reporterDesc}>{rep.description}</Text>
                                        ) : null}

                                        {Array.isArray(rep.photos) && rep.photos.length > 0 ? (
                                            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                                    {rep.photos.map((p, pIdx) => {
                                                        const uri = String(p).startsWith('/')
                                                            ? `${apiClient.defaults.baseURL}${p}`
                                                            : p;
                                                        return (
                                                            <Image
                                                                key={pIdx}
                                                                source={{ uri }}
                                                                style={styles.reporterPhoto}
                                                                resizeMode="cover"
                                                            />
                                                        );
                                                    })}
                                                </View>
                                            </ScrollView>
                                        ) : null}
                                    </View>
                                ))}
                            </ScrollView>
                        )}

                        <View style={styles.reportersModalFooter}>
                            <TouchableOpacity
                                style={styles.reportersSecondaryBtn}
                                onPress={() => setReportersModalItem(null)}
                            >
                                <Text style={styles.reportersSecondaryText}>{t('Close')}</Text>
                            </TouchableOpacity>
                            {reportersModalItem ? (
                                <TouchableOpacity
                                    style={styles.reportersPrimaryBtn}
                                    onPress={() => {
                                        const targetId = reportersModalItem._id;
                                        setReportersModalItem(null);
                                        router.push(`/(app)/complaints/admin/action/${targetId}`);
                                    }}
                                >
                                    <Text style={styles.reportersPrimaryText}>{t('Take Action')}</Text>
                                    <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF" />
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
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
    statTileAlert: { backgroundColor: '#FEE2E2' },
    statValue: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
    statValueAlert: { color: '#B91C1C' },
    statLabel: { fontSize: 11, fontWeight: '600', color: '#FEF3C7', marginTop: 2 },
    statLabelAlert: { color: '#991B1B' },

    navRow: { flexDirection: 'row', gap: 10 },
    navCard: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 13,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    navIconWrap: { width: 40, height: 40, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
    navTextCol: { flex: 1 },
    navTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    navSub: { fontSize: 12, color: '#64748B', marginTop: 1 },

    segmentBar: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 4,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 4,
    },
    segmentBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderRadius: 10,
    },
    segmentBtnActive: { backgroundColor: '#D97706' },
    segmentLabel: { fontSize: 13, fontWeight: '700', color: '#475569' },
    segmentLabelActive: { color: '#FFFFFF' },

    filterPanel: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    searchInput: { flex: 1, fontSize: 13, color: '#0F172A', paddingVertical: 2 },
    chipScroll: { flexDirection: 'row', gap: 8 },
    filterChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterChipActive: { backgroundColor: '#FEF3C7', borderColor: '#D97706' },
    filterChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    filterChipTextActive: { color: '#B45309', fontWeight: '700' },

    tabContent: { gap: 10 },
    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
    sectionTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    countPill: { backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
    countPillText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
    tabSubHeader: { fontSize: 13, color: '#64748B', lineHeight: 19, marginBottom: 2 },

    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    emptyIconWrap: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
    emptyText: { fontSize: 13, color: '#64748B', textAlign: 'center' },

    issueCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        gap: 8,
    },
    issueTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    issueIdGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    issueId: { fontSize: 13, fontWeight: '800', color: '#64748B' },
    statusBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '700' },
    slaBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    slaBadgeText: { fontSize: 11, fontWeight: '800' },
    priorityBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
    priorityBadgeText: { fontSize: 11, fontWeight: '800' },
    issueTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', lineHeight: 22 },
    locationRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    locationText: { fontSize: 13, color: '#475569' },
    reasonBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 7,
        backgroundColor: '#FFFBEB',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    reasonText: { flex: 1, fontSize: 12, color: '#92400E', lineHeight: 17 },
    issueFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 10,
        marginTop: 2,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
        gap: 8,
        flexWrap: 'wrap',
    },
    footerPillsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    reportsPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#F8FAFC',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    reportsPillText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    agePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#F8FAFC',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    agePillText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    actionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#D97706',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
    },
    actionBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

    pipelineCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    pipelineHint: { fontSize: 12, color: '#64748B' },
    pipelineRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pipelineStageBtn: {
        flexGrow: 1,
        minWidth: 112,
        backgroundColor: '#F8FAFC',
        borderRadius: 11,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 2,
    },
    pipelineStageBtnAllActive: { backgroundColor: '#D97706', borderColor: '#D97706' },
    pipelineCountRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    pipelineDot: { width: 8, height: 8, borderRadius: 4 },
    pipelineCount: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    pipelineCountAllActive: { color: '#FFFFFF' },
    pipelineLabel: { fontSize: 11, fontWeight: '700', color: '#475569' },
    pipelineLabelAllActive: { color: '#FEF3C7' },

    kanbanStagesList: { gap: 12 },
    stageSection: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    stageHeader: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        borderLeftWidth: 4,
        paddingLeft: 10,
    },
    stageHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
    stageDot: { width: 8, height: 8, borderRadius: 4 },
    stageTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    colBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
    colBadgeText: { fontSize: 12, fontWeight: '800' },
    kanbanEmpty: {
        paddingVertical: 14,
        paddingHorizontal: 12,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        alignItems: 'center',
    },
    kanbanEmptyText: { fontSize: 12, color: '#94A3B8' },
    stageCardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kanbanCard: {
        flexGrow: 1,
        flexBasis: 250,
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 13,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderTopWidth: 3,
        gap: 6,
    },
    kanbanCardHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
    kanbanId: { fontSize: 11, fontWeight: '800', color: '#64748B' },
    kanbanPrioBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
    kanbanPrioText: { fontSize: 10, fontWeight: '800' },
    kanbanTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', lineHeight: 19 },
    kanbanMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    kanbanLocation: { fontSize: 12, color: '#64748B', flex: 1 },
    kanbanFooterRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        marginTop: 4,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#E2E8F0',
    },
    kanbanReports: { fontSize: 11, color: '#475569', fontWeight: '600' },
    kanbanAgeDot: { fontSize: 11, color: '#94A3B8' },
    kanbanAgeText: { fontSize: 11, color: '#64748B', fontWeight: '700' },
    kanbanActionPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    kanbanActionText: { fontSize: 11, fontWeight: '700', color: '#B45309' },

    batchCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    batchHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    batchTradeGroup: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    batchIconWrap: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: '#FEF3C7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    batchTrade: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
    batchCountBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    batchCountText: { fontSize: 12, fontWeight: '700', color: '#B45309' },
    batchSub: { fontSize: 12, fontWeight: '700', color: '#475569' },
    batchList: { gap: 5 },
    batchItemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    batchDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D97706' },
    batchItem: { fontSize: 13, color: '#1E293B', flex: 1 },
    batchVendorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: '#F0F9FF',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: '#BAE6FD',
    },
    batchVendors: { fontSize: 12, color: '#0369A1', fontWeight: '600', flex: 1 },
    batchActionRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    batchSecondaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: '#FEF3C7',
    },
    batchSecondaryText: { fontSize: 12, fontWeight: '700', color: '#B45309' },
    batchPrimaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: '#D97706',
    },
    batchPrimaryText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
    reportersModalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    reportersModalCard: {
        width: '100%',
        maxWidth: 620,
        maxHeight: '85%',
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    reportersModalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    reportersModalEyebrow: { fontSize: 11.5, fontWeight: '800', color: '#B45309' },
    reportersModalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginTop: 2 },
    reportersCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    reportersStateBox: { paddingVertical: 28, alignItems: 'center', gap: 8 },
    reportersStateText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
    reportersScroll: { maxHeight: 420 },
    reportersSummaryBar: {
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    reportersSummaryText: { fontSize: 12.5, fontWeight: '700', color: '#1E40AF' },
    reporterItemCard: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
        gap: 6,
    },
    reporterItemTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    reporterAvatar: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: '#DBEAFE',
        alignItems: 'center',
        justifyContent: 'center',
    },
    reporterNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    reporterName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    flatPill: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
    },
    flatPillText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
    reporterMeta: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
    reporterContactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
    contactChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#E0F2FE',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
    },
    contactChipText: { fontSize: 11.5, fontWeight: '600', color: '#0369A1' },
    reporterDesc: { fontSize: 13, color: '#334155', lineHeight: 18 },
    reporterPhoto: { width: 78, height: 78, borderRadius: 8, backgroundColor: '#E2E8F0' },
    reportersModalFooter: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 10,
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    reportersSecondaryBtn: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
        backgroundColor: '#F1F5F9',
    },
    reportersSecondaryText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    reportersPrimaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
        backgroundColor: '#D97706',
    },
    reportersPrimaryText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
