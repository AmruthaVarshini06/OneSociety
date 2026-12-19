import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { recordExpense } from '../../../../src/services/society-help';
import { getSocietyGuards, recordWatchmanSalary } from '../../../../src/services/salary';
import TransparentLedgerView from '../../../../src/components/TransparentLedgerView';
import { useTranslation } from 'react-i18next';
import {
    MONTH_YYYY_MM_REGEX,
    validatePositiveNumberField,
    validateTextField,
    extractApiError,
} from '../../../../src/utils/validation';

const TABS = [
    { key: 'EXPENSE', label: 'Society Expense', icon: 'receipt-text-outline' },
    { key: 'SALARY', label: 'Watchman Salary', icon: 'shield-account-outline' },
    { key: 'LEDGER', label: 'Ledger History', icon: 'book-open-variant-outline' },
];

const EXPENSE_CATEGORIES = [
    { key: 'Electricity for common areas', icon: 'flash-outline' },
    { key: 'Water', icon: 'water-outline' },
    { key: 'Lift maintenance contract', icon: 'elevator-passenger-outline' },
    { key: 'Security staff salary', icon: 'shield-account-outline' },
    { key: 'Cleaning staff', icon: 'broom' },
    { key: 'Garden and landscaping', icon: 'flower-outline' },
    { key: 'Repairs and emergency work', icon: 'wrench-outline' },
];

