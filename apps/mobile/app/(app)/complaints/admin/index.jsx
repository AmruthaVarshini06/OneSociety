import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { Text, Card, Chip, Button, SegmentedButtons, ActivityIndicator, Divider, } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { getPresidentDashboard, getComplaintsFeed, getBatchingSuggestions, } from '../../../../src/services/complaints';
import { useTranslation } from 'react-i18next';
export default function PresidentComplaintsCenter() {
    const { t } = useTranslation();
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [metrics, setMetrics] = useState(null);
    const [issues, setIssues] = useState([]);
    const [batchingSuggestions, setBatchingSuggestions] = useState([]);
    const [viewTab, setViewTab] = useState('queue');
    const fetchData = useCallback(async () => {
        try {
            const [dashRes, feedRes, batchRes] = await Promise.all([
                getPresidentDashboard(),
                getComplaintsFeed(),
                getBatchingSuggestions(),
            ]);
            setMetrics(dashRes.data);
            setIssues(feedRes.data.feed || []);
            setBatchingSuggestions(batchRes.data.suggestions || []);
        }
        catch (err) {
            console.error('Failed to load president data:', err);
        }
        finally {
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
    const getPriorityColor = (level) => {
        switch (level) {
            case 'CRITICAL':
                return '#B00020';
            case 'HIGH':
                return '#D97706';
            case 'MEDIUM':
                return '#2563EB';
            default:
                return '#64748B';
        }
    };
    if (loading) {
        return (<View style={styles.centerContainer}>
        <ActivityIndicator size="large"/>
      </View>);
    }
<<<<<<< Updated upstream
    const priorityQueueIssues = issues
        .filter(i => i.status === 'NEW' || i.status === 'REOPENED')
        .sort((a, b) => b.priorityScore - a.priorityScore);
=======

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
    const avgResolveLabel = metrics?.avgResolutionHours > 0 ? `${metrics.avgResolutionHours}h` : `${metrics?.avgSolvingTimeDays || 0}d`;

>>>>>>> Stashed changes
    const kanbanColumns = [
        { key: 'NEW', label: t('New Reports'), color: '#6366F1' },
        { key: 'CONTACTED', label: t('Contacted'), color: '#0284C7' },
        { key: 'IN_PROGRESS', label: t('In Progress'), color: '#D97706' },
        { key: 'SOLVED', label: t('Solved (Awaiting Cost)'), color: '#16A34A' },
        { key: 'REOPENED', label: t('Reopened'), color: '#DC2626' },
    ];
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}>
      
      {metrics && (<View style={styles.metricsGrid}>
          <Card style={[styles.metricCard, { backgroundColor: '#EFF6FF' }]} mode="contained">
            <Card.Content>
              <Text style={styles.metricVal}>{metrics.totalIssuesCount || 0}</Text>
              <Text style={styles.metricLabel}>{t('Total Issues')}</Text>
            </Card.Content>
          </Card>

          <Card style={[
                styles.metricCard,
                { backgroundColor: metrics.pastTargetTimeCount > 0 ? '#FEE2E2' : '#F1F5F9' },
            ]} mode="contained">
            <Card.Content>
              <Text style={[
                styles.metricVal,
                { color: metrics.pastTargetTimeCount > 0 ? '#DC2626' : '#1E293B' },
            ]}>
                {metrics.pastTargetTimeCount || 0}
              </Text>
              <Text style={styles.metricLabel}>{t('SLA Breached')}</Text>
            </Card.Content>
          </Card>

          <Card style={[styles.metricCard, { backgroundColor: '#F0FDF4' }]} mode="contained">
            <Card.Content>
              <Text style={styles.metricVal}>
                {t('Rs.')} {Math.round((metrics.totalSpentThisMonthPaise || 0) / 100).toLocaleString()}
              </Text>
              <Text style={styles.metricLabel}>{t('Spent This Month')}</Text>
            </Card.Content>
          </Card>

          <Card style={[styles.metricCard, { backgroundColor: '#FAF5FF' }]} mode="contained">
            <Card.Content>
              <Text style={styles.metricVal}>{metrics.avgSolvingTimeDays || 0}d</Text>
              <Text style={styles.metricLabel}>{t('Avg Resolve Time')}</Text>
            </Card.Content>
          </Card>
        </View>)}

      
      <View style={styles.navRow}>
        <Button mode="outlined" icon="account-hard-hat" style={styles.navBtn} onPress={() => router.push('/(app)/complaints/admin/vendors')}>
          {t('Local Vendors')}
        </Button>
        <Button mode="outlined" icon="chart-bar" style={styles.navBtn} onPress={() => router.push('/(app)/complaints/admin/reports')}>
          {t('Reports & Audits')}
        </Button>
      </View>

      
      <SegmentedButtons value={viewTab} onValueChange={v => setViewTab(v)} buttons={[
            { value: 'queue', label: t('Priority Queue ({{count}})', { count: priorityQueueIssues.length }) },
            { value: 'kanban', label: t('Kanban Board') },
            { value: 'batching', label: t('Batching ({{count}})', { count: batchingSuggestions.length }) },
        ]} style={styles.segButtons}/>

      
      {viewTab === 'queue' && (<View style={styles.tabContent}>
          <Text style={styles.tabHeader}>{t('🚨 Needs Action (Highest Score First)')}</Text>
          {priorityQueueIssues.length === 0 ? (<Card style={styles.emptyCard} mode="contained">
              <Card.Content style={styles.emptyContent}>
                <Text style={styles.emptyText}>{t('🎉 No pending issues need action!')}</Text>
              </Card.Content>
            </Card>) : (priorityQueueIssues.map(item => (<TouchableOpacity key={item._id} onPress={() => router.push(`/(app)/complaints/admin/action/${item._id}`)}>
                <Card style={styles.queueCard} mode="elevated">
                  <Card.Content>
                    <View style={styles.queueHeader}>
                      <View style={styles.idGroup}>
                        <Text style={styles.queueId}>#{item.clusterNumber}</Text>
                        <Chip style={styles.statusChip} compact>{t(item.status)}</Chip>
                      </View>
                      <Chip style={[styles.priorityChip, { backgroundColor: getPriorityColor(item.priorityLevel) + '22' }]} textStyle={{ color: getPriorityColor(item.priorityLevel), fontWeight: '700' }} compact>
                        {t(item.priorityLevel)} ({item.priorityScore})
                      </Chip>
                    </View>

<<<<<<< Updated upstream
                    <Text style={styles.queueTitle}>{item.title}</Text>
                    <Text style={styles.queueLocation}>📍 {item.location?.specificArea} ({item.location?.block || t('Society')})</Text>

                    {item.priorityReason && (<Text style={styles.queueReason}>🤖 {item.priorityReason}</Text>)}

                    <Divider style={styles.queueDivider}/>

                    <View style={styles.queueFooter}>
                      <Text style={styles.reportCountText}>👥 {t('{{count}} reports', { count: item.reportCount })}</Text>
                      <Button mode="contained" compact onPress={() => router.push(`/(app)/complaints/admin/action/${item._id}`)}>
                        {t('Take Action')}
                      </Button>
=======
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
>>>>>>> Stashed changes
                    </View>
                  </Card.Content>
                </Card>
              </TouchableOpacity>)))}
        </View>)}

      
      {viewTab === 'kanban' && (<ScrollView horizontal style={styles.kanbanScroll} contentContainerStyle={styles.kanbanContainer}>
          {kanbanColumns.map(col => {
                const colIssues = issues.filter(i => i.status === col.key);
                return (<View key={col.key} style={styles.kanbanCol}>
                <View style={[styles.colHeader, { borderLeftColor: col.color }]}>
                  <Text style={styles.colTitle}>{col.label}</Text>
                  <Chip style={styles.colBadge} compact>{colIssues.length}</Chip>
                </View>

                {colIssues.map(c => (<TouchableOpacity key={c._id} onPress={() => router.push(`/(app)/complaints/admin/action/${c._id}`)}>
                    <Card style={styles.kanbanCard} mode="contained">
                      <Card.Content>
                        <View style={styles.kanbanCardHeader}>
                          <Text style={styles.kanbanId}>#{c.clusterNumber}</Text>
                          <Text style={[styles.kanbanPrio, { color: getPriorityColor(c.priorityLevel) }]}>
                            {t(c.priorityLevel)}
                          </Text>
                        </View>
<<<<<<< Updated upstream
                        <Text style={styles.kanbanTitle} numberOfLines={2}>{c.title}</Text>
                        <Text style={styles.kanbanLocation} numberOfLines={1}>📍 {c.location?.specificArea}</Text>
                        <Text style={styles.kanbanReports}>👥 {t('{{count}} reports', { count: c.reportCount })}</Text>
                      </Card.Content>
                    </Card>
                  </TouchableOpacity>))}
              </View>);
            })}
        </ScrollView>)}
=======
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
>>>>>>> Stashed changes

      
      {viewTab === 'batching' && (<View style={styles.tabContent}>
          <Text style={styles.tabHeader}>{t('💡 Work Order Batching Suggestions')}</Text>
          <Text style={styles.tabSubHeader}>
            {t('Multiple open issues require the same trade. Contact one vendor for all to save costs and visits.')}
          </Text>

          {batchingSuggestions.length === 0 ? (<Card style={styles.emptyCard} mode="contained">
              <Card.Content style={styles.emptyContent}>
                <Text style={styles.emptyText}>{t('No matching multi-issue trades right now.')}</Text>
              </Card.Content>
            </Card>) : (batchingSuggestions.map((b, idx) => (<Card key={idx} style={styles.batchCard} mode="elevated">
                <Card.Content>
                  <View style={styles.batchHeader}>
                    <Text style={styles.batchTrade}>{t('🛠️ Trade: {{trade}}', { trade: b.trade })}</Text>
                    <Chip style={styles.batchChip} compact>{t('{{count}} open issues', { count: b.count })}</Chip>
                  </View>

                  <Text style={styles.batchSub}>{t('Open issues in this trade:')}</Text>
                  {b.titles.map((titleItem, i) => (<Text key={i} style={styles.batchItem}>• {titleItem}</Text>))}

<<<<<<< Updated upstream
                  {b.suggestedVendorNames && b.suggestedVendorNames.length > 0 && (<Text style={styles.batchVendors}>
                      {t('Suggested vendors: {{vendors}}', { vendors: b.suggestedVendorNames.join(', ') })}
                    </Text>)}
                </Card.Content>
              </Card>)))}
        </View>)}
    </ScrollView>);
=======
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

                                        <Text style={styles.issueTitle}>{item.title}</Text>

                                        <View style={styles.locationRow}>
                                            <MaterialCommunityIcons name="map-marker-outline" size={15} color="#64748B" />
                                            <Text style={styles.locationText}>
                                                {item.residentName ? `${item.residentName} • ` : ''}
                                                {item.flatCode ? `Flat ${item.flatCode} • ` : ''}
                                                {item.location?.specificArea}
                                            </Text>
                                        </View>
                                        {item.description && item.description !== item.title ? (
                                            <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }} numberOfLines={2}>
                                                {item.description}
                                            </Text>
                                        ) : null}

                                        <View style={styles.reasonBox}>
                                            <MaterialCommunityIcons name="robot-outline" size={15} color="#B45309" />
                                            <Text style={styles.reasonText}>
                                                AI: {item.aiCategory || item.category}
                                                {item.aiConfidence !== null && item.aiConfidence !== undefined ? ` (${Math.round(item.aiConfidence * 100)}%)` : ''}
                                                {item.slaDeadlineAt ? ` • SLA: ${new Date(item.slaDeadlineAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}
                                            </Text>
                                        </View>

                                        {item.assignedProviderName ? (
                                            <View style={{ backgroundColor: item.step1AutoCompleted ? '#DCFCE7' : '#E0F2FE', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
                                                <Text style={{ fontSize: 12, fontWeight: '700', color: item.step1AutoCompleted ? '#15803D' : '#0369A1' }}>
                                                    {item.step1AutoCompleted ? '✅ Step 1 Auto-Completed • ' : 'Assigned: '}
                                                    {item.assignedProviderName}
                                                    {item.assignedProviderPhone ? ` (${item.assignedProviderPhone})` : ''}
                                                    {item.acceptedAt ? ` • Accepted ${new Date(item.acceptedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}
                                                </Text>
                                            </View>
                                        ) : item.slaStatus === 'ESCALATED' ? (
                                            <View style={{ backgroundColor: '#FEE2E2', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
                                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#B91C1C' }}>
                                                    ⚠️ SLA Escalated — Manual assignment required in Step 1 (Contact)
                                                </Text>
                                            </View>
                                        ) : null}

                                        {item.avgRating !== null && item.avgRating !== undefined ? (
                                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#B45309' }}>
                                                ⭐ Resident Rating: {item.avgRating}/5 ({item.ratingCount})
                                            </Text>
                                        ) : null}

                                        <View style={styles.issueFooter}>
                                            <View style={styles.footerPillsRow}>
                                                <View style={styles.reportsPill}>
                                                    <MaterialCommunityIcons name="account-group-outline" size={14} color="#475569" />
                                                    <Text style={styles.reportsPillText}>
                                                        {t('{{count}} reports', { count: item.reportCount })}
                                                    </Text>
                                                </View>
                                                <View style={styles.agePill}>
                                                    <MaterialCommunityIcons name="clock-outline" size={14} color="#475569" />
                                                    <Text style={styles.agePillText}>
                                                        {daysOpen === 0 ? t('Today') : t('{{days}}d open', { days: daysOpen })}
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
        </ScrollView>
    );
>>>>>>> Stashed changes
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    content: { padding: 12, paddingBottom: 60 },
    metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    metricCard: { width: '48%', borderRadius: 10 },
    metricVal: { fontSize: 20, fontWeight: '700', color: '#1E293B' },
    metricLabel: { fontSize: 11, color: '#64748B', marginTop: 2 },
    navRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    navBtn: { flex: 1, borderColor: '#CBD5E1' },
    segButtons: { marginBottom: 14 },
    tabContent: { marginTop: 4 },
    tabHeader: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 8 },
    tabSubHeader: { fontSize: 12, color: '#64748B', marginBottom: 12 },
    emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 10, padding: 20 },
    emptyContent: { alignItems: 'center' },
    emptyText: { color: '#64748B', fontSize: 14 },
    queueCard: { backgroundColor: '#FFFFFF', borderRadius: 10, marginBottom: 10 },
    queueHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    idGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    queueId: { fontSize: 13, fontWeight: '700', color: '#64748B' },
    statusChip: { height: 24 },
    priorityChip: { height: 24 },
    queueTitle: { fontSize: 15, fontWeight: '700', color: '#1E293B' },
    queueLocation: { fontSize: 12, color: '#475569', marginVertical: 3 },
    queueReason: { fontSize: 11, color: '#6366F1', fontStyle: 'italic', marginBottom: 6 },
    queueDivider: { marginVertical: 6 },
    queueFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    reportCountText: { fontSize: 12, color: '#64748B', fontWeight: '500' },
    kanbanScroll: { flexGrow: 0 },
    kanbanContainer: { flexDirection: 'row', gap: 10, paddingRight: 20 },
    kanbanCol: { width: 220, backgroundColor: '#F1F5F9', borderRadius: 10, padding: 8 },
    colHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderLeftWidth: 3, paddingLeft: 6, marginBottom: 8 },
    colTitle: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
    colBadge: { height: 22 },
    kanbanCard: { backgroundColor: '#FFFFFF', borderRadius: 8, marginBottom: 8 },
    kanbanCardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
    kanbanId: { fontSize: 11, fontWeight: '700', color: '#64748B' },
    kanbanPrio: { fontSize: 11, fontWeight: '700' },
    kanbanTitle: { fontSize: 13, fontWeight: '600', color: '#0F172A', marginBottom: 2 },
    kanbanLocation: { fontSize: 11, color: '#64748B', marginBottom: 4 },
    kanbanReports: { fontSize: 11, color: '#475569' },
    batchCard: { backgroundColor: '#FFFFFF', borderRadius: 10, marginBottom: 10 },
    batchHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    batchTrade: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    batchChip: { backgroundColor: '#FEF3C7', height: 24 },
    batchSub: { fontSize: 12, fontWeight: '600', color: '#475569', marginBottom: 4 },
    batchItem: { fontSize: 12, color: '#1E293B', marginLeft: 6, marginBottom: 2 },
    batchVendors: { fontSize: 11, color: '#0284C7', fontWeight: '600', marginTop: 6 },
});
