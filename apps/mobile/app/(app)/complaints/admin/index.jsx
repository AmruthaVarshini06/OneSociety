import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { Text, Card, Chip, Button, SegmentedButtons, ActivityIndicator, Divider, } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { getPresidentDashboard, getComplaintsFeed, getBatchingSuggestions, } from '../../../../src/services/complaints';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber, translateIfKnown, translateServiceCategory } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';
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
    const priorityQueueIssues = issues
        .filter(i => i.status === 'NEW' || i.status === 'REOPENED')
        .sort((a, b) => b.priorityScore - a.priorityScore);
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
                {t('Rs.')} {formatLocaleNumber(Math.round((metrics.totalSpentThisMonthPaise || 0) / 100))}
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

                    <TranslatedText style={styles.queueTitle}>{item.title}</TranslatedText>
                    <Text style={styles.queueLocation}>
                      📍{' '}
                      {item.location?.specificArea ? (
                        <TranslatedText style={styles.queueLocation}>{item.location.specificArea}</TranslatedText>
                      ) : (
                        t('Common Area')
                      )}{' '}
                      ({item.location?.block || t('Society')})
                    </Text>

                    {item.priorityReason && (
                      <Text style={styles.queueReason}>
                        🤖 <TranslatedText style={styles.queueReason}>{item.priorityReason}</TranslatedText>
                      </Text>
                    )}

                    <Divider style={styles.queueDivider}/>

                    <View style={styles.queueFooter}>
                      <Text style={styles.reportCountText}>👥 {t('{{count}} reports', { count: item.reportCount })}</Text>
                      <Button mode="contained" compact onPress={() => router.push(`/(app)/complaints/admin/action/${item._id}`)}>
                        {t('Take Action')}
                      </Button>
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
                        <TranslatedText style={styles.kanbanTitle} numberOfLines={2}>{c.title}</TranslatedText>
                        <Text style={styles.kanbanLocation} numberOfLines={1}>
                          📍 <TranslatedText style={styles.kanbanLocation}>{c.location?.specificArea || t('Common Area')}</TranslatedText>
                        </Text>
                        <Text style={styles.kanbanReports}>👥 {t('{{count}} reports', { count: c.reportCount })}</Text>
                      </Card.Content>
                    </Card>
                  </TouchableOpacity>))}
              </View>);
            })}
        </ScrollView>)}

      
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
                    <Text style={styles.batchTrade}>{t('🛠️ Trade: {{trade}}', { trade: translateIfKnown(`vendor.trade.${b.trade}`, translateServiceCategory(b.trade)) })}</Text>
                    <Chip style={styles.batchChip} compact>{t('{{count}} open issues', { count: b.count })}</Chip>
                  </View>

                  <Text style={styles.batchSub}>{t('Open issues in this trade:')}</Text>
                  {b.titles.map((titleItem, i) => (
                    <Text key={i} style={styles.batchItem}>
                      • <TranslatedText style={styles.batchItem}>{titleItem}</TranslatedText>
                    </Text>
                  ))}

                  {b.suggestedVendorNames && b.suggestedVendorNames.length > 0 && (<Text style={styles.batchVendors}>
                      {t('Suggested vendors: {{vendors}}', { vendors: b.suggestedVendorNames.join(', ') })}
                    </Text>)}
                </Card.Content>
              </Card>)))}
        </View>)}
    </ScrollView>);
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