export default function MaintenanceControlScreen() {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState('EXPENSE');
    const [feedback, setFeedback] = useState({ type: '', text: '' });
    const [ledgerRefreshKey, setLedgerRefreshKey] = useState(0);

    const [expenseCategory, setExpenseCategory] = useState('Electricity for common areas');
    const [expenseAmount, setExpenseAmount] = useState('8500');
    const [expensePayee, setExpensePayee] = useState('TSSPDCL Electricity Board');
    const [expenseDesc, setExpenseDesc] = useState('Common area street lights & corridor meter bill');
    const [expenseProof, setExpenseProof] = useState('https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400');
    const [savingExpense, setSavingExpense] = useState(false);

    const [salaryMonth, setSalaryMonth] = useState('2026-11');
    const [salaryAmount, setSalaryAmount] = useState('26000');
    const [guards, setGuards] = useState([]);
    const [loadingGuards, setLoadingGuards] = useState(true);
    const [guardUserId, setGuardUserId] = useState('');
    const [payingSalary, setPayingSalary] = useState(false);

    useEffect(() => {
        let active = true;
        getSocietyGuards()
            .then((res) => {
                if (!active) return;
                const list = Array.isArray(res.data) ? res.data : [];
                setGuards(list);
                if (list.length > 0) {
                    setGuardUserId(list[0].id);
                }
            })
            .catch(() => {
            })
            .finally(() => {
                if (active) setLoadingGuards(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const [complaintClusterId, setComplaintClusterId] = useState('');
    const [linkingComplaint, setLinkingComplaint] = useState(false);

    const handleRecordExpense = async () => {
        if (!expenseCategory) {
            const msg = t('Please select an expense category.');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Required'), msg);
            return;
        }
        const amtErr = validatePositiveNumberField(expenseAmount, { required: true, label: 'Expense amount', min: 1, max: 10000000 });
        if (amtErr) {
            const msg = t(amtErr);
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Invalid Amount'), msg);
            return;
        }
        const payeeErr = validateTextField(expensePayee, { required: true, label: 'Payee', min: 2, max: 150 });
        if (payeeErr) {
            const msg = t(payeeErr);
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Invalid Payee'), msg);
            return;
        }
        if (!expenseProof.trim()) {
            const msg = t('An expense cannot be recorded without a photo of the bill or work done.');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Mandatory Proof Required'), msg);
            return;
        }
        try {
            setSavingExpense(true);
            setFeedback({ type: '', text: '' });
            await recordExpense({
                category: expenseCategory,
                amountPaise: Math.round(Number(expenseAmount) * 100),
                payee: expensePayee.trim(),
                description: expenseDesc.trim(),
                proofPhotos: [expenseProof.trim()],
            });
            const msg = `₹${Number(expenseAmount).toLocaleString('en-IN')} ${t('recorded under')} ${t(expenseCategory)} ${t('with verified proof.')}`;
            setFeedback({ type: 'success', text: msg });
            setLedgerRefreshKey((k) => k + 1);
            Alert.alert(t('Expense Recorded'), msg);
            setExpenseAmount('');
            setExpensePayee('');
        } catch (err) {
            const { message: msg } = extractApiError(err, t('Failed to record expense.'));
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        } finally {
            setSavingExpense(false);
        }
    };

    const handleDisburseSalary = async () => {
        if (!guardUserId) {
            const msg = t('Please select a security guard.');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Required'), msg);
            return;
        }
        if (!MONTH_YYYY_MM_REGEX.test(salaryMonth.trim())) {
            const msg = t('Salary month must be in YYYY-MM format (e.g. 2026-12).');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Invalid Month'), msg);
            return;
        }
        const amtErr = validatePositiveNumberField(salaryAmount, { required: true, label: 'Salary amount', min: 1, max: 10000000 });
        if (amtErr) {
            const msg = t(amtErr);
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Invalid Amount'), msg);
            return;
        }
        if (!expenseProof.trim()) {
            const msg = t('A payment receipt or proof photo URL is required.');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Proof Required'), msg);
            return;
        }
        try {
            setPayingSalary(true);
            setFeedback({ type: '', text: '' });
            await recordWatchmanSalary({
                guardUserId,
                month: salaryMonth.trim(),
                amountPaise: Math.round(Number(salaryAmount) * 100),
                reference: '',
                proofPhoto: expenseProof.trim(),
            });
            const selectedGuard = guards.find((g) => g.id === guardUserId);
            const guardLabel = selectedGuard ? (selectedGuard.fullName || selectedGuard.username) : t('Security Officer');
            const msg = `₹${Number(salaryAmount).toLocaleString('en-IN')} ${t('salary recorded for')} ${guardLabel} (${salaryMonth}).`;
            setFeedback({ type: 'success', text: msg });
            setLedgerRefreshKey((k) => k + 1);
            Alert.alert(t('Salary Disbursed'), msg);
        } catch (err) {
            const { message: msg } = extractApiError(err, t('Failed to record salary.'));
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        } finally {
            setPayingSalary(false);
        }
    };

    const formattedSalary = salaryAmount ? Number(salaryAmount).toLocaleString('en-IN') : '0';

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.scroll}>
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <Text style={styles.heroEyebrow}>{t('FINANCIAL LEDGER • PRESIDENT CONTROL')}</Text>
                    <Text style={styles.heroTitle}>{t('President Financial Management')}</Text>
                    <Text style={styles.heroSub}>
                        {t('Every transaction must be accounted for with mandatory proof photos.')}
                    </Text>

                    <View style={styles.tabRow}>
                        {TABS.map((tab) => {
                            const active = activeTab === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                                    activeOpacity={0.85}
                                    onPress={() => {
                                        setActiveTab(tab.key);
                                        setFeedback({ type: '', text: '' });
                                    }}
                                >
                                    <MaterialCommunityIcons
                                        name={tab.icon}
                                        size={17}
                                        color={active ? '#1E3A8A' : '#E2E8F0'}
                                    />
                                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                                        {t(tab.label)}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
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

                {activeTab === 'EXPENSE' ? (
                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <View style={[styles.iconCircle, { backgroundColor: '#EFF6FF' }]}>
                                <MaterialCommunityIcons name="receipt-text-outline" size={22} color="#1E3A8A" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.cardTitle}>{t('Record Society Expense')}</Text>
                                <Text style={styles.cardSub}>
                                    {t('Log utility bills, maintenance contracts, and vendor payments.')}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.ruleNoticeBox}>
                            <MaterialCommunityIcons name="alert-outline" size={18} color="#92400E" />
                            <Text style={styles.ruleNoticeText}>
                                {t('Mandatory Rule: At least one photo of the bill or work is required! Expenses cannot be deleted.')}
                            </Text>
                        </View>

                        <Text style={styles.label}>{t('Expense Category *')}</Text>
                        <View style={styles.chipRow}>
                            {EXPENSE_CATEGORIES.map((cat) => {
                                const active = expenseCategory === cat.key;
                                return (
                                    <TouchableOpacity
                                        key={cat.key}
                                        style={[styles.chip, active && styles.chipActive]}
                                        activeOpacity={0.85}
                                        onPress={() => setExpenseCategory(cat.key)}
                                    >
                                        <MaterialCommunityIcons
                                            name={cat.icon}
                                            size={14}
                                            color={active ? '#1E40AF' : '#64748B'}
                                        />
                                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                            {t(cat.key)}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={styles.twoColRow}>
                            <View style={styles.colField}>
                                <Text style={styles.label}>{t('Amount in Rupees (₹) *')}</Text>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="number-pad"
                                    value={expenseAmount}
                                    onChangeText={setExpenseAmount}
                                    placeholder={t('e.g. 5000')}
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.colField}>
                                <Text style={styles.label}>{t('Paid To (Vendor / Staff / Utility) *')}</Text>
                                <TextInput
                                    style={styles.input}
                                    value={expensePayee}
                                    onChangeText={setExpensePayee}
                                    placeholder={t('e.g. Otis Lift AMC / Ramu Electrician')}
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                        </View>

                        <Text style={styles.label}>{t('Description of Work')}</Text>
                        <TextInput
                            style={styles.input}
                            value={expenseDesc}
                            onChangeText={setExpenseDesc}
                            placeholder={t('e.g. Motor capacitor replacement')}
                            placeholderTextColor="#94A3B8"
                        />

                        <Text style={styles.label}>{t('Bill Photo / Receipt URL (Mandatory) *')}</Text>
                        <TextInput
                            style={styles.input}
                            value={expenseProof}
                            onChangeText={setExpenseProof}
                            placeholder={t('https://... photo url')}
                            placeholderTextColor="#94A3B8"
                        />

                        <TouchableOpacity
                            style={[styles.actionBtn, savingExpense && { opacity: 0.7 }]}
                            activeOpacity={0.85}
                            onPress={handleRecordExpense}
                            disabled={savingExpense}
                        >
                            {savingExpense ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <>
                                    <MaterialCommunityIcons name="check-decagram-outline" size={18} color="#FFFFFF" />
                                    <Text style={styles.actionBtnText}>{t('Save Expense to Ledger')}</Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </View>
                ) : null}

                {activeTab === 'SALARY' ? (
                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <View style={[styles.iconCircle, { backgroundColor: '#DCFCE7' }]}>
                                <MaterialCommunityIcons name="shield-account-outline" size={22} color="#15803D" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.cardTitle}>{t('Disburse Security Guard Salary')}</Text>
                                <Text style={styles.cardSub}>
                                    {t('Record monthly watchman payroll directly into the transparent ledger.')}
                                </Text>
                            </View>
                        </View>

                        <View style={[styles.ruleNoticeBox, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                            <MaterialCommunityIcons name="information-outline" size={18} color="#15803D" />
                            <Text style={[styles.ruleNoticeText, { color: '#166534' }]}>
                                {t("Disbursed from society maintenance funds under 'Security staff salary'. Visible directly to the guard.")}
                            </Text>
                        </View>

                        <Text style={styles.label}>{t('Select Security Officer *')}</Text>
                        {loadingGuards ? (
                            <View style={styles.guardLoadingBox}>
                                <ActivityIndicator size="small" color="#15803D" />
                                <Text style={styles.guardLoadingText}>{t('Loading society security officers...')}</Text>
                            </View>
                        ) : guards.length === 0 ? (
                            <View style={styles.guardLoadingBox}>
                                <MaterialCommunityIcons name="shield-alert-outline" size={18} color="#B45309" />
                                <Text style={styles.guardLoadingText}>{t('No security officers found in this society.')}</Text>
                            </View>
                        ) : (
                            <View style={styles.guardList}>
                                {guards.map((g) => {
                                    const selected = guardUserId === g.id;
                                    return (
                                        <TouchableOpacity
                                            key={g.id}
                                            style={[styles.guardCard, selected && styles.guardCardSelected]}
                                            activeOpacity={0.85}
                                            onPress={() => setGuardUserId(g.id)}
                                        >
                                            <View style={[styles.guardAvatar, selected && styles.guardAvatarSelected]}>
                                                <MaterialCommunityIcons
                                                    name="shield-account"
                                                    size={20}
                                                    color={selected ? '#FFFFFF' : '#15803D'}
                                                />
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={[styles.guardName, selected && styles.guardNameSelected]}>
                                                    {g.fullName || g.username}
                                                </Text>
                                                <Text style={styles.guardMeta}>
                                                    @{g.username}{g.phone ? ` • ${g.phone}` : ''}
                                                </Text>
                                            </View>
                                            <MaterialCommunityIcons
                                                name={selected ? 'check-circle' : 'circle-outline'}
                                                size={20}
                                                color={selected ? '#15803D' : '#CBD5E1'}
                                            />
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}

                        <View style={styles.twoColRow}>
                            <View style={styles.colField}>
                                <Text style={styles.label}>{t('Month (YYYY-MM)')}</Text>
                                <TextInput
                                    style={styles.input}
                                    value={salaryMonth}
                                    onChangeText={setSalaryMonth}
                                    placeholder="2026-11"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.colField}>
                                <Text style={styles.label}>{t('Salary Amount (₹)')}</Text>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="number-pad"
                                    value={salaryAmount}
                                    onChangeText={setSalaryAmount}
                                    placeholder="26000"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                        </View>

                        <TouchableOpacity
                            style={[styles.actionBtn, { backgroundColor: '#15803D' }, payingSalary && { opacity: 0.7 }]}
                            activeOpacity={0.85}
                            onPress={handleDisburseSalary}
                            disabled={payingSalary}
                        >
                            {payingSalary ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <>
                                    <MaterialCommunityIcons name="cash-check" size={18} color="#FFFFFF" />
                                    <Text style={styles.actionBtnText}>
                                        {`${t('Disburse Salary')} (₹${formattedSalary})`}
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </View>
                ) : null}
                {activeTab === 'LEDGER' ? (
                    <TransparentLedgerView embedded isPresident refreshTrigger={ledgerRefreshKey} />
                ) : null}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 6,
    },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.1,
        color: '#BFDBFE',
    },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DBEAFE', lineHeight: 19, marginBottom: 10 },
    tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tabBtn: {
        flex: 1,
        minWidth: 140,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 11,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.14)',
    },
    tabBtnActive: { backgroundColor: '#FFFFFF' },
    tabText: { fontSize: 13, fontWeight: '700', color: '#E2E8F0' },
    tabTextActive: { color: '#1E3A8A', fontWeight: '800' },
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
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 20,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 4,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
    iconCircle: {
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    cardSub: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
    ruleNoticeBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#FDE68A',
        padding: 12,
        borderRadius: 12,
        marginBottom: 10,
    },
    ruleNoticeText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: '#92400E', lineHeight: 18 },
    label: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginTop: 10, marginBottom: 6 },
    twoColRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    colField: { flex: 1, minWidth: 240 },
    input: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 11,
        fontSize: 14,
        color: '#0F172A',
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 4 },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    chipActive: { backgroundColor: '#EFF6FF', borderColor: '#3B82F6' },
    chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    chipTextActive: { color: '#1E40AF', fontWeight: '700' },
    actionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 14,
        marginTop: 18,
    },
    actionBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14.5 },
    guardLoadingBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
        marginBottom: 6,
    },
    guardLoadingText: { fontSize: 13, color: '#475569', fontWeight: '600' },
    guardList: { gap: 8, marginBottom: 6 },
    guardCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1.5,
        borderColor: '#E2E8F0',
        borderRadius: 14,
        padding: 12,
    },
    guardCardSelected: {
        backgroundColor: '#F0FDF4',
        borderColor: '#16A34A',
    },
    guardAvatar: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: '#DCFCE7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    guardAvatarSelected: { backgroundColor: '#15803D' },
    guardName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    guardNameSelected: { color: '#14532D' },
    guardMeta: { fontSize: 12, color: '#64748B', marginTop: 1 },
});
