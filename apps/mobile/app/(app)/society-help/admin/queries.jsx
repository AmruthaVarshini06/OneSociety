import React, { useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getMaintenanceAccounts, getExpenseQueries, replyExpenseQuery } from '../../../../src/services/society-help';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber, translateIfKnown } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';

const FILTER_TABS = [
    { key: 'ALL', label: 'All' },
    { key: 'PENDING', label: 'Pending Reply' },
    { key: 'ANSWERED', label: 'Answered' },
];

function getCategoryMeta(cat) {
    const key = String(cat || '').toUpperCase();
    if (key.includes('ELECTRIC')) return { icon: 'flash-outline', bg: '#FEF3C7', color: '#B45309' };
    if (key.includes('LIFT')) return { icon: 'elevator-passenger-outline', bg: '#E0F2FE', color: '#0369A1' };
    if (key.includes('SECURITY')) return { icon: 'shield-account-outline', bg: '#EDE9FE', color: '#5B21B6' };
    if (key.includes('WATER')) return { icon: 'water-outline', bg: '#DBEAFE', color: '#1D4ED8' };
    if (key.includes('GARDEN') || key.includes('CLEAN')) return { icon: 'broom', bg: '#DCFCE7', color: '#15803D' };
    return { icon: 'receipt-text-outline', bg: '#F1F5F9', color: '#334155' };
}

