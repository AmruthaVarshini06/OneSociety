import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Modal } from 'react-native';
import { Text, Card, Searchbar, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { getComplaintsFeed } from '../../../src/services/complaints';
import { useAuthStore } from '../../../src/store/auth';
import TranslatedText from '../../../src/components/TranslatedText';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '../../../src/i18n';

const CATEGORIES = [
    'ALL',
    'Lift',
    'Water supply',
    'Electricity in common areas',
    'Drainage and plumbing in common areas',
    'Security',
    'Cleanliness and garbage',
    'Parking',
    'Garden and landscaping',
    'Fire safety',
    'Structural issues in common areas',
    'Clubhouse, gym, pool, and play area',
    'Other',
];

const STATUS_OPTIONS = [
    { key: 'ALL', label: 'All Statuses' },
    { key: 'NEW', label: 'New' },
    { key: 'CONTACTED', label: 'Contacted' },
    { key: 'IN_PROGRESS', label: 'In Progress' },
    { key: 'SOLVED', label: 'Solved' },
    { key: 'REOPENED', label: 'Reopened' },
    { key: 'CLOSED', label: 'Closed' },
];

const STATUS_LABELS = {
    NEW: 'New',
    CONTACTED: 'Contacted',
    IN_PROGRESS: 'In Progress',
    SOLVED: 'Solved',
    REOPENED: 'Reopened',
    CLOSED: 'Closed',
};

const PRIORITY_LABELS = {
    CRITICAL: 'Critical',
    HIGH: 'High Priority',
    MEDIUM: 'Medium Priority',
    LOW: 'Low Priority',
};

const CATEGORY_LABELS = {
    LIFT: 'Lift',
    WATER: 'Water supply',
    ELECTRICAL: 'Electricity',
    DRAINAGE: 'Drainage & plumbing',
    SECURITY: 'Security',
    CLEANLINESS: 'Cleanliness & garbage',
    PARKING: 'Parking',
    GARDENING: 'Garden & landscaping',
    FIRE: 'Fire safety',
    STRUCTURAL: 'Structural issues',
    OTHER: 'Other',
};

const formatCategoryLabel = (cat) => {
    const key = String(cat || '').toUpperCase().trim();
    if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
    return cat || 'Other';
};

export default function ComplaintsFeedScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { user } = useAuthStore();
    const isPresident = user?.role === 'president';
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [issues, setIssues] = useState([]);
    const [search, setSearch] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('ALL');
    const [selectedStatus, setSelectedStatus] = useState('ALL');
    const [selectedBlock, setSelectedBlock] = useState('ALL');
    const [myComplaintsOnly, setMyComplaintsOnly] = useState(false);
    const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
    const latestReqRef = useRef(0);

    const fetchIssues = useCallback(async () => {
        const reqId = ++latestReqRef.current;
        try {
            const res = await getComplaintsFeed({
                category: selectedCategory,
                status: selectedStatus,
                block: selectedBlock,
                myComplaintsOnly,
                search,
            });
            if (reqId !== latestReqRef.current) return;
            setIssues(res.data.feed || []);
        }
        catch (err) {
            console.error('Failed to fetch complaints feed:', err);
        }
        finally {
            if (reqId === latestReqRef.current) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, [selectedCategory, selectedStatus, selectedBlock, myComplaintsOnly, search]);

    useEffect(() => {
        fetchIssues();
        const interval = setInterval(fetchIssues, 10000);
        return () => clearInterval(interval);
    }, [fetchIssues]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchIssues();
    };

    const getPriorityStyle = (level) => {
        switch (level) {
            case 'CRITICAL':
                return { color: '#B91C1C', bg: '#FEE2E2' };
            case 'HIGH':
                return { color: '#B45309', bg: '#FEF3C7' };
            case 'MEDIUM':
                return { color: '#1D4ED8', bg: '#DBEAFE' };
            default:
                return { color: '#475569', bg: '#F1F5F9' };
        }
    };

    const getStatusStyle = (status) => {
        switch (status) {
            case 'NEW':
                return { color: '#4338CA', bg: '#EEF2FF', border: '#6366F1' };
            case 'CONTACTED':
                return { color: '#0369A1', bg: '#E0F2FE', border: '#0284C7' };
            case 'IN_PROGRESS':
                return { color: '#B45309', bg: '#FEF3C7', border: '#D97706' };
            case 'SOLVED':
                return { color: '#15803D', bg: '#DCFCE7', border: '#16A34A' };
            case 'CLOSED':
                return { color: '#334155', bg: '#F1F5F9', border: '#64748B' };
            case 'REOPENED':
                return { color: '#B91C1C', bg: '#FEE2E2', border: '#DC2626' };
            default:
                return { color: '#475569', bg: '#F1F5F9', border: '#94A3B8' };
        }
    };

    const openCount = issues.filter((i) => !['SOLVED', 'CLOSED'].includes(i.status)).length;
    const solvedCount = issues.filter((i) => ['SOLVED', 'CLOSED'].includes(i.status)).length;

    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}
      >
        <View style={styles.innerWrap}>
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={{ flex: 1 }}>
                <Text variant="headlineSmall" style={styles.heroTitle}>{t('Complaints Feed')}</Text>
                <Text style={styles.heroSub}>
                  {t('Track common-area issues, repair status, and community priorities')}
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.reportBtn}
                onPress={() => router.push('/(app)/complaints/new')}
              >
                <MaterialCommunityIcons name="plus-circle-outline" size={18} color="#92400E"/>
                <Text style={styles.reportBtnText}>{t('Report Issue')}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.statsBar}>
              <View style={styles.statPill}>
                <Text style={styles.statPillText}>{issues.length} {t('Total')}</Text>
              </View>
              <View style={styles.statPill}>
                <Text style={styles.statPillText}>{openCount} {t('Active')}</Text>
              </View>
              <View style={styles.statPill}>
                <Text style={styles.statPillText}>{solvedCount} {t('Resolved')}</Text>
              </View>
            </View>
          </View>

          {isPresident && (
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.presidentCard}
              onPress={() => router.push('/(app)/complaints/admin')}
            >
              <View style={styles.presidentIconBox}>
                <MaterialCommunityIcons name="shield-crown-outline" size={22} color="#4338CA"/>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.presidentTitle}>{t('President Control Center')}</Text>
                <Text style={styles.presidentSubtitle}>{t('Manage priority queue, vendors & reports')}</Text>
              </View>
              <View style={styles.presidentOpenBtn}>
                <Text style={styles.presidentOpenText}>{t('Open')}</Text>
                <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF"/>
              </View>
            </TouchableOpacity>
          )}

          <Card style={styles.filterCard} mode="elevated">
            <Card.Content style={{ gap: 12 }}>
              <Searchbar
                placeholder={t('Search issues, lifts, water...')}
                value={search}
                onChangeText={setSearch}
                style={styles.searchbar}
                inputStyle={{ fontSize: 14 }}
              />

              <View style={styles.filterGroup}>
                <Text style={styles.filterLabel}>{t('Scope & Block')}</Text>
                <View style={styles.pillWrap}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[styles.pill, myComplaintsOnly && styles.pillNavyActive]}
                    onPress={() => setMyComplaintsOnly(!myComplaintsOnly)}
                  >
                    <MaterialCommunityIcons name="account-outline" size={14} color={myComplaintsOnly ? '#FFFFFF' : '#334155'}/>
                    <Text style={[styles.pillText, myComplaintsOnly && styles.pillTextActive]}>{t('My Complaints')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[styles.pill, selectedBlock === 'ALL' && styles.pillNavyActive]}
                    onPress={() => setSelectedBlock('ALL')}
                  >
                    <Text style={[styles.pillText, selectedBlock === 'ALL' && styles.pillTextActive]}>{t('All Blocks')}</Text>
                  </TouchableOpacity>
                  {['A', 'B', 'C', 'D'].map((b) => {
                      const active = selectedBlock === b;
                      return (
                        <TouchableOpacity
                          key={b}
                          activeOpacity={0.8}
                          style={[styles.pill, active && styles.pillNavyActive]}
                          onPress={() => setSelectedBlock(b)}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>{t('Block {{b}}', { b })}</Text>
                        </TouchableOpacity>
                      );
                  })}
                </View>
              </View>

              <View style={styles.filterGroup}>
                <Text style={styles.filterLabel}>{t('Status')}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalPills}>
                  {STATUS_OPTIONS.map((s) => {
                      const active = selectedStatus === s.key;
                      return (
                        <TouchableOpacity
                          key={s.key}
                          activeOpacity={0.8}
                          style={[styles.pill, active && styles.pillAmberActive]}
                          onPress={() => setSelectedStatus(s.key)}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>{t(s.label)}</Text>
                        </TouchableOpacity>
                      );
                  })}
                </ScrollView>
              </View>

              <View style={styles.filterGroup}>
                <Text style={styles.filterLabel}>{t('Category')}</Text>
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={styles.catSelectBtn}
                  onPress={() => setCategoryPickerOpen(true)}
                >
                  <View style={styles.catSelectLeft}>
                    <MaterialCommunityIcons name="tag-outline" size={16} color="#D97706"/>
                    <Text style={styles.catSelectLabel} numberOfLines={1}>
                      {selectedCategory === 'ALL' ? t('All Categories') : t(selectedCategory)}
                    </Text>
                  </View>
                  <View style={styles.catSelectRight}>
                    <Text style={styles.catChangeText}>{t('Filter')}</Text>
                    <MaterialCommunityIcons name="chevron-down" size={18} color="#64748B"/>
                  </View>
                </TouchableOpacity>
              </View>
            </Card.Content>
          </Card>

          {loading ? (
            <ActivityIndicator style={styles.loader} size="large" color="#D97706"/>
          ) : issues.length === 0 ? (
            <Card style={styles.emptyCard} mode="elevated">
              <Card.Content style={styles.emptyContent}>
                <View style={styles.emptyIconBox}>
                  <MaterialCommunityIcons name="check-circle-outline" size={34} color="#16A34A"/>
                </View>
                <Text style={styles.emptyTitle}>{t('No Complaints Found')}</Text>
                <Text style={styles.emptySubtitle}>{t('No open common area issues matching your filters.')}</Text>
              </Card.Content>
            </Card>
          ) : (
            <View style={styles.issuesList}>
              {issues.map((item) => {
                  const st = getStatusStyle(item.status);
                  const pr = getPriorityStyle(item.priorityLevel);
                  const reportsCount = Number(item.reportCount) || 1;
                  const residentsCount = Number(item.affectedResidentsCount) || 1;
                  return (
                    <TouchableOpacity
                      key={item._id}
                      activeOpacity={0.85}
                      onPress={() => router.push(`/(app)/complaints/${item._id}`)}
                    >
                      <Card style={[styles.issueCard, { borderLeftColor: st.border }]} mode="elevated">
                        <Card.Content style={{ gap: 8 }}>
                          <View style={styles.cardHeader}>
                            <View style={styles.badgeRow}>
                              <View style={[styles.badge, { backgroundColor: st.bg }]}>
                                <Text style={[styles.badgeText, { color: st.color }]}>
                                  {t(STATUS_LABELS[item.status] || item.status)}
                                </Text>
                              </View>
                              {item.category ? (
                                <View style={styles.categoryBadge}>
                                  <Text style={styles.categoryBadgeText}>
                                    {t(formatCategoryLabel(item.category))}
                                  </Text>
                                </View>
                              ) : null}
                              <Text style={styles.clusterNumber}>#{item.clusterNumber}</Text>
                            </View>
                            <View style={[styles.badge, { backgroundColor: pr.bg }]}>
                              <Text style={[styles.badgeText, { color: pr.color }]}>
                                {t(PRIORITY_LABELS[item.priorityLevel] || item.priorityLevel)}
                              </Text>
                            </View>
                          </View>

                          <TranslatedText style={styles.issueTitle}>{item.title}</TranslatedText>

                          <View style={styles.locationRow}>
                            <MaterialCommunityIcons name="map-marker-outline" size={16} color="#64748B"/>
                            <Text style={styles.locationText}>
                              {item.location?.specificArea ? (
                                <TranslatedText style={styles.locationText}>{item.location.specificArea}</TranslatedText>
                              ) : (
                                t('Common Area')
                              )}
                              {item.location?.block ? ` • ${t('Block {{block}}', { block: item.location.block })}` : ''}
                              {item.location?.floor ? ` • ${t('Floor {{floor}}', { floor: item.location.floor })}` : ''}
                            </Text>
                          </View>

                          {item.priorityReason ? (
                            <View style={styles.aiReasonBox}>
                              <MaterialCommunityIcons name="robot-outline" size={14} color="#4F46E5"/>
                              <TranslatedText style={styles.reasonText} numberOfLines={2}>
                                {item.priorityReason}
                              </TranslatedText>
                            </View>
                          ) : null}

                          <View style={styles.cardFooter}>
                            <View style={styles.statsRow}>
                              <View style={styles.metaItem}>
                                <MaterialCommunityIcons name="account-group-outline" size={15} color="#64748B"/>
                                <Text style={styles.metaText}>
                                  {reportsCount} {reportsCount === 1 ? t('report') : t('reports')} ({residentsCount} {residentsCount === 1 ? t('resident') : t('residents')})
                                </Text>
                              </View>
                              <View style={styles.metaItem}>
                                <MaterialCommunityIcons name="clock-outline" size={15} color="#64748B"/>
                                <Text style={styles.metaText}>
                                  {item.daysOpen === 0 ? t('Today') : t('{{days}}d ago', { days: item.daysOpen })}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.footerRight}>
                              {item.assignedVendorName ? (
                                <View style={styles.metaItem}>
                                  <MaterialCommunityIcons name="wrench-outline" size={14} color="#0284C7"/>
                                  <TranslatedText style={styles.vendorText}>{item.assignedVendorName}</TranslatedText>
                                </View>
                              ) : null}
                              {item.costsTotalPaise > 0 ? (
                                <Text style={styles.costText}>
                                  ₹{formatLocaleNumber(item.costsTotalPaise / 100)} • {item.isPaid ? t('Paid') : t('Pending')}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                        </Card.Content>
                      </Card>
                    </TouchableOpacity>
                  );
              })}
            </View>
          )}
        </View>

        <Modal
          visible={categoryPickerOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setCategoryPickerOpen(false)}
        >
          <View style={styles.pickerOverlay}>
            <View style={styles.pickerCard}>
              <View style={styles.pickerHeader}>
                <Text style={styles.pickerTitle}>{t('Filter by Category')}</Text>
                <TouchableOpacity style={styles.pickerCloseBtn} onPress={() => setCategoryPickerOpen(false)}>
                  <MaterialCommunityIcons name="close" size={20} color="#64748B"/>
                </TouchableOpacity>
              </View>
              <ScrollView style={styles.pickerList} contentContainerStyle={{ gap: 6 }}>
                {CATEGORIES.map((c) => {
                    const active = selectedCategory === c;
                    return (
                      <TouchableOpacity
                        key={c}
                        activeOpacity={0.8}
                        style={[styles.pickerRow, active && styles.pickerRowActive]}
                        onPress={() => {
                            setSelectedCategory(c);
                            setCategoryPickerOpen(false);
                        }}
                      >
                        <Text style={[styles.pickerRowText, active && styles.pickerRowTextActive]}>
                          {c === 'ALL' ? t('All Categories') : t(c)}
                        </Text>
                        {active ? (
                          <MaterialCommunityIcons name="check-circle" size={18} color="#D97706"/>
                        ) : null}
                      </TouchableOpacity>
                    );
                })}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#B45309',
        borderRadius: 18,
        padding: 18,
        gap: 12,
    },
    heroTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
    },
    heroTitle: { fontWeight: '900', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#FEF3C7', marginTop: 2 },
    reportBtn: {
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        height: 40,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    reportBtnText: { fontSize: 13, fontWeight: '800', color: '#92400E' },
    statsBar: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    statPill: {
        backgroundColor: 'rgba(255,255,255,0.18)',
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 20,
    },
    statPillText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
    presidentCard: {
        backgroundColor: '#EEF2FF',
        borderWidth: 1,
        borderColor: '#C7D2FE',
        borderRadius: 14,
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    presidentIconBox: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: '#E0E7FF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    presidentTitle: { fontSize: 14, fontWeight: '800', color: '#312E81' },
    presidentSubtitle: { fontSize: 12, color: '#4338CA', marginTop: 1 },
    presidentOpenBtn: {
        backgroundColor: '#4F46E5',
        paddingHorizontal: 12,
        height: 34,
        borderRadius: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    presidentOpenText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
    filterCard: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    searchbar: {
        elevation: 0,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        height: 44,
    },
    filterGroup: { gap: 6 },
    filterLabel: { fontSize: 11, fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: 0.6 },
    pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    pillNavyActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    pillAmberActive: { backgroundColor: '#D97706', borderColor: '#D97706' },
    pillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    pillTextActive: { color: '#FFFFFF' },
    loader: { marginTop: 40 },
    emptyCard: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    emptyContent: { alignItems: 'center', padding: 32, gap: 8 },
    emptyIconBox: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySubtitle: { fontSize: 13, color: '#64748B', textAlign: 'center' },
    issuesList: { gap: 12 },
    issueCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
    },
    cardHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, flex: 1 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    categoryBadge: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 8,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    categoryBadgeText: { fontSize: 11, fontWeight: '700', color: '#334155' },
    clusterNumber: { fontSize: 12, fontWeight: '700', color: '#64748B' },
    issueTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    locationRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    locationText: { fontSize: 13, color: '#475569', flex: 1 },
    aiReasonBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#EEF2FF',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    reasonText: { fontSize: 12, color: '#4338CA', flex: 1 },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    metaText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
    footerRight: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
    vendorText: { fontSize: 12, color: '#0284C7', fontWeight: '700' },
    costText: { fontSize: 12, color: '#16A34A', fontWeight: '800' },
    horizontalPills: { flexDirection: 'row', gap: 6, paddingRight: 4 },
    catSelectBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        gap: 8,
    },
    catSelectLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
    catSelectLabel: { fontSize: 13, fontWeight: '700', color: '#0F172A', flex: 1 },
    catSelectRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    catChangeText: { fontSize: 12, fontWeight: '700', color: '#B45309' },
    pickerOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    pickerCard: {
        width: '100%',
        maxWidth: 420,
        maxHeight: '80%',
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 16,
    },
    pickerHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    pickerTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    pickerCloseBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    pickerList: { maxHeight: 420 },
    pickerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 11,
        paddingHorizontal: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        backgroundColor: '#F8FAFC',
    },
    pickerRowActive: {
        backgroundColor: '#FFFBEB',
        borderColor: '#F59E0B',
    },
    pickerRowText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#1E293B' },
    pickerRowTextActive: { color: '#92400E', fontWeight: '800' },
});
