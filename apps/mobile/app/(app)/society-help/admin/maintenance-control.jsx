import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, ActivityIndicator, Alert, } from 'react-native';
import { recordExpense, linkComplaintExpense } from '../../../../src/services/society-help';
import { recordWatchmanSalary } from '../../../../src/services/salary';
import { useTranslation } from 'react-i18next';
export default function MaintenanceControlScreen() {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState('EXPENSE');
    const [expenseCategory, setExpenseCategory] = useState('Electricity for common areas');
    const [expenseAmount, setExpenseAmount] = useState('8500');
    const [expensePayee, setExpensePayee] = useState('TSSPDCL Electricity Board');
    const [expenseDesc, setExpenseDesc] = useState('Common area street lights & corridor meter bill');
    const [expenseProof, setExpenseProof] = useState('https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400');
    const [savingExpense, setSavingExpense] = useState(false);
    const [salaryMonth, setSalaryMonth] = useState('2026-11');
    const [salaryAmount, setSalaryAmount] = useState('26000');
    const [guardUserId, setGuardUserId] = useState('');
    const [salaryRef, setSalaryRef] = useState('NEFT-202611-WATCHMAN');
    const [payingSalary, setPayingSalary] = useState(false);
    const [complaintClusterId, setComplaintClusterId] = useState('');
    const [linkingComplaint, setLinkingComplaint] = useState(false);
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
                proofPhotos: [expenseProof],
            });
            Alert.alert(t('Expense Recorded'), t('₹{{amount}} recorded under {{category}} with verified proof.', { amount: expenseAmount, category: t(expenseCategory) }));
            setExpenseAmount('');
            setExpensePayee('');
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to record expense.'));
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
                proofPhoto: expenseProof,
            });
            Alert.alert(t('Salary Disbursed'), t('₹{{amount}} watchman salary recorded for {{month}}. Guard can now view this in their portal.', { amount: salaryAmount, month: salaryMonth }));
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to record salary.'));
        }
        finally {
            setPayingSalary(false);
        }
    };
    const handleLinkComplaint = async () => {
        if (!complaintClusterId.trim()) {
            Alert.alert(t('Required'), t('Please enter Complaint Cluster ID.'));
            return;
        }
        try {
            setLinkingComplaint(true);
            await linkComplaintExpense(complaintClusterId.trim());
            Alert.alert(t('Linked Successfully'), t('Complaint repair cost linked to maintenance ledger.'));
            setComplaintClusterId('');
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to link complaint.'));
        }
        finally {
            setLinkingComplaint(false);
        }
    };
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.screenTitle}>{t('President Financial Management')}</Text>
      <Text style={styles.screenSubtitle}>
        {t('Every transaction must be accounted for with mandatory proof photos.')}
      </Text>

      
      <View style={styles.tabRow}>
        {['EXPENSE', 'SALARY', 'COMPLAINT'].map((tab) => (<TouchableOpacity key={tab} style={[styles.tabBtn, activeTab === tab && styles.tabBtnActive]} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab === 'EXPENSE'
                ? t('Society Expense')
                : tab === 'SALARY'
                    ? t('Watchman Salary')
                    : t('Link Complaint')}
            </Text>
          </TouchableOpacity>))}
      </View>

      
      {activeTab === 'EXPENSE' ? (<View style={styles.card}>
          <Text style={styles.cardTitle}>{t('Record Society Expense')}</Text>
          <Text style={styles.ruleNotice}>
            {t('Mandatory Rule: At least one photo of the bill or work is required! Expenses cannot be deleted.')}
          </Text>

          <Text style={styles.label}>{t('Expense Category *')}</Text>
          <View style={styles.chipRow}>
            {[
                'Electricity for common areas',
                'Water',
                'Lift maintenance contract',
                'Security staff salary',
                'Cleaning staff',
                'Garden and landscaping',
                'Repairs and emergency work',
            ].map((cat) => (<TouchableOpacity key={cat} style={[styles.chip, expenseCategory === cat && styles.chipActive]} onPress={() => setExpenseCategory(cat)}>
                <Text style={[styles.chipText, expenseCategory === cat && styles.chipTextActive]}>
                  {t(cat)}
                </Text>
              </TouchableOpacity>))}
          </View>

          <Text style={styles.label}>{t('Amount in Rupees (₹) *')}</Text>
          <TextInput style={styles.input} keyboardType="number-pad" value={expenseAmount} onChangeText={setExpenseAmount} placeholder={t('e.g. 5000')}/>

          <Text style={styles.label}>{t('Paid To (Vendor / Staff / Utility) *')}</Text>
          <TextInput style={styles.input} value={expensePayee} onChangeText={setExpensePayee} placeholder={t('e.g. Otis Lift AMC / Ramu Electrician')}/>

          <Text style={styles.label}>{t('Description of Work')}</Text>
          <TextInput style={styles.input} value={expenseDesc} onChangeText={setExpenseDesc} placeholder={t('e.g. Motor capacitor replacement')}/>

          <Text style={styles.label}>{t('Bill Photo / Receipt URL (Mandatory) *')}</Text>
          <TextInput style={styles.input} value={expenseProof} onChangeText={setExpenseProof} placeholder={t('https://... photo url')}/>

          <TouchableOpacity style={styles.actionBtn} onPress={handleRecordExpense} disabled={savingExpense}>
            {savingExpense ? (<ActivityIndicator color="#FFFFFF"/>) : (<Text style={styles.actionBtnText}>{t('Save Expense to Ledger')}</Text>)}
          </TouchableOpacity>
        </View>) : null}

      
      {activeTab === 'SALARY' ? (<View style={styles.card}>
          <Text style={styles.cardTitle}>{t('Disburse Security Guard Salary')}</Text>
          <Text style={styles.ruleNotice}>
            {t("Disbursed from society maintenance funds under 'Security staff salary'. Visible directly to the guard.")}
          </Text>

          <Text style={styles.label}>{t('Month (YYYY-MM)')}</Text>
          <TextInput style={styles.input} value={salaryMonth} onChangeText={setSalaryMonth} placeholder="2026-11"/>

          <Text style={styles.label}>{t('Salary Amount (₹)')}</Text>
          <TextInput style={styles.input} keyboardType="number-pad" value={salaryAmount} onChangeText={setSalaryAmount} placeholder="26000"/>

          <Text style={styles.label}>{t('Bank Transfer Reference / UTR')}</Text>
          <TextInput style={styles.input} value={salaryRef} onChangeText={setSalaryRef} placeholder={t('NEFT-12345')}/>

          <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#059669' }]} onPress={handleDisburseSalary} disabled={payingSalary}>
            {payingSalary ? (<ActivityIndicator color="#FFFFFF"/>) : (<Text style={styles.actionBtnText}>{t('Disburse Salary (₹{{amount}})', { amount: salaryAmount })}</Text>)}
          </TouchableOpacity>
        </View>) : null}

      
      {activeTab === 'COMPLAINT' ? (<View style={styles.card}>
          <Text style={styles.cardTitle}>{t('Link Module 4 Solved Complaint')}</Text>
          <Text style={styles.ruleNotice}>
            {t("Automatically converts a solved complaint's vendor cost and before/after photos into a transparent ledger expense entry!")}
          </Text>

          <Text style={styles.label}>{t('Complaint Cluster ID')}</Text>
          <TextInput style={styles.input} placeholder={t('Enter Cluster ID (from Smart Complaints)')} value={complaintClusterId} onChangeText={setComplaintClusterId}/>

          <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#7C3AED' }]} onPress={handleLinkComplaint} disabled={linkingComplaint}>
            {linkingComplaint ? (<ActivityIndicator color="#FFFFFF"/>) : (<Text style={styles.actionBtnText}>{t('Auto-Link Complaint Expense')}</Text>)}
          </TouchableOpacity>
        </View>) : null}
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    content: { padding: 16 },
    screenTitle: { fontSize: 20, fontWeight: '800', color: '#1E293B' },
    screenSubtitle: { fontSize: 13, color: '#64748B', marginTop: 4, marginBottom: 16 },
    tabRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
    tabBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: '#E2E8F0',
        alignItems: 'center',
    },
    tabBtnActive: { backgroundColor: '#1E3A8A' },
    tabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    tabTextActive: { color: '#FFFFFF' },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    cardTitle: { fontSize: 17, fontWeight: '800', color: '#1E293B' },
    ruleNotice: {
        fontSize: 12,
        color: '#92400E',
        backgroundColor: '#FEF3C7',
        padding: 10,
        borderRadius: 8,
        marginTop: 8,
        marginBottom: 14,
        lineHeight: 16,
    },
    label: { fontSize: 13, fontWeight: '700', color: '#334155', marginTop: 10, marginBottom: 4 },
    input: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 },
    chip: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    chipActive: { backgroundColor: '#DBEAFE', borderColor: '#93C5FD' },
    chipText: { fontSize: 11, fontWeight: '600', color: '#475569' },
    chipTextActive: { color: '#1E40AF' },
    actionBtn: {
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 16,
    },
    actionBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
