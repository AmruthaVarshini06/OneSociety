import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, ActivityIndicator, Alert, RefreshControl, } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getMaintenanceAccounts, getExpenseQueries, replyExpenseQuery, } from '../../../../src/services/society-help';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

export default function PresidentQueriesScreen() {
    const { t } = useTranslation();
    const [entriesWithQueries, setEntriesWithQueries] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filterTab, setFilterTab] = useState('ALL');
    const [replyTextMap, setReplyTextMap] = useState({});
    const [replyingId, setReplyingId] = useState(null);

    const loadData = async (isRefresh = false) => {
        if (isRefresh)
            setRefreshing(true);
        try {
            const accRes = await getMaintenanceAccounts();
            const entries = accRes.data?.entries || [];
            const settled = await Promise.all(entries.map(async (entry) => {
                try {
                    const qRes = await getExpenseQueries(entry._id);
                    if (qRes.data && qRes.data.length > 0) {
                        return { entry, queries: qRes.data };
                    }
                }
                catch {
                }
                return null;
            }));
            setEntriesWithQueries(settled.filter(Boolean));
        }
        catch {
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(useCallback(() => {
        loadData();
    }, []));

    const stats = useMemo(() => {
        let pending = 0;
        let answered = 0;
        for (const item of entriesWithQueries) {
            for (const q of item.queries) {
                if (q.answer || q.presidentReply)
                    answered++;
                else
                    pending++;
            }
        }
        return { expenses: entriesWithQueries.length, pending, answered };
    }, [entriesWithQueries]);

    const filteredEntries = useMemo(() => {
        if (filterTab === 'ALL')
            return entriesWithQueries;
        return entriesWithQueries
            .map(({ entry, queries }) => ({
            entry,
            queries: queries.filter((q) => (filterTab === 'PENDING' ? !(q.answer || q.presidentReply) : !!(q.answer || q.presidentReply))),
        }))
            .filter((item) => item.queries.length > 0);
    }, [entriesWithQueries, filterTab]);

    const handleReply = async (queryId) => {
        const answer = replyTextMap[queryId]?.trim();
        if (!answer) {
            Alert.alert(t('Required'), t('Please type a reply message.'));
            return;
        }
        try {
            setReplyingId(queryId);
            await replyExpenseQuery(queryId, answer);
            Alert.alert(t('Reply Sent'), t('Your reply is now published publicly on this expense.'));
            setReplyTextMap((prev) => ({ ...prev, [queryId]: '' }));
            loadData();
        }
        catch (err) {
            Alert.alert(t('Error'), err?.response?.data?.error || t('Failed to send reply.'));
        }
        finally {
            setReplyingId(null);
        }
    };

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)}/>}
        >
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <Text style={styles.heroEyebrow}>{t('PRESIDENT • FINANCIAL TRANSPARENCY')}</Text>
              <Text style={styles.heroTitle}>{t('Resident Expense Inquiries')}</Text>
              <Text style={styles.heroSub}>
                {t('Provide transparent official answers to resident questions regarding society expenditures.')}
              </Text>

              <View style={styles.statsRow}>
                <View style={styles.statTile}>
                  <Text style={styles.statVal}>{stats.expenses}</Text>
                  <Text style={styles.statLbl}>{t('Expenses')}</Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statVal}>{stats.pending}</Text>
                  <Text style={styles.statLbl}>{t('Pending Reply')}</Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statVal}>{stats.answered}</Text>
                  <Text style={styles.statLbl}>{t('Answered')}</Text>
                </View>
              </View>
            </View>

            <View style={styles.tabsCard}>
              <View style={styles.tabsRow}>
                {[
                  { key: 'ALL', label: t('All Inquiries') },
                  { key: 'PENDING', label: `${t('Needs Reply')} (${stats.pending})` },
                  { key: 'ANSWERED', label: `${t('Answered')} (${stats.answered})` },
                ].map((tab) => {
                    const active = filterTab === tab.key;
                    return (
                      <TouchableOpacity
                        key={tab.key}
                        style={[styles.tabPill, active && styles.tabPillActive]}
                        onPress={() => setFilterTab(tab.key)}
                      >
                        <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
                      </TouchableOpacity>
                    );
                })}
              </View>
            </View>

            {loading ? (
              <View style={styles.stateCard}>
                <ActivityIndicator color="#4F46E5" size="large"/>
                <Text style={styles.stateSub}>{t('Loading resident inquiries...')}</Text>
              </View>
            ) : filteredEntries.length > 0 ? (
              filteredEntries.map(({ entry, queries }) => (
                <View key={entry._id} style={styles.entryCard}>
                  <View style={styles.entryHeader}>
                    <View style={styles.catBadge}>
                      <Text style={styles.catBadgeText}>{entry.category}</Text>
                    </View>
                    <Text style={styles.entryAmount}>
                      ₹{((entry.amountPaise || 0) / 100).toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <Text style={styles.entryDesc}>{entry.description}</Text>

                  <View style={{ gap: 10 }}>
                    {queries.map((q) => {
                        const isReplying = replyingId === q._id;
                        const officialReply = q.answer || q.presidentReply;
                        const isAnswered = !!officialReply;
                        return (
                          <View key={q._id} style={styles.qBox}>
                            <View style={styles.qTopRow}>
                              <View style={styles.qTitleWrap}>
                                <MaterialCommunityIcons name="help-circle-outline" size={17} color="#4F46E5"/>
                                <Text style={styles.qText}>{q.question}</Text>
                              </View>
                              <View style={[styles.qBadge, isAnswered ? styles.qBadgeDone : styles.qBadgePending]}>
                                <Text style={[styles.qBadgeText, { color: isAnswered ? '#15803D' : '#B45309' }]}>
                                  {isAnswered ? t('Answered') : t('Needs Reply')}
                                </Text>
                              </View>
                            </View>

                            <Text style={styles.qMeta}>
                              {t('Asked on {{date}}', { date: new Date(q.createdAt).toLocaleDateString('en-IN') })}
                            </Text>

                            {isAnswered ? (
                              <View style={styles.aBox}>
                                <View style={styles.aHeader}>
                                  <MaterialCommunityIcons name="shield-check" size={15} color="#1E40AF"/>
                                  <Text style={styles.aText}>{t('President Official Reply')}</Text>
                                </View>
                                <Text style={styles.aBody}>{officialReply}</Text>
                              </View>
                            ) : (
                              <View style={styles.replyForm}>
                                <TextInput
                                  style={styles.replyInput}
                                  placeholder={t('Type official reply to resident...')}
                                  placeholderTextColor="#94A3B8"
                                  value={replyTextMap[q._id] || ''}
                                  onChangeText={(v) => setReplyTextMap((prev) => ({ ...prev, [q._id]: v }))}
                                  multiline
                                />
                                <TouchableOpacity
                                  activeOpacity={0.85}
                                  style={[styles.replyBtn, isReplying && { opacity: 0.7 }]}
                                  onPress={() => handleReply(q._id)}
                                  disabled={isReplying}
                                >
                                  {isReplying ? (
                                    <ActivityIndicator color="#FFFFFF" size="small"/>
                                  ) : (
                                    <>
                                      <MaterialCommunityIcons name="send-check-outline" size={16} color="#FFFFFF"/>
                                      <Text style={styles.replyBtnText}>{t('Publish Official Reply')}</Text>
                                    </>
                                  )}
                                </TouchableOpacity>
                              </View>
                            )}
                          </View>
                        );
                    })}
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.stateCard}>
                <View style={styles.emptyIconCircle}>
                  <MaterialCommunityIcons name="comment-check-outline" size={34} color="#16A34A"/>
                </View>
                <Text style={styles.emptyTitle}>
                  {filterTab === 'PENDING' ? t('All inquiries answered!') : t('No resident questions found')}
                </Text>
                <Text style={styles.stateSub}>
                  {t('When residents ask about a society expense entry, their questions will appear here.')}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#3730A3',
        borderRadius: 18,
        padding: 18,
        gap: 6,
        shadowColor: '#312E81',
        shadowOpacity: 0.16,
        shadowRadius: 10,
        elevation: 3,
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#C7D2FE', letterSpacing: 0.6 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#E0E7FF', lineHeight: 18 },
    statsRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
    statTile: {
        flex: 1,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    statVal: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
    statLbl: { fontSize: 11, fontWeight: '600', color: '#E0E7FF', marginTop: 2 },
    tabsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 6,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    tabsRow: { flexDirection: 'row', gap: 6 },
    tabPill: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
    },
    tabPillActive: { backgroundColor: '#4F46E5' },
    tabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    tabTextActive: { color: '#FFFFFF' },
    entryCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        borderLeftColor: '#4F46E5',
        gap: 10,
    },
    entryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    catBadge: { backgroundColor: '#EEF2FF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
    catBadgeText: { fontSize: 12, fontWeight: '800', color: '#4338CA' },
    entryAmount: { fontSize: 17, fontWeight: '800', color: '#DC2626' },
    entryDesc: { fontSize: 13, color: '#334155', lineHeight: 18 },
    qBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    qTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
    qTitleWrap: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
    qText: { flex: 1, fontSize: 14, fontWeight: '700', color: '#0F172A' },
    qBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    qBadgePending: { backgroundColor: '#FEF3C7' },
    qBadgeDone: { backgroundColor: '#DCFCE7' },
    qBadgeText: { fontSize: 10, fontWeight: '800' },
    qMeta: { fontSize: 11, color: '#64748B' },
    aBox: { backgroundColor: '#EFF6FF', borderRadius: 10, padding: 10, marginTop: 4, gap: 4 },
    aHeader: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    aText: { fontSize: 11, fontWeight: '800', color: '#1E40AF' },
    aBody: { fontSize: 13, color: '#1E3A8A', lineHeight: 18 },
    replyForm: { marginTop: 6, gap: 8 },
    replyInput: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        padding: 10,
        fontSize: 13,
        minHeight: 68,
        textAlignVertical: 'top',
        color: '#0F172A',
    },
    replyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#4F46E5',
        borderRadius: 10,
        paddingVertical: 11,
    },
    replyBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
    stateCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyIconCircle: {
        width: 68,
        height: 68,
        borderRadius: 34,
        backgroundColor: '#F0FDF4',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
    stateSub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 380 },
});
