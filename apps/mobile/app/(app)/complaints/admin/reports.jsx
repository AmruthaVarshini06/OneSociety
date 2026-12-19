import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Text, Card, Chip, ActivityIndicator, } from 'react-native-paper';
import { getPresidentReports } from '../../../../src/services/complaints';
import { useTranslation } from 'react-i18next';
export default function ComplaintsReportsScreen() {
    const { t } = useTranslation();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [reports, setReports] = useState(null);
    const fetchReports = useCallback(async () => {
        try {
            const res = await getPresidentReports();
            setReports(res.data);
        }
        catch (err) {
            console.error('Failed to load reports:', err);
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);
    useEffect(() => {
        fetchReports();
    }, [fetchReports]);
    const onRefresh = () => {
        setRefreshing(true);
        fetchReports();
    };
    if (loading || !reports) {
        return (<View style={styles.centerContainer}>
        <ActivityIndicator size="large"/>
      </View>);
    }
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}>
      
      <View style={styles.kpiRow}>
        <Card style={[styles.kpiCard, { backgroundColor: '#EFF6FF' }]} mode="contained">
          <Card.Content>
            <Text style={styles.kpiVal}>{reports.reopenRatePercent}%</Text>
            <Text style={styles.kpiLabel}>{t('Reopen Rate')}</Text>
          </Card.Content>
        </Card>

        <Card style={[styles.kpiCard, { backgroundColor: '#F0FDF4' }]} mode="contained">
          <Card.Content>
            <Text style={styles.kpiVal}>{reports.repeatProblemAreas?.length || 0}</Text>
            <Text style={styles.kpiLabel}>{t('Repeat Areas')}</Text>
          </Card.Content>
        </Card>
      </View>

      
      <Card style={styles.sectionCard} mode="elevated">
        <Card.Content>
          <Text style={styles.sectionTitle}>{t('🔁 Repeat Problem Areas')}</Text>
          <Text style={styles.sectionSub}>{t('Areas with multiple reports needing structural fixes:')}</Text>

          {reports.repeatProblemAreas?.length === 0 ? (<Text style={styles.emptyText}>{t('No repeat hotspot areas detected.')}</Text>) : (reports.repeatProblemAreas?.map((item, idx) => (<View key={idx} style={styles.repeatItem}>
                <View style={styles.repeatLeft}>
                  <Text style={styles.repeatArea}>📍 {item.area}</Text>
                  <Text style={styles.repeatCat}>{t('Category: {{category}}', { category: t(item.category) })}</Text>
                </View>
                <Chip style={styles.repeatBadge} compact>
                  {t('{{count}} reports', { count: item.count })}
                </Chip>
              </View>)))}
        </Card.Content>
      </Card>

      
      <Card style={styles.sectionCard} mode="elevated">
        <Card.Content>
          <Text style={styles.sectionTitle}>{t('💰 Repair Spending by Category')}</Text>
          {Object.keys(reports.spendingByCategory || {}).length === 0 ? (<Text style={styles.emptyText}>{t('No repair expenses recorded yet.')}</Text>) : (Object.entries(reports.spendingByCategory).map(([cat, paise], idx) => (<View key={idx} style={styles.spendRow}>
                <Text style={styles.spendCat}>{t(cat)}</Text>
                <Text style={styles.spendVal}>{t('Rs.')} {Math.round(paise / 100).toLocaleString()}</Text>
              </View>)))}
        </Card.Content>
      </Card>

      
      <Card style={styles.sectionCard} mode="elevated">
        <Card.Content>
          <Text style={styles.sectionTitle}>{t('📊 Issues by Category')}</Text>
          {Object.entries(reports.byCategory || {}).map(([cat, count], idx) => (<View key={idx} style={styles.statRow}>
              <Text style={styles.statLabel}>{t(cat)}</Text>
              <Chip style={styles.statChip} compact>{count}</Chip>
            </View>))}
        </Card.Content>
      </Card>

      
      <Card style={styles.sectionCard} mode="elevated">
        <Card.Content>
          <Text style={styles.sectionTitle}>{t('🏢 Issues by Block')}</Text>
          <View style={styles.blockGrid}>
            {Object.entries(reports.byBlock || {}).map(([block, count], idx) => (<View key={idx} style={styles.blockItem}>
                <Text style={styles.blockName}>{t('Block {{block}}', { block })}</Text>
                <Text style={styles.blockCount}>{t('{{count}} issues', { count })}</Text>
              </View>))}
          </View>
        </Card.Content>
      </Card>

      
      <Card style={styles.sectionCard} mode="elevated">
        <Card.Content>
          <Text style={styles.sectionTitle}>{t('🛠️ Vendor Performance Audit')}</Text>
          {reports.vendorPerformance?.length === 0 ? (<Text style={styles.emptyText}>{t('No vendor jobs completed yet.')}</Text>) : (reports.vendorPerformance?.map((v, idx) => (<View key={idx} style={styles.vendorAuditRow}>
                <View>
                  <Text style={styles.vendorAuditName}>{v.vendor}</Text>
                  <Text style={styles.vendorAuditStats}>
                    {t('Avg resolution: {{days}}d • Reopen rate: {{rate}}%', { days: v.avgDaysToSolve, rate: v.reopenRate })}
                  </Text>
                </View>
<<<<<<< Updated upstream
                <Chip style={styles.vendorJobsBadge} compact>
                  {t('{{count}} jobs', { count: v.jobs })}
                </Chip>
              </View>)))}
        </Card.Content>
      </Card>
    </ScrollView>);
=======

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
                                        {cs.category} ({cs.resolvedCount}/{cs.totalComplaints} resolved • {cs.overdueCount} overdue)
                                    </Text>
                                    <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                                        Avg Total: {cs.avgResolutionHours !== null ? `${cs.avgResolutionHours}h` : '—'} • Active Work: {cs.avgActiveWorkHours !== null ? `${cs.avgActiveWorkHours}h` : '—'}
                                    </Text>
                                </View>
                                <View style={{ backgroundColor: '#FFFBEB', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: '#FDE68A' }}>
                                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#B45309' }}>
                                        {cs.avgRating !== null ? `★ ${cs.avgRating} (${cs.ratingCount})` : 'No ratings'}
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
                                            {v.vendor} {v.category ? `• ${v.category}` : ''}
                                        </Text>
                                        <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                                            {v.jobs} done / {v.activeJobs || 0} active
                                            {v.avgResolutionHours !== null && v.avgResolutionHours !== undefined ? ` • Avg ${v.avgResolutionHours}h` : ''}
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
                                                        <Text style={styles.repeatArea}>{item.area}</Text>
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
                                            <Text style={styles.vendorAuditName}>{v.vendor}</Text>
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
>>>>>>> Stashed changes
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    content: { padding: 14, paddingBottom: 50 },
    kpiRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
    kpiCard: { flex: 1, borderRadius: 10 },
    kpiVal: { fontSize: 24, fontWeight: '700', color: '#1E293B' },
    kpiLabel: { fontSize: 12, color: '#64748B', marginTop: 2 },
    sectionCard: { backgroundColor: '#FFFFFF', borderRadius: 12, marginBottom: 12 },
    sectionTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginBottom: 2 },
    sectionSub: { fontSize: 12, color: '#64748B', marginBottom: 10 },
    emptyText: { color: '#94A3B8', fontSize: 13, fontStyle: 'italic', marginVertical: 6 },
    repeatItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F8FAFC', padding: 10, borderRadius: 8, marginBottom: 6 },
    repeatLeft: { flex: 1 },
    repeatArea: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
    repeatCat: { fontSize: 11, color: '#64748B', marginTop: 2 },
    repeatBadge: { backgroundColor: '#FEE2E2', height: 26 },
    spendRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    spendCat: { fontSize: 13, color: '#334155' },
    spendVal: { fontSize: 13, fontWeight: '700', color: '#16A34A' },
    statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5 },
    statLabel: { fontSize: 13, color: '#334155', flex: 1 },
    statChip: { height: 24 },
    blockGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    blockItem: { backgroundColor: '#F1F5F9', borderRadius: 8, padding: 10, width: '48%' },
    blockName: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
    blockCount: { fontSize: 12, color: '#64748B', marginTop: 2 },
    vendorAuditRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F8FAFC', padding: 10, borderRadius: 8, marginBottom: 6 },
    vendorAuditName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
    vendorAuditStats: { fontSize: 11, color: '#64748B', marginTop: 2 },
    vendorJobsBadge: { height: 26 },
});