function formatCategoryLabel(cat, t) {
    const translated = translateIfKnown(`expenseCategory.${cat}`, '');
    if (translated) return translated;
    return String(cat || t('Expense'))
        .replace(/_/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function PresidentQueriesScreen() {
    const { t } = useTranslation();
    const [entriesWithQueries, setEntriesWithQueries] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filterTab, setFilterTab] = useState('ALL');
    const [replyTextMap, setReplyTextMap] = useState({});
    const [replyingId, setReplyingId] = useState(null);
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    const loadData = async (isManual = false) => {
        if (isManual) setRefreshing(true);
        try {
            const accRes = await getMaintenanceAccounts();
            const entries = accRes.data.entries || [];
            const fetched = await Promise.all(
                entries.map(async (entry) => {
                    try {
                        const qRes = await getExpenseQueries(entry._id);
                        const queries = Array.isArray(qRes.data) ? qRes.data : [];
                        return queries.length > 0 ? { entry, queries } : null;
                    } catch {
                        return null;
                    }
                })
            );
            setEntriesWithQueries(fetched.filter(Boolean));
        } catch {
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [])
    );

    const stats = useMemo(() => {
        let total = 0;
        let pending = 0;
        let answered = 0;
        for (const item of entriesWithQueries) {
            for (const q of item.queries) {
                total += 1;
                if (q.answer) answered += 1;
                else pending += 1;
            }
        }
        return { total, pending, answered };
    }, [entriesWithQueries]);

    const filteredEntries = useMemo(() => {
        if (filterTab === 'ALL') return entriesWithQueries;
        return entriesWithQueries
            .map(({ entry, queries }) => ({
                entry,
                queries: queries.filter((q) => (filterTab === 'PENDING' ? !q.answer : Boolean(q.answer))),
            }))
            .filter((item) => item.queries.length > 0);
    }, [entriesWithQueries, filterTab]);

    const handleReply = async (queryId) => {
        const answer = replyTextMap[queryId]?.trim();
        if (!answer) {
            const msg = t('Please type a reply message.');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Required'), msg);
            return;
        }
        try {
            setReplyingId(queryId);
            setFeedback({ type: '', text: '' });
            const res = await replyExpenseQuery(queryId, answer);
            const savedAnswer = res?.data?.answer || res?.data?.presidentReply || res?.data?.president_reply || answer;
            const savedRepliedAt = res?.data?.repliedAt || res?.data?.replied_at || new Date().toISOString();
            setEntriesWithQueries((prev) =>
                prev.map((item) => ({
                    ...item,
                    queries: item.queries.map((q) =>
                        q._id === queryId || q.id === queryId
                            ? {
                                  ...q,
                                  answer: savedAnswer,
                                  presidentReply: savedAnswer,
                                  repliedAt: savedRepliedAt,
                                  status: 'ANSWERED',
                              }
                            : q
                    ),
                }))
            );
            const msg = t('Your reply is now published publicly on this expense.');
            setFeedback({ type: 'success', text: msg });
            Alert.alert(t('Reply Sent'), msg);
            setReplyTextMap((prev) => ({ ...prev, [queryId]: '' }));
            await loadData();
        } catch (err) {
            const msg = err.response?.data?.error || t('Failed to send reply.');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        } finally {
            setReplyingId(null);
        }
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.scroll}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} />}
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.heroEyebrow}>
                                {t('FINANCIAL TRANSPARENCY • RESIDENT QUERIES')}
                            </Text>
                            <Text style={styles.heroTitle}>{t('Resident Expense Inquiries')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Provide transparent official answers to resident questions regarding society expenditures.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.refreshBtn}
                            activeOpacity={0.85}
                            onPress={() => loadData(true)}
                        >
                            <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.kpiRow}>
                        <View style={styles.kpiTile}>
                            <Text style={styles.kpiVal}>{stats.pending}</Text>
                            <Text style={styles.kpiLbl}>{t('Pending Reply')}</Text>
                        </View>
                        <View style={styles.kpiTile}>
                            <Text style={styles.kpiVal}>{stats.answered}</Text>
                            <Text style={styles.kpiLbl}>{t('Answered')}</Text>
                        </View>
                        <View style={styles.kpiTile}>
                            <Text style={styles.kpiVal}>{stats.total}</Text>
                            <Text style={styles.kpiLbl}>{t('Total Questions')}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.filterBar}>
                    {FILTER_TABS.map((tab) => {
                        const active = filterTab === tab.key;
                        const count =
                            tab.key === 'PENDING'
                                ? stats.pending
                                : tab.key === 'ANSWERED'
                                    ? stats.answered
                                    : stats.total;
                        return (
                            <TouchableOpacity
                                key={tab.key}
                                style={[styles.filterPill, active && styles.filterPillActive]}
                                activeOpacity={0.85}
                                onPress={() => setFilterTab(tab.key)}
                            >
                                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                                    {`${t(tab.label)} (${count})`}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {feedback.text ? (
                    <View
                        style={[
                            styles.feedbackBanner,
                            feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
                        ]}
                    >
                        <MaterialCommunityIcons
                            name={feedback.type === 'error' ? 'alert-circle-outline' : 'check-circle-outline'}
                            size={18}
                            color={feedback.type === 'error' ? '#B91C1C' : '#15803D'}
                        />
                        <Text
                            style={[
                                styles.feedbackText,
                                { color: feedback.type === 'error' ? '#B91C1C' : '#15803D' },
                            ]}
                        >
                            {feedback.text}
                        </Text>
                    </View>
                ) : null}

                {loading ? (
                    <View style={styles.emptyCard}>
                        <ActivityIndicator color="#1E3A8A" />
                        <Text style={styles.emptySub}>{t('Loading expense inquiries...')}</Text>
                    </View>
                ) : filteredEntries.length > 0 ? (
                    filteredEntries.map(({ entry, queries }) => {
                        const catMeta = getCategoryMeta(entry.category);
                        return (
                            <View key={entry._id} style={styles.entryCard}>
                                <View style={styles.entryHeader}>
                                    <View style={[styles.catIconBox, { backgroundColor: catMeta.bg }]}>
                                        <MaterialCommunityIcons name={catMeta.icon} size={20} color={catMeta.color} />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.entryCat}>
                                            {formatCategoryLabel(entry.category, t)}
                                        </Text>
                                        <TranslatedText style={styles.entryDesc}>{entry.description}</TranslatedText>
                                    </View>
                                    <View style={styles.amountPill}>
                                        <Text style={styles.entryAmount}>
                                            ₹{formatLocaleNumber(entry.amountPaise / 100)}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.queriesList}>
                                    {queries.map((q) => {
                                        const isReplying = replyingId === q._id;
                                        const isAnswered = Boolean(q.answer);
                                        return (
                                            <View
                                                key={q._id}
                                                style={[
                                                    styles.qBox,
                                                    { borderLeftColor: isAnswered ? '#16A34A' : '#D97706' },
                                                ]}
                                            >
                                                <View style={styles.qTopRow}>
                                                    <View style={{ flex: 1 }}>
                                                        <TranslatedText style={styles.qText}>{q.question}</TranslatedText>
                                                        <Text style={styles.qMeta}>
                                                            {`${t('Asked on')} ${formatLocaleDate(q.createdAt)}`}
                                                        </Text>
                                                    </View>
                                                    <View
                                                        style={[
                                                            styles.statusBadge,
                                                            { backgroundColor: isAnswered ? '#DCFCE7' : '#FEF3C7' },
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.statusBadgeText,
                                                                { color: isAnswered ? '#166534' : '#92400E' },
                                                            ]}
                                                        >
                                                            {isAnswered ? t('Answered') : t('Pending Reply')}
                                                        </Text>
                                                    </View>
                                                </View>

                                                {isAnswered ? (
                                                    <View style={styles.aBox}>
                                                        <View style={styles.aHeaderRow}>
                                                            <MaterialCommunityIcons name="shield-check" size={15} color="#1D4ED8" />
                                                            <Text style={styles.aText}>{t('President Official Reply')}</Text>
                                                        </View>
                                                        <Text style={styles.aBody}>{q.answer}</Text>
                                                    </View>
                                                ) : (
                                                    <View style={styles.replyForm}>
                                                        <TextInput
                                                            style={styles.replyInput}
                                                            placeholder={t('Type official reply to resident...')}
                                                            placeholderTextColor="#94A3B8"
                                                            value={replyTextMap[q._id] || ''}
                                                            onChangeText={(v) =>
                                                                setReplyTextMap((prev) => ({ ...prev, [q._id]: v }))
                                                            }
                                                            multiline
                                                        />
                                                        <TouchableOpacity
                                                            style={[styles.replyBtn, isReplying && { opacity: 0.7 }]}
                                                            activeOpacity={0.85}
                                                            onPress={() => handleReply(q._id)}
                                                            disabled={isReplying}
                                                        >
                                                            {isReplying ? (
                                                                <ActivityIndicator color="#FFFFFF" size="small" />
                                                            ) : (
                                                                <>
                                                                    <MaterialCommunityIcons name="send-check-outline" size={16} color="#FFFFFF" />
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
                        );
                    })
                ) : (
                    <View style={styles.emptyCard}>
                        <View style={styles.emptyIconCircle}>
                            <MaterialCommunityIcons name="comment-check-outline" size={30} color="#15803D" />
                        </View>
                        <Text style={styles.emptyText}>
                            {filterTab === 'PENDING'
                                ? t('All resident questions have been answered!')
                                : t('No resident questions found!')}
                        </Text>
                        <Text style={styles.emptySub}>
                            {t('Questions submitted by residents on ledger expenses will appear here.')}
                        </Text>
                    </View>
                )}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 900, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 16,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.1,
        color: '#BFDBFE',
        marginBottom: 4,
    },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 4, lineHeight: 19 },
    refreshBtn: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flex: 1,
        minWidth: 120,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    kpiVal: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11.5, fontWeight: '700', color: '#DBEAFE', marginTop: 2 },
    filterBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterPill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
    },
    filterPillActive: { backgroundColor: '#1E3A8A' },
    filterPillText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF' },
    feedbackBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
    },
    feedbackSuccess: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    feedbackError: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    feedbackText: { flex: 1, fontSize: 13, fontWeight: '700' },
    entryCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    entryHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    catIconBox: {
        width: 42,
        height: 42,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    entryCat: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    entryDesc: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
    amountPill: {
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
    },
    entryAmount: { fontSize: 14, fontWeight: '900', color: '#DC2626' },
    queriesList: { gap: 10 },
    qBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        gap: 10,
    },
    qTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    qText: { fontSize: 14, fontWeight: '700', color: '#0F172A', lineHeight: 20 },
    qMeta: { fontSize: 11.5, color: '#64748B', marginTop: 4 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    aBox: {
        backgroundColor: '#EFF6FF',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        gap: 4,
    },
    aHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    aText: { fontSize: 12, fontWeight: '800', color: '#1E40AF' },
    aBody: { fontSize: 13.5, color: '#1E3A8A', lineHeight: 19 },
    replyForm: { gap: 8 },
    replyInput: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        padding: 12,
        fontSize: 13.5,
        color: '#0F172A',
        minHeight: 72,
        textAlignVertical: 'top',
    },
    replyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 12,
    },
    replyBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 36,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyIconCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#DCFCE7',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    emptyText: { fontSize: 15.5, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },
});
