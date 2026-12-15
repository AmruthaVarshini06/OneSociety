import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Modal, Image, TextInput, Alert, } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getMaintenanceAccounts, raiseExpenseQuery, getExpenseQueries, } from '../../../../src/services/society-help';
import apiClient from '../../../../src/api/client';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber, translateIfKnown } from '../../../../src/i18n';
export default function MaintenanceAccountsScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filterType, setFilterType] = useState('ALL');
    const [proofModalPhoto, setProofModalPhoto] = useState(null);
    const [queryModalEntry, setQueryModalEntry] = useState(null);
    const [questionText, setQuestionText] = useState('');
    const [existingQueries, setExistingQueries] = useState([]);
    const [submittingQuery, setSubmittingQuery] = useState(false);
    const loadData = async () => {
        try {
            const res = await getMaintenanceAccounts();
            setData(res.data);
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
    const handleOpenQueries = async (entry) => {
        setQueryModalEntry(entry);
        setQuestionText('');
        try {
            const res = await getExpenseQueries(entry._id);
            setExistingQueries(res.data || []);
        }
        catch {
            setExistingQueries([]);
        }
    };
    const handleSendQuery = async () => {
        if (!questionText.trim() || !queryModalEntry)
            return;
        try {
            setSubmittingQuery(true);
            await raiseExpenseQuery(queryModalEntry._id, questionText.trim());
            Alert.alert(t('Query Posted'), t('Your question has been posted to the society president.'));
            const res = await getExpenseQueries(queryModalEntry._id);
            setExistingQueries(res.data || []);
            setQuestionText('');
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to post query.'));
        }
        finally {
            setSubmittingQuery(false);
        }
    };
    const balanceRs = Math.round((data?.currentBalancePaise || 0) / 100);
    const incomeRs = Math.round((data?.totalIncomePaise || 0) / 100);
    const expenseRs = Math.round((data?.totalExpensePaise || 0) / 100);
    const filteredEntries = (data?.entries || []).filter((e) => {
        if (filterType === 'ALL')
            return true;
        return e.entryType === filterType;
    });
    const formatShortRupees = (val) => {
        if (val >= 100000)
            return `₹${(val / 100000).toFixed(1)}L`;
        if (val >= 1000)
            return `₹${(val / 1000).toFixed(1)}k`;
        return `₹${val}`;
    };
    const formatMonthLabel = (raw) => {
        if (!raw)
            return '';
        const str = String(raw);
        const match = str.match(/^(\d{4})-(\d{2})/);
        if (match) {
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const idx = parseInt(match[2], 10) - 1;
            return `${months[idx] || match[2]} '${match[1].slice(2)}`;
        }
        return str;
    };
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
                setRefreshing(true);
                loadData();
            }}/>}>
      <View style={styles.innerWrap}>
      
      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>{t('TOTAL SOCIETY FUND BALANCE')}</Text>
        <Text style={styles.balanceAmount}>₹{formatLocaleNumber(balanceRs)}</Text>

        <View style={styles.cashFlowRow}>
          <View style={styles.cashFlowBox}>
            <View style={[styles.flowIconBadge, { backgroundColor: 'rgba(34,197,94,0.2)' }]}>
              <MaterialCommunityIcons name="arrow-bottom-left" size={16} color="#4ADE80"/>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cashFlowLabel}>{t('Dues Collected')}</Text>
              <Text style={styles.cashFlowValue}>₹{formatLocaleNumber(incomeRs)}</Text>
            </View>
          </View>
          <View style={styles.cashFlowBox}>
            <View style={[styles.flowIconBadge, { backgroundColor: 'rgba(239,68,68,0.2)' }]}>
              <MaterialCommunityIcons name="arrow-top-right" size={16} color="#FCA5A5"/>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cashFlowLabel}>{t('Expense')}</Text>
              <Text style={styles.cashFlowValue}>₹{formatLocaleNumber(expenseRs)}</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity style={styles.payDuesShortcut} onPress={() => router.push('/(app)/society-help/maintenance/pay')}>
          <MaterialCommunityIcons name="credit-card-check" size={18} color="#FFFFFF"/>
          <Text style={styles.payDuesShortcutText}>{t('Pay My Flat Maintenance Due')}</Text>
        </TouchableOpacity>
      </View>

      
      {data?.efficiencyIndicators ? (<View style={styles.indicatorsGrid}>
          <View style={styles.indicatorCard}>
            <View style={styles.indTopRow}>
              <View style={[styles.indIconBox, { backgroundColor: '#DCFCE7' }]}>
                <MaterialCommunityIcons name="file-check-outline" size={20} color="#16A34A"/>
              </View>
              <Text style={[styles.indVal, { color: '#15803D' }]}>{data.efficiencyIndicators.proofSharePercent}%</Text>
            </View>
            <Text style={styles.indTitle}>{t('Proof Share')}</Text>
            <Text style={styles.indSub}>{t('Expenses with verified bills')}</Text>
          </View>
          <View style={styles.indicatorCard}>
            <View style={styles.indTopRow}>
              <View style={[styles.indIconBox, { backgroundColor: '#DBEAFE' }]}>
                <MaterialCommunityIcons name="cash-check" size={20} color="#2563EB"/>
              </View>
              <Text style={[styles.indVal, { color: '#1D4ED8' }]}>{data.efficiencyIndicators.collectionRatePercent}%</Text>
            </View>
            <Text style={styles.indTitle}>{t('Collection Rate')}</Text>
            <Text style={styles.indSub}>{t('Dues paid on time')}</Text>
          </View>
          <View style={styles.indicatorCard}>
            <View style={styles.indTopRow}>
              <View style={[styles.indIconBox, { backgroundColor: '#FEF3C7' }]}>
                <MaterialCommunityIcons name="clock-outline" size={20} color="#D97706"/>
              </View>
              <Text style={[styles.indVal, { color: '#B45309' }]}>{data.efficiencyIndicators.monthsBalanceRemaining} {t('mo')}</Text>
            </View>
            <Text style={styles.indTitle}>{t('Burn Runway')}</Text>
            <Text style={styles.indSub}>{t('Fund runway at avg burn')}</Text>
          </View>
          <View style={styles.indicatorCard}>
            <View style={styles.indTopRow}>
              <View style={[styles.indIconBox, { backgroundColor: '#F3E8FF' }]}>
                <MaterialCommunityIcons name="wrench-outline" size={20} color="#7C3AED"/>
              </View>
              <Text style={[styles.indVal, { color: '#6D28D9' }]}>{data.efficiencyIndicators.complaintLinkedSharePercent}%</Text>
            </View>
            <Text style={styles.indTitle}>{t('Complaint Linked')}</Text>
            <Text style={styles.indSub}>{t('Direct issue fixes')}</Text>
          </View>
        </View>) : null}

      
      {data?.monthlyChartData && data.monthlyChartData.length > 0 ? (<View style={styles.chartCard}>
          <View style={styles.chartHeaderRow}>
            <Text style={styles.chartTitle}>{t('Monthly Collections vs Expenses')}</Text>
            <View style={styles.chartLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#16A34A' }]}/>
                <Text style={styles.legendText}>{t('Dues Collected')}</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#DC2626' }]}/>
                <Text style={styles.legendText}>{t('Expense')}</Text>
              </View>
            </View>
          </View>
          <View style={styles.chartRow}>
            {data.monthlyChartData.map((m) => {
                const maxVal = Math.max(m.incomeRs, m.expenseRs, 10000);
                const incHeight = Math.max(16, (m.incomeRs / maxVal) * 84);
                const expHeight = Math.max(16, (m.expenseRs / maxVal) * 84);
                return (<View key={m.month} style={styles.barGroup}>
                  <View style={styles.barsContainer}>
                    <View style={styles.barCol}>
                      <Text style={styles.barValueText}>{formatShortRupees(m.incomeRs)}</Text>
                      <View style={[styles.bar, styles.barIncome, { height: incHeight }]}/>
                    </View>
                    <View style={styles.barCol}>
                      <Text style={styles.barValueText}>{formatShortRupees(m.expenseRs)}</Text>
                      <View style={[styles.bar, styles.barExpense, { height: expHeight }]}/>
                    </View>
                  </View>
                  <Text style={styles.barLabel}>{formatMonthLabel(m.month)}</Text>
                </View>);
            })}
          </View>
        </View>) : null}

      
      {data?.categorySpending && data.categorySpending.length > 0 ? (<View style={styles.categoryCard}>
          <Text style={styles.chartTitle}>{t('Category Spending vs Budget')}</Text>
          {data.categorySpending.map((cat) => (<View key={cat.category} style={styles.catRow}>
              <View style={styles.catHeader}>
                <Text style={styles.catName}>{translateIfKnown(`expenseCategory.${cat.category}`, cat.category)}</Text>
                <Text style={styles.catAmount}>₹{formatLocaleNumber(cat.amountRs)}</Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[
                    styles.progressBar,
                    {
                        width: `${Math.min(100, cat.sharePercent)}%`,
                        backgroundColor: cat.amountRs > cat.budgetRs && cat.budgetRs > 0 ? '#DC2626' : '#1E3A8A',
                    },
                ]}/>
              </View>
              <Text style={styles.catMeta}>
                {t('{{percent}}% of total expenses • Budget: ₹{{budget}}/mo', { percent: cat.sharePercent, budget: formatLocaleNumber(cat.budgetRs) })}
              </Text>
            </View>))}
        </View>) : null}

      
      <View style={styles.ledgerHeader}>
        <Text style={styles.chartTitle}>{t('Transparent Transaction Ledger')}</Text>
        <View style={styles.filterTabs}>
          {['ALL', 'EXPENSE', 'INCOME'].map((tab) => (<TouchableOpacity key={tab} style={[styles.fTab, filterType === tab && styles.fTabActive]} onPress={() => setFilterType(tab)}>
              <Text style={[styles.fTabText, filterType === tab && styles.fTabTextActive]}>
                {tab === 'INCOME' ? t('Dues Collected') : t(tab)}
              </Text>
            </TouchableOpacity>))}
        </View>
      </View>

      {loading ? (<ActivityIndicator color="#1E3A8A" style={{ marginTop: 20 }}/>) : (filteredEntries.map((entry) => {
            const isIncome = entry.entryType === 'INCOME';
            return (<View key={entry._id} style={styles.txnCard}>
              <View style={styles.txnHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.txnCategory}>{translateIfKnown(`expenseCategory.${entry.category}`, entry.category)}</Text>
                  <Text style={styles.txnDesc}>{entry.description}</Text>
                </View>
                <Text style={[
                    styles.txnAmount,
                    isIncome ? { color: '#16A34A' } : { color: '#DC2626' },
                ]}>
                  {isIncome ? '+' : '-'}₹{formatLocaleNumber(entry.amountPaise / 100)}
                </Text>
              </View>

              <View style={styles.txnMetaRow}>
                <Text style={styles.txnMeta}>
                  {entry.entryNumber} • {formatLocaleDate(entry.date, { month: 'short', day: 'numeric' })} • {translateIfKnown(`paymentMode.${entry.paymentMode}`, entry.paymentMode)}
                </Text>
                <Text style={styles.txnPayee}>{entry.payeeOrPayer}</Text>
              </View>

              
              {entry.linkedComplaintNumber ? (<View style={styles.complaintLinkedBox}>
                  <MaterialCommunityIcons name="link-variant" size={14} color="#1E40AF"/>
                  <Text style={styles.complaintLinkedText}>
                    {t('Linked Issue #{{num}} (Verified fix)', { num: entry.linkedComplaintNumber })}
                  </Text>
                </View>) : null}

              
              <View style={styles.txnActionRow}>
                {entry.proofPhotos && entry.proofPhotos.length > 0 ? (<TouchableOpacity style={styles.proofBtn} onPress={() => setProofModalPhoto(entry.proofPhotos[0])}>
                    <MaterialCommunityIcons name="file-check" size={16} color="#16A34A"/>
                    <Text style={styles.proofBtnText}>{t('View Bill / Work Proof')}</Text>
                  </TouchableOpacity>) : (<Text style={styles.noProofText}>{t('No receipt photo')}</Text>)}

                {!isIncome ? (<TouchableOpacity style={styles.queryBtn} onPress={() => handleOpenQueries(entry)}>
                    <MaterialCommunityIcons name="comment-question-outline" size={16} color="#1E3A8A"/>
                    <Text style={styles.queryBtnText}>{t('Questions')}</Text>
                  </TouchableOpacity>) : null}
              </View>
            </View>);
        }))}

      
      <Modal visible={!!proofModalPhoto} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.photoModalContent}>
            <View style={styles.photoModalHeader}>
              <Text style={styles.photoModalTitle}>{t('Verified Expense Proof')}</Text>
              <TouchableOpacity onPress={() => setProofModalPhoto(null)}>
                <MaterialCommunityIcons name="close" size={24} color="#6B7280"/>
              </TouchableOpacity>
            </View>
            {proofModalPhoto ? (<Image source={{ uri: proofModalPhoto.startsWith('/') ? `${apiClient.defaults.baseURL}${proofModalPhoto}` : proofModalPhoto }} style={styles.fullProofImg} resizeMode="contain"/>) : null}
          </View>
        </View>
      </Modal>

      
      <Modal visible={!!queryModalEntry} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.queryModalContent}>
            <View style={styles.photoModalHeader}>
              <Text style={styles.photoModalTitle}>{t('Resident Expense Query')}</Text>
              <TouchableOpacity onPress={() => setQueryModalEntry(null)}>
                <MaterialCommunityIcons name="close" size={24} color="#6B7280"/>
              </TouchableOpacity>
            </View>

            {queryModalEntry ? (<ScrollView>
                <Text style={styles.queryEntryName}>
                  {translateIfKnown(`expenseCategory.${queryModalEntry.category}`, queryModalEntry.category)}: {queryModalEntry.description} (₹
                  {formatLocaleNumber(queryModalEntry.amountPaise / 100)})
                </Text>

                
                {existingQueries.map((q) => (<View key={q._id} style={styles.qaCard}>
                    <Text style={styles.qText}>❓ {q.question}</Text>
                    {q.answer ? (<View style={styles.answerBox}>
                        <Text style={styles.aText}>{t('🛡️ President Reply:')} {q.answer}</Text>
                      </View>) : (<Text style={styles.pendingAnswer}>{t('Awaiting reply from president...')}</Text>)}
                  </View>))}

                
                <Text style={styles.askLabel}>{t('Ask a question about this expense:')}</Text>
                <TextInput style={styles.queryInput} placeholder={t('e.g. Which vendor did the repairs? Was warranty provided?')} value={questionText} onChangeText={setQuestionText} multiline/>

                <TouchableOpacity style={styles.sendQueryBtn} onPress={handleSendQuery} disabled={submittingQuery}>
                  {submittingQuery ? (<ActivityIndicator color="#FFFFFF"/>) : (<Text style={styles.sendQueryBtnText}>{t('Post Question to President')}</Text>)}
                </TouchableOpacity>
              </ScrollView>) : null}
          </View>
        </View>
      </Modal>
      </View>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center' },
    balanceCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        marginBottom: 16,
        shadowColor: '#1E3A8A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 3,
    },
    balanceLabel: { fontSize: 12, fontWeight: '700', color: '#93C5FD', letterSpacing: 1 },
    balanceAmount: { fontSize: 36, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
    cashFlowRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
    cashFlowBox: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: 'rgba(255,255,255,0.12)',
        padding: 10,
        borderRadius: 12,
    },
    flowIconBadge: { width: 32, height: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
    cashFlowLabel: { fontSize: 11, color: '#BFDBFE', fontWeight: '600' },
    cashFlowValue: { fontSize: 15, color: '#FFFFFF', fontWeight: '800', marginTop: 1 },
    payDuesShortcut: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#2563EB',
        paddingVertical: 12,
        borderRadius: 12,
        marginTop: 16,
    },
    payDuesShortcutText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    indicatorsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
    indicatorCard: {
        flexGrow: 1,
        flexBasis: '47%',
        minWidth: 150,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    indTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
    indIconBox: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
    indVal: { fontSize: 22, fontWeight: '900', color: '#1E3A8A' },
    indTitle: { fontSize: 14, fontWeight: '800', color: '#1E293B' },
    indSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
    chartCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginBottom: 16,
    },
    chartHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    chartTitle: { fontSize: 16, fontWeight: '800', color: '#1E293B' },
    chartRow: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'flex-end',
        minHeight: 132,
        paddingTop: 18,
        paddingBottom: 6,
        marginTop: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    barGroup: { alignItems: 'center', gap: 6 },
    barsContainer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    barCol: { alignItems: 'center', gap: 4 },
    barValueText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    bar: { width: 22, borderRadius: 6 },
    barIncome: { backgroundColor: '#16A34A' },
    barExpense: { backgroundColor: '#DC2626' },
    barLabel: { fontSize: 12, color: '#475569', fontWeight: '700' },
    chartLegend: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendDot: { width: 10, height: 10, borderRadius: 5 },
    legendText: { fontSize: 12, color: '#475569', fontWeight: '600' },
    categoryCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginBottom: 16,
    },
    catRow: { marginBottom: 12 },
    catHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
    catName: { fontSize: 13, fontWeight: '700', color: '#334155' },
    catAmount: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    progressTrack: { height: 8, backgroundColor: '#F1F5F9', borderRadius: 4, overflow: 'hidden' },
    progressBar: { height: 8, borderRadius: 4 },
    catMeta: { fontSize: 11, color: '#64748B', marginTop: 3 },
    ledgerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    filterTabs: { flexDirection: 'row', gap: 6 },
    fTab: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: '#E2E8F0' },
    fTabActive: { backgroundColor: '#1E3A8A' },
    fTabText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    fTabTextActive: { color: '#FFFFFF' },
    txnCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    txnHeader: { flexDirection: 'row', justifyContent: 'space-between' },
    txnCategory: { fontSize: 15, fontWeight: '800', color: '#1E293B' },
    txnDesc: { fontSize: 12, color: '#64748B', marginTop: 2 },
    txnAmount: { fontSize: 16, fontWeight: '900' },
    txnMetaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
    txnMeta: { fontSize: 11, color: '#94A3B8' },
    txnPayee: { fontSize: 11, fontWeight: '700', color: '#475569' },
    complaintLinkedBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#EFF6FF',
        padding: 6,
        borderRadius: 6,
        marginTop: 8,
        gap: 4,
    },
    complaintLinkedText: { fontSize: 11, fontWeight: '700', color: '#1E40AF' },
    txnActionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
    proofBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#F0FDF4',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    proofBtnText: { fontSize: 12, fontWeight: '700', color: '#15803D' },
    noProofText: { fontSize: 11, color: '#94A3B8' },
    queryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    queryBtnText: { fontSize: 12, fontWeight: '700', color: '#1E3A8A' },
    modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 },
    photoModalContent: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, alignItems: 'center' },
    photoModalHeader: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
    photoModalTitle: { fontSize: 17, fontWeight: '800', color: '#1E293B' },
    fullProofImg: { width: '100%', height: 320, borderRadius: 12 },
    queryModalContent: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, maxHeight: '85%' },
    queryEntryName: { fontSize: 14, fontWeight: '700', color: '#1E3A8A', marginBottom: 12 },
    qaCard: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, marginBottom: 8 },
    qText: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
    answerBox: { backgroundColor: '#EFF6FF', padding: 8, borderRadius: 6, marginTop: 6 },
    aText: { fontSize: 12, fontWeight: '600', color: '#1E40AF' },
    pendingAnswer: { fontSize: 11, color: '#D97706', marginTop: 4, fontStyle: 'italic' },
    askLabel: { fontSize: 13, fontWeight: '700', color: '#334155', marginTop: 12, marginBottom: 6 },
    queryInput: {
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        padding: 10,
        height: 70,
        textAlignVertical: 'top',
    },
    sendQueryBtn: { backgroundColor: '#1E3A8A', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 10 },
    sendQueryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
