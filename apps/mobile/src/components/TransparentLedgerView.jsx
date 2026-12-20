import React, { useState, useCallback, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    RefreshControl,
    ActivityIndicator,
    Modal,
    Image,
    TextInput,
    Alert,
    Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
    getMaintenanceAccounts,
    raiseExpenseQuery,
    getExpenseQueries,
    replyExpenseQuery,
    downloadMonthlyStatementPdf,
} from '../services/society-help';
import apiClient from '../api/client';
import { formatLocaleDate, formatLocaleNumber, translateIfKnown } from '../i18n';
import SpeakButton from './SpeakButton';
import TranslatedText from './TranslatedText';
import { downloadAuthenticatedPdf, getActivePdfLanguage } from '../utils/downloadPdf';

export default function TransparentLedgerView({
    isPresident = false,
    embedded = false,
    refreshTrigger = 0,
}) {
    const { t } = useTranslation();
    const router = useRouter();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [filterType, setFilterType] = useState('ALL');
    const [proofModalPhoto, setProofModalPhoto] = useState(null);
    const [queryModalEntry, setQueryModalEntry] = useState(null);
    const [questionText, setQuestionText] = useState('');
    const [replyMap, setReplyMap] = useState({});
    const [replyingId, setReplyingId] = useState(null);
    const [existingQueries, setExistingQueries] = useState([]);
    const [submittingQuery, setSubmittingQuery] = useState(false);
    const [downloadingPdf, setDownloadingPdf] = useState(false);
    const [showAllMonths, setShowAllMonths] = useState(false);
    const [selectedLedgerMonth, setSelectedLedgerMonth] = useState('ALL');
    const [expandedIncomeMonths, setExpandedIncomeMonths] = useState({});

    const loadData = useCallback(async () => {
        try {
            setLoadError('');
            const res = await getMaintenanceAccounts();
            setData(res.data);
        } catch (err) {
            setLoadError(err?.response?.data?.message || err?.response?.data?.error || err?.message || 'Failed to load maintenance accounts');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    useEffect(() => {
        if (refreshTrigger > 0) {
            loadData();
        }
    }, [refreshTrigger, loadData]);

    const handleDownloadStatement = async () => {
        try {
            setDownloadingPdf(true);
            const targetMonth = selectedLedgerMonth !== 'ALL'
                ? selectedLedgerMonth
                : (data?.availableStatementMonths?.[0] || new Date().toISOString().slice(0, 7));
            const lang = getActivePdfLanguage();
            await downloadAuthenticatedPdf({
                requestFn: () => downloadMonthlyStatementPdf(targetMonth, lang),
                fallbackFilename: `maintenance-statement-${targetMonth}.pdf`,
                readyTitle: t('Statement Ready'),
                readyMessage: `${t('Monthly statement PDF generated for')} ${targetMonth}.`,
                errorTitle: t('Error'),
                fallbackError: t('Failed to download monthly statement PDF.'),
            });
        } finally {
            setDownloadingPdf(false);
        }
    };

    const handleOpenQueries = async (entry) => {
        setQueryModalEntry(entry);
        setQuestionText('');
        setReplyMap({});
        try {
            const res = await getExpenseQueries(entry._id);
            setExistingQueries(res.data || []);
        } catch {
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
        } catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to post query.'));
        } finally {
            setSubmittingQuery(false);
        }
    };

    const handlePresidentReply = async (queryId) => {
        const answer = replyMap[queryId]?.trim();
        if (!answer)
            return;
        try {
            setReplyingId(queryId);
            await replyExpenseQuery(queryId, answer);
            setExistingQueries((prev) =>
                prev.map((q) => (q._id === queryId || q.id === queryId ? { ...q, answer, presidentReply: answer, status: 'ANSWERED' } : q))
            );
            setReplyMap((prev) => ({ ...prev, [queryId]: '' }));
        } catch (err) {
            const msg = err.response?.data?.error || t('Failed to send reply.');
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
                window.alert(msg);
            } else {
                Alert.alert(t('Error'), msg);
            }
        } finally {
            setReplyingId(null);
        }
    };

    const balanceRs = Math.round((data?.currentBalancePaise || 0) / 100);
    const incomeRs = Math.round((data?.totalIncomePaise || 0) / 100);
    const expenseRs = Math.round((data?.totalExpensePaise || 0) / 100);

    const getEntryMonthKey = (entry) => {
        if (!entry?.date)
            return 'Other';
        const d = new Date(entry.date);
        if (Number.isNaN(d.getTime()))
            return 'Other';
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };

    const availableLedgerMonths = Array.from(
        new Set((data?.entries || []).map((e) => getEntryMonthKey(e)).filter((m) => m !== 'Other'))
    ).sort((a, b) => b.localeCompare(a));

    const filteredEntries = (data?.entries || []).filter((e) => {
        if (selectedLedgerMonth !== 'ALL' && getEntryMonthKey(e) !== selectedLedgerMonth)
            return false;
        if (filterType === 'ALL')
            return true;
        if (filterType === 'SALARY') {
            const text = `${e.category || ''} ${e.description || ''} ${e.paidTo || ''}`.toLowerCase();
            return e.entryType === 'EXPENSE' && (text.includes('salary') || text.includes('watchman') || text.includes('guard') || text.includes('security'));
        }
        return e.entryType === filterType;
    });

    const ledgerDisplayItems = (() => {
        const items = [];
        const incomeGroups = {};
        for (const entry of filteredEntries) {
            if (entry.entryType === 'INCOME') {
                const mk = getEntryMonthKey(entry);
                if (!incomeGroups[mk]) {
                    incomeGroups[mk] = {
                        kind: 'INCOME_GROUP',
                        monthKey: mk,
                        totalPaise: 0,
                        entries: [],
                    };
                    items.push(incomeGroups[mk]);
                }
                incomeGroups[mk].totalPaise += Number(entry.amountPaise || 0);
                incomeGroups[mk].entries.push(entry);
            } else {
                items.push({ kind: 'ENTRY', entry });
            }
        }
        return items;
    })();

    const toggleIncomeGroup = (monthKey) => {
        setExpandedIncomeMonths((prev) => ({ ...prev, [monthKey]: !prev[monthKey] }));
    };

    const formatMonthLabel = (raw) => {
        if (!raw)
            return '';
        const str = String(raw);
        const match = str.match(/^(\d{4})-(\d{2})/);
        if (match) {
            return formatLocaleDate(new Date(Number(match[1]), Number(match[2]) - 1, 1), { month: 'short', year: '2-digit' });
        }
        return str;
    };

    const parseMonthTimestamp = (raw) => {
        if (!raw)
            return 0;
        const str = String(raw).trim();
        const isoMatch = str.match(/^(\d{4})-(\d{2})/);
        if (isoMatch)
            return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, 1).getTime();
        const parsed = Date.parse(`1 ${str}`);
        return Number.isNaN(parsed) ? 0 : parsed;
    };

    const sortedMonthlyChartData = [...(data?.monthlyChartData || [])].sort(
        (a, b) => parseMonthTimestamp(a.month) - parseMonthTimestamp(b.month)
    );
    const ledgerVoiceSummary = `${t('TOTAL SOCIETY FUND BALANCE')}: ₹${formatLocaleNumber(balanceRs)}. ${t('Dues Collected')}: ₹${formatLocaleNumber(incomeRs)}. ${t('Expense')}: ₹${formatLocaleNumber(expenseRs)}.${(data?.anomalyCount || 0) > 0 ? ` ${data.anomalyCount} ${t('Unusual Expense(s) Flagged (>30% above 6-month average)')}.` : ''}`;

    const body = (
      <View style={styles.innerWrap}>
        <View style={styles.balanceCard}>
          <View style={styles.balanceTopRow}>
            <Text style={styles.balanceLabel}>{t('TOTAL SOCIETY FUND BALANCE')}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <SpeakButton text={ledgerVoiceSummary} label={t('Read Summary')} variant="dark" compact />
              {isPresident ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t('Refresh')}
                  style={styles.refreshMiniBtn}
                  onPress={() => {
                      setRefreshing(true);
                      loadData();
                  }}
                >
                  <MaterialCommunityIcons name="refresh" size={16} color="#DBEAFE" />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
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

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            {isPresident ? (
              <TouchableOpacity
                style={[styles.payDuesShortcut, { flex: 1, marginTop: 0 }]}
                onPress={() => router.push('/(app)/society-help/admin/queries')}
              >
                <MaterialCommunityIcons name="comment-question-outline" size={18} color="#FFFFFF"/>
                <Text style={styles.payDuesShortcutText}>{t('Resident Inquiries')}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.payDuesShortcut, { flex: 1, marginTop: 0 }]}
                onPress={() => router.push('/(app)/society-help/maintenance/pay')}
              >
                <MaterialCommunityIcons name="credit-card-check" size={18} color="#FFFFFF"/>
                <Text style={styles.payDuesShortcutText}>{t('Pay My Flat Maintenance Due')}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.payDuesShortcut, { flex: 1, marginTop: 0, backgroundColor: '#0F766E' }]}
              disabled={downloadingPdf}
              onPress={handleDownloadStatement}
            >
              <MaterialCommunityIcons name="file-pdf-box" size={18} color="#FFFFFF"/>
              <Text style={styles.payDuesShortcutText}>
                {downloadingPdf ? t('Generating PDF...') : t('Monthly Statement (PDF)')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {sortedMonthlyChartData.length > 0 ? (
          <View style={styles.chartCard}>
            <View style={styles.chartHeaderRow}>
              <Text style={styles.chartTitle}>{t('Monthly Collections vs Expenses')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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
                {sortedMonthlyChartData.length > 6 ? (
                  <TouchableOpacity
                    style={styles.monthTogglePill}
                    onPress={() => setShowAllMonths((p) => !p)}
                  >
                    <Text style={styles.monthToggleText}>
                      {showAllMonths ? t('Last 6 Months') : t('All 12 Months')}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            <View style={styles.tableWrap}>
              <View style={styles.tableHeaderRow}>
                <Text style={[styles.tableHeadCell, { flex: 1.2 }]}>{t('Month')}</Text>
                <Text style={[styles.tableHeadCell, { flex: 1, textAlign: 'right' }]}>{t('Dues Collected')}</Text>
                <Text style={[styles.tableHeadCell, { flex: 1, textAlign: 'right' }]}>{t('Expenses')}</Text>
                <Text style={[styles.tableHeadCell, { flex: 1.1, textAlign: 'right' }]}>{t('Net')}</Text>
              </View>
              {(() => {
                  const visibleMonths = (showAllMonths
                      ? sortedMonthlyChartData
                      : sortedMonthlyChartData.slice(-6)
                  ).slice().reverse();
                  const totalInc = visibleMonths.reduce((s, x) => s + x.incomeRs, 0);
                  const totalExp = visibleMonths.reduce((s, x) => s + x.expenseRs, 0);
                  const totalNet = totalInc - totalExp;
                  return (
                    <>
                      {visibleMonths.map((m, idx) => {
                          const netRs = m.incomeRs - m.expenseRs;
                          const isSurplus = netRs >= 0;
                          return (
                            <View
                              key={m.month}
                              style={[styles.tableDataRow, idx % 2 === 1 && styles.tableRowAlt]}
                            >
                              <Text style={[styles.tableMonthCell, { flex: 1.2 }]}>
                                {formatMonthLabel(m.month)}
                              </Text>
                              <Text style={[styles.tableNumCell, { flex: 1, color: '#15803D' }]}>
                                +₹{formatLocaleNumber(m.incomeRs)}
                              </Text>
                              <Text style={[styles.tableNumCell, { flex: 1, color: '#DC2626' }]}>
                                -₹{formatLocaleNumber(m.expenseRs)}
                              </Text>
                              <View style={{ flex: 1.1, alignItems: 'flex-end' }}>
                                <View style={[styles.netPill, { backgroundColor: isSurplus ? '#DCFCE7' : '#FEE2E2' }]}>
                                  <Text style={[styles.netPillText, { color: isSurplus ? '#15803D' : '#B91C1C' }]}>
                                    {`${isSurplus ? '+' : '-'}₹${formatLocaleNumber(Math.abs(netRs))}`}
                                  </Text>
                                </View>
                              </View>
                            </View>
                          );
                      })}
                      <View style={styles.tableFooterRow}>
                        <Text style={[styles.tableFooterLabel, { flex: 1.2 }]}>
                          {showAllMonths ? t('12-Month Total') : t('6-Month Total')}
                        </Text>
                        <Text style={[styles.tableFooterNum, { flex: 1, color: '#15803D' }]}>
                          +₹{formatLocaleNumber(totalInc)}
                        </Text>
                        <Text style={[styles.tableFooterNum, { flex: 1, color: '#DC2626' }]}>
                          -₹{formatLocaleNumber(totalExp)}
                        </Text>
                        <Text style={[styles.tableFooterNum, { flex: 1.1, color: totalNet >= 0 ? '#15803D' : '#B91C1C' }]}>
                          {`${totalNet >= 0 ? '+' : '-'}₹${formatLocaleNumber(Math.abs(totalNet))}`}
                        </Text>
                      </View>
                    </>
                  );
              })()}
            </View>
          </View>
        ) : null}

        {loadError ? (
          <View style={styles.anomalyBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={20} color="#B91C1C"/>
            <View style={{ flex: 1 }}>
              <Text style={styles.anomalyBannerTitle}>{t('Could not load data')}</Text>
              <Text style={styles.anomalyBannerSub}>{loadError}</Text>
            </View>
            <TouchableOpacity
              style={{ backgroundColor: '#1E3A8A', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}
              onPress={() => {
                setLoading(true);
                loadData();
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>{t('Retry')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {(data?.anomalyCount || 0) > 0 ? (
          <View style={styles.anomalyBanner}>
            <MaterialCommunityIcons name="alert-decagram" size={20} color="#B91C1C"/>
            <View style={{ flex: 1 }}>
              <Text style={styles.anomalyBannerTitle}>
                {`${data.anomalyCount} ${t('Unusual Expense(s) Flagged (>30% above 6-month average)')}`}
              </Text>
              {data.anomalies?.[0]?.anomalyReason ? (
                <Text style={styles.anomalyBannerSub}>
                  {translateIfKnown(`expenseCategory.${data.anomalies[0].category}`, data.anomalies[0].category)}:{' '}
                  <TranslatedText>{data.anomalies[0].anomalyReason}</TranslatedText>
                </Text>
              ) : (
                <Text style={styles.anomalyBannerSub}>
                  {t('Review highlighted entries below in the transparent ledger.')}
                </Text>
              )}
            </View>
          </View>
        ) : null}

        <View style={styles.ledgerHeader}>
          <Text style={styles.chartTitle}>{t('Transparent Transaction Ledger')}</Text>
          <View style={styles.filterTabs}>
            {['ALL', 'EXPENSE', 'INCOME', 'SALARY'].map((tab) => (
              <TouchableOpacity
                key={tab}
                style={[styles.fTab, filterType === tab && styles.fTabActive]}
                onPress={() => setFilterType(tab)}
              >
                <Text style={[styles.fTabText, filterType === tab && styles.fTabTextActive]}>
                  {tab === 'INCOME' ? t('Dues Collected') : tab === 'SALARY' ? t('Salary') : t(tab)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {availableLedgerMonths.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.monthFilterScroll} contentContainerStyle={styles.monthFilterRow}>
            <TouchableOpacity
              style={[styles.monthFilterChip, selectedLedgerMonth === 'ALL' && styles.monthFilterChipActive]}
              onPress={() => setSelectedLedgerMonth('ALL')}
            >
              <Text style={[styles.monthFilterText, selectedLedgerMonth === 'ALL' && styles.monthFilterTextActive]}>
                {t('All Months')}
              </Text>
            </TouchableOpacity>
            {availableLedgerMonths.map((mk) => (
              <TouchableOpacity
                key={mk}
                style={[styles.monthFilterChip, selectedLedgerMonth === mk && styles.monthFilterChipActive]}
                onPress={() => setSelectedLedgerMonth(mk)}
              >
                <Text style={[styles.monthFilterText, selectedLedgerMonth === mk && styles.monthFilterTextActive]}>
                  {formatMonthLabel(mk)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}

        {loading ? (
          <ActivityIndicator color="#1E3A8A" style={{ marginTop: 20 }}/>
        ) : ledgerDisplayItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <MaterialCommunityIcons name="book-open-outline" size={28} color="#64748B" />
            <Text style={styles.emptyTitle}>{t('No transactions match this filter.')}</Text>
          </View>
        ) : (
          ledgerDisplayItems.map((item) => {
              if (item.kind === 'INCOME_GROUP') {
                  const isExpanded = !!expandedIncomeMonths[item.monthKey];
                  const flatCount = item.entries.length;
                  return (
                    <View key={`inc-${item.monthKey}`} style={[styles.txnCard, styles.incomeGroupCard]}>
                      <TouchableOpacity style={styles.txnHeader} activeOpacity={0.75} onPress={() => toggleIncomeGroup(item.monthKey)}>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={styles.txnCategory}>{t('Maintenance Collections')}</Text>
                            <View style={styles.flatCountPill}>
                              <Text style={styles.flatCountText}>
                                {`${flatCount} ${flatCount === 1 ? t('Flat') : t('Flats')}`}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.txnDesc}>
                            {`${formatMonthLabel(item.monthKey)} • ${t('Tap to view flat-by-flat receipts')}`}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={[styles.txnAmount, { color: '#16A34A' }]}>
                            +₹{formatLocaleNumber(item.totalPaise / 100)}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 4 }}>
                            <Text style={styles.expandLinkText}>
                              {isExpanded ? t('Hide Flats') : t('View Flats')}
                            </Text>
                            <MaterialCommunityIcons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={15} color="#1E3A8A"/>
                          </View>
                        </View>
                      </TouchableOpacity>

                      {isExpanded ? (
                        <View style={styles.flatBreakdownList}>
                          {item.entries.map((sub, idx) => (
                            <View key={sub._id} style={[styles.flatBreakdownRow, idx % 2 === 1 && styles.flatBreakdownAlt]}>
                              <View style={{ flex: 1 }}>
                                <TranslatedText style={styles.flatBreakdownName}>{sub.payeeOrPayer}</TranslatedText>
                                <Text style={styles.flatBreakdownMeta}>
                                  {sub.entryNumber} • {formatLocaleDate(sub.date, { month: 'short', day: 'numeric' })} • {translateIfKnown(`paymentMode.${sub.paymentMode}`, sub.paymentMode)}
                                </Text>
                              </View>
                              <Text style={styles.flatBreakdownAmt}>
                                +₹{formatLocaleNumber(sub.amountPaise / 100)}
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
              }
              const entry = item.entry;
              const isIncome = entry.entryType === 'INCOME';
              return (
                <View key={entry._id} style={[styles.txnCard, entry.isAnomaly && styles.txnCardAnomaly]}>
                  <View style={styles.txnHeader}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={styles.txnCategory}>{translateIfKnown(`expenseCategory.${entry.category}`, entry.category)}</Text>
                        {entry.isAnomaly ? (
                          <View style={styles.anomalyBadge}>
                            <MaterialCommunityIcons name="alert-outline" size={12} color="#B91C1C"/>
                            <Text style={styles.anomalyBadgeText}>
                              {`+${entry.percentAboveAvg}% ${t('vs 6-mo avg')}`}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <TranslatedText style={styles.txnDesc}>{entry.description}</TranslatedText>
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
                    <TranslatedText style={styles.txnPayee}>{entry.payeeOrPayer}</TranslatedText>
                  </View>

                  {entry.linkedComplaintNumber ? (
                    <View style={styles.complaintLinkedBox}>
                      <MaterialCommunityIcons name="link-variant" size={14} color="#1E40AF"/>
                      <Text style={styles.complaintLinkedText}>
                        {t('Linked Issue #{{num}} (Verified fix)', { num: entry.linkedComplaintNumber })}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.txnActionRow}>
                    {!isIncome ? (
                      entry.proofPhotos && entry.proofPhotos.length > 0 ? (
                        <TouchableOpacity style={styles.proofBtn} onPress={() => setProofModalPhoto(entry.proofPhotos[0])}>
                          <MaterialCommunityIcons name="file-check" size={16} color="#16A34A"/>
                          <Text style={styles.proofBtnText}>{t('View Bill / Work Proof')}</Text>
                        </TouchableOpacity>
                      ) : (
                        <Text style={styles.noProofText}>{t('No receipt photo')}</Text>
                      )
                    ) : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <MaterialCommunityIcons name="check-circle-outline" size={15} color="#15803D"/>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#15803D' }}>{t('Maintenance Income')}</Text>
                      </View>
                    )}

                    {!isIncome ? (
                      <TouchableOpacity style={styles.queryBtn} onPress={() => handleOpenQueries(entry)}>
                        <MaterialCommunityIcons name="comment-question-outline" size={16} color="#1E3A8A"/>
                        <Text style={styles.queryBtnText}>{t('Questions')}</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              );
          })
        )}

        <Modal visible={!!proofModalPhoto} transparent animationType="fade">
          <View style={styles.modalBg}>
            <View style={styles.photoModalContent}>
              <View style={styles.photoModalHeader}>
                <Text style={styles.photoModalTitle}>{t('Verified Expense Proof')}</Text>
                <TouchableOpacity onPress={() => setProofModalPhoto(null)}>
                  <MaterialCommunityIcons name="close" size={24} color="#6B7280"/>
                </TouchableOpacity>
              </View>
              {proofModalPhoto ? (
                <Image
                  source={{ uri: proofModalPhoto.startsWith('/') ? `${apiClient.defaults.baseURL}${proofModalPhoto}` : proofModalPhoto }}
                  style={styles.fullProofImg}
                  resizeMode="contain"
                />
              ) : null}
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

              {queryModalEntry ? (
                <ScrollView>
                  <Text style={styles.queryEntryName}>
                    {translateIfKnown(`expenseCategory.${queryModalEntry.category}`, queryModalEntry.category)}: <TranslatedText style={styles.queryEntryName}>{queryModalEntry.description}</TranslatedText> (₹
                    {formatLocaleNumber(queryModalEntry.amountPaise / 100)})
                  </Text>

                  {existingQueries.length === 0 ? (
                    <Text style={styles.pendingAnswer}>{t('No resident questions on this expense yet.')}</Text>
                  ) : null}

                  {existingQueries.map((q) => (
                    <View key={q._id} style={styles.qaCard}>
                      <Text style={styles.qText}>❓ <TranslatedText style={styles.qText}>{q.question}</TranslatedText></Text>
                      {q.answer ? (
                        <View style={styles.answerBox}>
                          <Text style={styles.aText}>{t('🛡️ President Reply:')} <TranslatedText style={styles.aText}>{q.answer}</TranslatedText></Text>
                        </View>
                      ) : isPresident ? (
                        <View style={{ marginTop: 8 }}>
                          <TextInput
                            style={styles.queryInput}
                            placeholder={t('Type official reply to resident...')}
                            value={replyMap[q._id] || ''}
                            onChangeText={(val) => setReplyMap((prev) => ({ ...prev, [q._id]: val }))}
                            multiline
                          />
                          <TouchableOpacity
                            style={styles.sendQueryBtn}
                            onPress={() => handlePresidentReply(q._id)}
                            disabled={replyingId === q._id}
                          >
                            {replyingId === q._id ? (
                              <ActivityIndicator color="#FFFFFF"/>
                            ) : (
                              <Text style={styles.sendQueryBtnText}>{t('Publish Official Reply')}</Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <Text style={styles.pendingAnswer}>{t('Awaiting reply from president...')}</Text>
                      )}
                    </View>
                  ))}

                  {!isPresident ? (
                    <>
                      <Text style={styles.askLabel}>{t('Ask a question about this expense:')}</Text>
                      <TextInput
                        style={styles.queryInput}
                        placeholder={t('e.g. Which vendor did the repairs? Was warranty provided?')}
                        value={questionText}
                        onChangeText={setQuestionText}
                        multiline
                      />

                      <TouchableOpacity style={styles.sendQueryBtn} onPress={handleSendQuery} disabled={submittingQuery}>
                        {submittingQuery ? (
                          <ActivityIndicator color="#FFFFFF"/>
                        ) : (
                          <Text style={styles.sendQueryBtnText}>{t('Post Question to President')}</Text>
                        )}
                      </TouchableOpacity>
                    </>
                  ) : null}
                </ScrollView>
              ) : null}
            </View>
          </View>
        </Modal>
      </View>
    );

    if (embedded) {
        return body;
    }

    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
                setRefreshing(true);
                loadData();
            }}
          />
        }
      >
        {body}
      </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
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
    balanceTopRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    refreshMiniBtn: {
        width: 30,
        height: 30,
        borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    balanceLabel: { fontSize: 12, fontWeight: '700', color: '#93C5FD', letterSpacing: 1 },
    balanceAmount: { fontSize: 36, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
    cashFlowRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
    cashFlowBox: {
        flex: 1,
        minWidth: 130,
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
    chartCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginBottom: 16,
        overflow: 'hidden',
    },
    chartHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    chartTitle: { fontSize: 16, fontWeight: '800', color: '#1E293B' },
    monthTogglePill: {
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    monthToggleText: { fontSize: 11.5, fontWeight: '700', color: '#1E3A8A' },
    tableWrap: {
        marginTop: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        overflow: 'hidden',
    },
    tableHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
    },
    tableHeadCell: { fontSize: 11.5, fontWeight: '800', color: '#475569' },
    tableDataRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    tableRowAlt: { backgroundColor: '#F8FAFC' },
    tableMonthCell: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
    tableNumCell: { fontSize: 13, fontWeight: '700', textAlign: 'right' },
    netPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    netPillText: { fontSize: 11.5, fontWeight: '800' },
    tableFooterRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 12,
        paddingVertical: 11,
    },
    tableFooterLabel: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
    tableFooterNum: { fontSize: 13, fontWeight: '900', textAlign: 'right' },
    chartLegend: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendDot: { width: 10, height: 10, borderRadius: 5 },
    legendText: { fontSize: 12, color: '#475569', fontWeight: '600' },
    ledgerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    filterTabs: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    fTab: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: '#E2E8F0' },
    fTabActive: { backgroundColor: '#1E3A8A' },
    fTabText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    fTabTextActive: { color: '#FFFFFF' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyTitle: { fontSize: 13.5, fontWeight: '700', color: '#475569' },
    txnCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    txnHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
    txnCategory: { fontSize: 15, fontWeight: '800', color: '#1E293B', flexShrink: 1 },
    txnDesc: { fontSize: 12, color: '#64748B', marginTop: 2 },
    txnAmount: { fontSize: 16, fontWeight: '900' },
    txnMetaRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, marginTop: 8 },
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
    txnActionRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 10 },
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
    anomalyBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 12,
        padding: 12,
        marginBottom: 12,
    },
    anomalyBannerTitle: { fontSize: 13, fontWeight: '800', color: '#991B1B' },
    anomalyBannerSub: { fontSize: 11.5, color: '#B91C1C', marginTop: 2 },
    txnCardAnomaly: { borderColor: '#FCA5A5', borderLeftWidth: 4, borderLeftColor: '#DC2626' },
    anomalyBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
    },
    anomalyBadgeText: { fontSize: 10.5, fontWeight: '800', color: '#B91C1C' },
    monthFilterScroll: { marginBottom: 10 },
    monthFilterRow: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
    monthFilterChip: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    monthFilterChipActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    monthFilterText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    monthFilterTextActive: { color: '#FFFFFF' },
    incomeGroupCard: { borderLeftWidth: 4, borderLeftColor: '#16A34A' },
    flatCountPill: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
    },
    flatCountText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
    expandLinkText: { fontSize: 11.5, fontWeight: '700', color: '#1E3A8A' },
    flatBreakdownList: {
        marginTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#E2E8F0',
        paddingTop: 6,
    },
    flatBreakdownRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 7,
        paddingHorizontal: 8,
        borderRadius: 6,
    },
    flatBreakdownAlt: { backgroundColor: '#F8FAFC' },
    flatBreakdownName: { fontSize: 12.5, fontWeight: '700', color: '#1E293B' },
    flatBreakdownMeta: { fontSize: 11, color: '#64748B', marginTop: 1 },
    flatBreakdownAmt: { fontSize: 12.5, fontWeight: '800', color: '#16A34A' },
});
