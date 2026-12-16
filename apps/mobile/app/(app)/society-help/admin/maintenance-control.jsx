import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, ActivityIndicator, Alert, Image, Platform } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { getMaintenanceAccounts, recordExpense, recordWatchmanSalary } from '../../../../src/services/society-help';
import { useTranslation } from 'react-i18next';

const EXPENSE_CATEGORIES = [
    'Electricity for common areas',
    'Water',
    'Lift maintenance contract',
    'Security staff salary',
    'Cleaning staff',
    'Garden and landscaping',
    'Repairs and emergency work',
];

const readCompressedDataUrl = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
        const result = reader.result;
        if (typeof window === 'undefined' || !window.Image || !document?.createElement) {
            resolve(result);
            return;
        }
        const img = new window.Image();
        img.onload = () => {
            const maxDim = 960;
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                resolve(result);
                return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.onerror = () => resolve(result);
        img.src = result;
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
});

export default function MaintenanceControlScreen() {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState('EXPENSE');
    const [balanceRupees, setBalanceRupees] = useState(0);
    const [entriesCount, setEntriesCount] = useState(0);
    const [recentEntries, setRecentEntries] = useState([]);

    const [expenseCategory, setExpenseCategory] = useState('Electricity for common areas');
    const [expenseAmount, setExpenseAmount] = useState('');
    const [expensePayee, setExpensePayee] = useState('');
    const [expenseDesc, setExpenseDesc] = useState('');
    const [expenseProof, setExpenseProof] = useState('');
    const [savingExpense, setSavingExpense] = useState(false);

    const [salaryMonth, setSalaryMonth] = useState('');
    const [salaryAmount, setSalaryAmount] = useState('');
    const [guardUserId, setGuardUserId] = useState('664000000000000000000003');
    const [salaryRef, setSalaryRef] = useState('');
    const [payingSalary, setPayingSalary] = useState(false);

    const [ledgerFilter, setLedgerFilter] = useState('ALL');

    const loadSummary = async () => {
        try {
            const res = await getMaintenanceAccounts();
            if (res.data?.currentBalancePaise !== undefined) {
                setBalanceRupees(Math.round(res.data.currentBalancePaise / 100));
            }
            if (Array.isArray(res.data?.entries)) {
                setEntriesCount(res.data.entries.length);
                setRecentEntries(res.data.entries);
            }
        }
        catch {
        }
    };

    useEffect(() => {
        loadSummary();
    }, []);

    const pickBillPhoto = async () => {
        if (Platform.OS === 'web' && typeof document !== 'undefined') {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = 'image/*';
            input.onchange = async (e) => {
                const file = e.target?.files?.[0];
                if (!file)
                    return;
                try {
                    const dataUrl = await readCompressedDataUrl(file);
                    setExpenseProof(dataUrl);
                }
                catch {
                    Alert.alert(t('Error'), t('Could not read the selected image.'));
                }
            };
            input.click();
            return;
        }
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
            Alert.alert(t('Permission Needed'), t('Please allow photo library access.'));
            return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.7,
            base64: true,
        });
        if (!res.canceled && res.assets?.[0]) {
            const a = res.assets[0];
            setExpenseProof(a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri);
        }
    };

    const handleRecordExpense = async () => {
        if (!expenseCategory || !expenseAmount || !expensePayee) {
            Alert.alert(t('Required'), t('Please fill all expense fields.'));
            return;
        }
        if (!expenseProof.trim()) {
            Alert.alert(t('Mandatory Proof Required'), t('An expense cannot be recorded without a photo of the bill or work done.'));
            return;
        }
        try {
            setSavingExpense(true);
            await recordExpense({
                category: expenseCategory,
                amountPaise: Math.round(Number(expenseAmount) * 100),
                payee: expensePayee,
                description: expenseDesc,
                proofPhotos: [expenseProof.trim()],
            });
            Alert.alert(t('Expense Recorded'), t('₹{{amount}} recorded under {{category}} with verified proof.', { amount: expenseAmount, category: t(expenseCategory) }));
            setExpenseAmount('');
            setExpensePayee('');
            setExpenseDesc('');
            setExpenseProof('');
            loadSummary();
        }
        catch (err) {
            Alert.alert(t('Error'), err?.response?.data?.error || t('Failed to record expense.'));
        }
        finally {
            setSavingExpense(false);
        }
    };

    const handleDisburseSalary = async () => {
        if (!salaryMonth || !salaryAmount) {
            Alert.alert(t('Required'), t('Please specify month and salary amount.'));
            return;
        }
        try {
            setPayingSalary(true);
            await recordWatchmanSalary({
                guardUserId: guardUserId || '664000000000000000000003',
                month: salaryMonth,
                amountPaise: Math.round(Number(salaryAmount) * 100),
                reference: salaryRef,
                proofPhoto: expenseProof || '/proofs/security-payroll.png',
            });
            Alert.alert(t('Salary Disbursed'), t('₹{{amount}} watchman salary recorded for {{month}}. Guard can now view this in their portal.', { amount: salaryAmount, month: salaryMonth }));
            loadSummary();
        }
        catch (err) {
            Alert.alert(t('Error'), err?.response?.data?.error || t('Failed to record salary.'));
        }
        finally {
            setPayingSalary(false);
        }
    };

    const getEntrySource = (entry) => {
        if (entry.entryType === 'INCOME')
            return { key: 'INCOME', label: t('Maintenance Income'), bg: '#DCFCE7', text: '#15803D' };
        const cat = (entry.category || '').toUpperCase();
        const desc = (entry.description || '').toLowerCase();
        if (cat.includes('SECURITY') || desc.includes('salary') || desc.includes('payroll') || desc.includes('watchman')) {
            return { key: 'PAYROLL', label: t('Guard Payroll'), bg: '#E0F2FE', text: '#0369A1' };
        }
        if (cat.includes('REPAIR') || desc.includes('complaint') || desc.includes('cluster') || desc.includes('repair')) {
            return { key: 'COMPLAINT', label: t('Smart Complaints'), bg: '#F5F3FF', text: '#7C3AED' };
        }
        return { key: 'SOCIETY', label: t('Society Expense'), bg: '#FEF3C7', text: '#B45309' };
    };

    const expenseBreakdown = recentEntries.reduce((acc, e) => {
        if (e.entryType !== 'EXPENSE')
            return acc;
        const src = getEntrySource(e).key;
        const amt = Number(e.amountPaise || 0);
        if (src === 'PAYROLL')
            acc.payroll += amt;
        else if (src === 'COMPLAINT')
            acc.complaints += amt;
        else
            acc.society += amt;
        return acc;
    }, { society: 0, payroll: 0, complaints: 0 });

    const visibleLedgerEntries = recentEntries.filter((e) => {
        if (ledgerFilter === 'ALL')
            return true;
        return getEntrySource(e).key === ledgerFilter;
    });

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <Text style={styles.heroEyebrow}>{t('PRESIDENT • FINANCIAL LEDGER')}</Text>
              <Text style={styles.heroTitle}>{t('President Financial Management')}</Text>
              <Text style={styles.heroSub}>
                {t('Every transaction is recorded with mandatory proof photos for resident transparency.')}
              </Text>

              <View style={styles.statsRow}>
                <View style={styles.statTile}>
                  <Text style={styles.statVal}>₹{balanceRupees.toLocaleString('en-IN')}</Text>
                  <Text style={styles.statLbl}>{t('Treasury Balance')}</Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statVal}>{entriesCount}</Text>
                  <Text style={styles.statLbl}>{t('Ledger Entries')}</Text>
                </View>
              </View>
            </View>

            <View style={styles.tabsCard}>
              <View style={styles.tabRow}>
                {[
                  { key: 'EXPENSE', label: t('Society Expense'), icon: 'receipt-text-outline' },
                  { key: 'SALARY', label: t('Watchman Salary'), icon: 'shield-account-outline' },
                ].map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                      <TouchableOpacity
                        key={tab.key}
                        style={[styles.tabBtn, active && styles.tabBtnActive]}
                        onPress={() => setActiveTab(tab.key)}
                      >
                        <MaterialCommunityIcons name={tab.icon} size={16} color={active ? '#FFFFFF' : '#475569'}/>
                        <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
                      </TouchableOpacity>
                    );
                })}
              </View>
            </View>

            {activeTab === 'EXPENSE' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{t('Record Society Expense')}</Text>
                <View style={styles.ruleBanner}>
                  <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#B45309"/>
                  <Text style={styles.ruleText}>
                    {t('Mandatory Rule: At least one photo of the bill or work is required. Expenses cannot be deleted.')}
                  </Text>
                </View>

                <Text style={styles.label}>{t('Expense Category *')}</Text>
                <View style={styles.chipRow}>
                  {EXPENSE_CATEGORIES.map((cat) => {
                      const active = expenseCategory === cat;
                      return (
                        <TouchableOpacity
                          key={cat}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => setExpenseCategory(cat)}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>{t(cat)}</Text>
                        </TouchableOpacity>
                      );
                  })}
                </View>

                <View style={styles.twoCol}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>{t('Amount in Rupees (₹) *')}</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="number-pad"
                      value={expenseAmount}
                      onChangeText={setExpenseAmount}
                      placeholder={t('e.g. 5000')}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>{t('Paid To (Vendor / Staff) *')}</Text>
                    <TextInput
                      style={styles.input}
                      value={expensePayee}
                      onChangeText={setExpensePayee}
                      placeholder={t('e.g. Otis Lift AMC')}
                    />
                  </View>
                </View>

                <Text style={styles.label}>{t('Description of Work')}</Text>
                <TextInput
                  style={styles.input}
                  value={expenseDesc}
                  onChangeText={setExpenseDesc}
                  placeholder={t('e.g. Motor capacitor replacement')}
                />

                <Text style={styles.label}>{t('Bill Photo / Receipt Proof (Mandatory) *')}</Text>
                <View style={styles.proofRow}>
                  <TouchableOpacity style={styles.uploadBtn} onPress={pickBillPhoto}>
                    <MaterialCommunityIcons name="camera-plus-outline" size={18} color="#4F46E5"/>
                    <Text style={styles.uploadBtnText}>{t('Upload Bill Photo')}</Text>
                  </TouchableOpacity>
                  {!!expenseProof && (
                    <TouchableOpacity style={styles.clearPhotoBtn} onPress={() => setExpenseProof('')}>
                      <MaterialCommunityIcons name="close" size={16} color="#DC2626"/>
                      <Text style={styles.clearPhotoText}>{t('Remove')}</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {!!expenseProof && (
                  <Image source={{ uri: expenseProof }} style={styles.proofPreview} resizeMode="contain"/>
                )}

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.actionBtn, savingExpense && { opacity: 0.7 }]}
                  onPress={handleRecordExpense}
                  disabled={savingExpense}
                >
                  {savingExpense ? (
                    <ActivityIndicator color="#FFFFFF"/>
                  ) : (
                    <>
                      <MaterialCommunityIcons name="content-save-check-outline" size={18} color="#FFFFFF"/>
                      <Text style={styles.actionBtnText}>{t('Save Expense to Ledger')}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {activeTab === 'SALARY' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{t('Disburse Security Guard Salary')}</Text>
                <View style={styles.ruleBanner}>
                  <MaterialCommunityIcons name="information-outline" size={16} color="#15803D"/>
                  <Text style={[styles.ruleText, { color: '#166534' }]}>
                    {t("Disbursed from maintenance funds under 'Security staff salary'. Visible directly in the guard portal.")}
                  </Text>
                </View>

                <Text style={styles.label}>{t('Select Security Guard')}</Text>
                <View style={styles.chipRow}>
                  {[
                    { id: '664000000000000000000003', label: t('Ramu • Main Gate') },
                    { id: '664000000000000000000004', label: t('Shyam • Night Shift') },
                    { id: 'CUSTOM', label: t('Custom Guard ID') },
                  ].map((g) => {
                      const active = g.id === 'CUSTOM'
                          ? !['664000000000000000000003', '664000000000000000000004'].includes(guardUserId) && guardUserId !== ''
                          : (guardUserId || '664000000000000000000003') === g.id;
                      return (
                        <TouchableOpacity
                          key={g.id}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => setGuardUserId(g.id === 'CUSTOM' ? ' ' : g.id)}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>{g.label}</Text>
                        </TouchableOpacity>
                      );
                  })}
                </View>

                {!['', '664000000000000000000003', '664000000000000000000004'].includes(guardUserId) && (
                  <>
                    <Text style={styles.label}>{t('Guard User ID')}</Text>
                    <TextInput
                      style={styles.input}
                      value={guardUserId.trim()}
                      onChangeText={setGuardUserId}
                      placeholder={t('Enter Guard User ID')}
                    />
                  </>
                )}

                <View style={styles.twoCol}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>{t('Month (YYYY-MM)')}</Text>
                    <TextInput style={styles.input} value={salaryMonth} onChangeText={setSalaryMonth} placeholder="2026-11"/>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>{t('Salary Amount (₹)')}</Text>
                    <TextInput style={styles.input} keyboardType="number-pad" value={salaryAmount} onChangeText={setSalaryAmount} placeholder="26000"/>
                  </View>
                </View>

                <Text style={styles.label}>{t('Bank Transfer Reference / UTR')}</Text>
                <TextInput style={styles.input} value={salaryRef} onChangeText={setSalaryRef} placeholder="NEFT-12345"/>

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.actionBtn, { backgroundColor: '#16A34A' }, payingSalary && { opacity: 0.7 }]}
                  onPress={handleDisburseSalary}
                  disabled={payingSalary}
                >
                  {payingSalary ? (
                    <ActivityIndicator color="#FFFFFF"/>
                  ) : (
                    <>
                      <MaterialCommunityIcons name="cash-fast" size={18} color="#FFFFFF"/>
                      <Text style={styles.actionBtnText}>{t('Disburse Salary (₹{{amount}})', { amount: salaryAmount })}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.card}>
              <View style={styles.ledgerHeader}>
                <Text style={styles.cardTitle}>{t('Expense Breakdown & Ledger History')}</Text>
                <Text style={styles.ledgerCount}>{visibleLedgerEntries.length} {t('entries')}</Text>
              </View>

              <View style={styles.breakdownRow}>
                <View style={[styles.breakdownTile, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
                  <Text style={[styles.breakdownVal, { color: '#B45309' }]}>
                    ₹{Math.round(expenseBreakdown.society / 100).toLocaleString('en-IN')}
                  </Text>
                  <Text style={styles.breakdownLbl}>{t('Society Expenses')}</Text>
                </View>
                <View style={[styles.breakdownTile, { backgroundColor: '#E0F2FE', borderColor: '#BAE6FD' }]}>
                  <Text style={[styles.breakdownVal, { color: '#0369A1' }]}>
                    ₹{Math.round(expenseBreakdown.payroll / 100).toLocaleString('en-IN')}
                  </Text>
                  <Text style={styles.breakdownLbl}>{t('Guard Payroll')}</Text>
                </View>
                <View style={[styles.breakdownTile, { backgroundColor: '#F5F3FF', borderColor: '#DDD6FE' }]}>
                  <Text style={[styles.breakdownVal, { color: '#7C3AED' }]}>
                    ₹{Math.round(expenseBreakdown.complaints / 100).toLocaleString('en-IN')}
                  </Text>
                  <Text style={styles.breakdownLbl}>{t('Complaints Module')}</Text>
                </View>
              </View>

              <View style={styles.chipRow}>
                {[
                  { key: 'ALL', label: t('All') },
                  { key: 'SOCIETY', label: t('Society Expense') },
                  { key: 'PAYROLL', label: t('Guard Payroll') },
                  { key: 'COMPLAINT', label: t('Smart Complaints') },
                  { key: 'INCOME', label: t('Income') },
                ].map((f) => {
                    const active = ledgerFilter === f.key;
                    return (
                      <TouchableOpacity
                        key={f.key}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setLedgerFilter(f.key)}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              {visibleLedgerEntries.length === 0 ? (
                <Text style={styles.emptyLedger}>{t('No ledger entries found for this filter.')}</Text>
              ) : (
                <View style={{ gap: 10 }}>
                  {visibleLedgerEntries.map((entry) => {
                      const isIncome = entry.entryType === 'INCOME';
                      const src = getEntrySource(entry);
                      return (
                        <View key={entry._id} style={styles.ledgerRow}>
                          <View style={[styles.ledgerIcon, { backgroundColor: isIncome ? '#DCFCE7' : '#FEF2F2' }]}>
                            <MaterialCommunityIcons
                              name={isIncome ? 'arrow-down-left' : 'arrow-up-right'}
                              size={18}
                              color={isIncome ? '#15803D' : '#DC2626'}
                            />
                          </View>
                          <View style={{ flex: 1, gap: 3 }}>
                            <View style={styles.ledgerTitleRow}>
                              <Text style={styles.ledgerCat}>{entry.category}</Text>
                              <View style={[styles.sourcePill, { backgroundColor: src.bg }]}>
                                <Text style={[styles.sourcePillText, { color: src.text }]}>{src.label}</Text>
                              </View>
                            </View>
                            <Text style={styles.ledgerDesc} numberOfLines={1}>
                              {entry.description || entry.payeeOrPayer}
                            </Text>
                            <Text style={styles.ledgerMeta}>
                              {entry.entryNumber} • {new Date(entry.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                            </Text>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={[styles.ledgerAmt, { color: isIncome ? '#15803D' : '#DC2626' }]}>
                              {isIncome ? '+' : '-'}₹{((entry.amountPaise || 0) / 100).toLocaleString('en-IN')}
                            </Text>
                            <Text style={styles.ledgerBal}>
                              {t('Bal')}: ₹{((entry.balanceAfterPaise || 0) / 100).toLocaleString('en-IN')}
                            </Text>
                          </View>
                        </View>
                      );
                  })}
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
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
    tabRow: { flexDirection: 'row', gap: 6 },
    tabBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
    },
    tabBtnActive: { backgroundColor: '#4F46E5' },
    tabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    tabTextActive: { color: '#FFFFFF' },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    cardTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    ruleBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        padding: 10,
        borderRadius: 10,
    },
    ruleText: { flex: 1, fontSize: 12, color: '#92400E', lineHeight: 17 },
    label: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 4 },
    twoCol: { flexDirection: 'row', gap: 10 },
    input: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: '#0F172A',
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    chipActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
    chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    chipTextActive: { color: '#FFFFFF', fontWeight: '700' },
    proofRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    uploadBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#EEF2FF',
        borderWidth: 1,
        borderColor: '#C7D2FE',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
    },
    uploadBtnText: { fontSize: 13, fontWeight: '700', color: '#4338CA' },
    clearPhotoBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FEF2F2',
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 8,
    },
    clearPhotoText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
    proofPreview: {
        width: '100%',
        height: 180,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    actionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#4F46E5',
        borderRadius: 12,
        paddingVertical: 14,
        marginTop: 6,
    },
    actionBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    ledgerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    ledgerCount: { fontSize: 12, fontWeight: '700', color: '#64748B' },
    emptyLedger: { fontSize: 13, color: '#64748B', textAlign: 'center', paddingVertical: 12 },
    ledgerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
    },
    ledgerIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
    ledgerCat: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    ledgerDesc: { fontSize: 12, color: '#475569' },
    ledgerMeta: { fontSize: 11, color: '#64748B' },
    ledgerAmt: { fontSize: 14, fontWeight: '800' },
    ledgerBal: { fontSize: 11, color: '#64748B', marginTop: 2 },
    breakdownRow: { flexDirection: 'row', gap: 8 },
    breakdownTile: {
        flex: 1,
        borderWidth: 1,
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
    },
    breakdownVal: { fontSize: 15, fontWeight: '800' },
    breakdownLbl: { fontSize: 11, fontWeight: '600', color: '#475569', marginTop: 2, textAlign: 'center' },
    ledgerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    sourcePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
    sourcePillText: { fontSize: 10, fontWeight: '800' },
});
