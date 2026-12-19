import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    StyleSheet,
    ScrollView,
    RefreshControl,
    Alert,
    TouchableOpacity,
} from 'react-native';
import {
    Text,
    Card,
    Button,
    TextInput,
    Chip,
    SegmentedButtons,
    ActivityIndicator,
    Divider,
    Switch,
    Portal,
    Dialog,
} from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuthStore } from '../../../../src/store/auth';
import {
    listCategoryProviders,
    registerCategoryProvider,
    updateCategoryProvider,
    getSlaConfigs,
    updateSlaConfig,
    runSlaCheckNow,
    getSlaEscalations,
    evaluateAiClassifier,
} from '../../../../src/services/complaints';
import {
    USERNAME_REGEX,
    validateTextField,
    validatePhoneField,
    cleanPhone,
    extractApiError,
} from '../../../../src/utils/validation';

const CATEGORIES = [
    { label: 'Plumber', value: 'Plumbing', role: 'plumber', icon: 'pipe-wrench' },
    { label: 'Electrician', value: 'Electrical', role: 'electrician', icon: 'lightning-bolt' },
    { label: 'Security', value: 'Security', role: 'security', icon: 'shield-account' },
    { label: 'Housekeeping', value: 'Housekeeping', role: 'housekeeping', icon: 'broom' },
    { label: 'Other', value: 'Other', role: 'other', icon: 'wrench' },
];

export default function ServiceProvidersAndSlaScreen() {
    const selectedSociety = useAuthStore((s) => s.selectedSociety);
    const [tab, setTab] = useState('providers');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [providers, setProviders] = useState([]);
    const [categoryFilter, setCategoryFilter] = useState('ALL');
    const [slaConfigs, setSlaConfigs] = useState([]);
    const [escalations, setEscalations] = useState([]);
    const [slaEdits, setSlaEdits] = useState({});
    const [aiEval, setAiEval] = useState(null);
    const [evaluating, setEvaluating] = useState(false);
    const [checkingSla, setCheckingSla] = useState(false);

    // Registration Dialog
    const [dialogVisible, setDialogVisible] = useState(false);
    const [fullName, setFullName] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [mobileNumber, setMobileNumber] = useState('');
    const [selectedCat, setSelectedCat] = useState('Plumbing');
    const [accountActive, setAccountActive] = useState(true);
    const [saving, setSaving] = useState(false);

    const loadAll = useCallback(async () => {
        try {
            const [pRes, sRes, eRes] = await Promise.all([
                listCategoryProviders(categoryFilter),
                getSlaConfigs(),
                getSlaEscalations(),
            ]);
            setProviders(pRes.data.providers || []);
            const cfgs = sRes.data.configs || [];
            setSlaConfigs(cfgs);
            const edits = {};
            cfgs.forEach((c) => {
                edits[c.category] = String(c.slaHours);
            });
            setSlaEdits(edits);
            setEscalations(eRes.data.escalations || []);
        } catch (err) {
            Alert.alert('Error', err.response?.data?.error || 'Failed to load data.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [categoryFilter]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const handleRegister = async () => {
        const nameErr = validateTextField(fullName, { required: true, label: 'Full name', min: 2, max: 120 });
        if (nameErr) {
            Alert.alert('Validation Error', nameErr);
            return;
        }
        const cleanUser = username.trim().toLowerCase();
        if (!cleanUser || !USERNAME_REGEX.test(cleanUser)) {
            Alert.alert('Validation Error', 'Username must be 3–50 characters (letters, numbers, ., _, -).');
            return;
        }
        if (password.trim().length < 6) {
            Alert.alert('Validation Error', 'Password must be at least 6 characters.');
            return;
        }
        const phoneErr = validatePhoneField(mobileNumber, { required: true, label: 'Mobile number' });
        if (phoneErr) {
            Alert.alert('Validation Error', phoneErr);
            return;
        }
        setSaving(true);
        try {
            const res = await registerCategoryProvider({
                fullName: fullName.trim(),
                username: cleanUser,
                password: password.trim(),
                mobileNumber: cleanPhone(mobileNumber),
                category: selectedCat,
                status: accountActive ? 'ACTIVE' : 'INACTIVE',
            });
            Alert.alert(
                'Service Provider Created',
                `Account "${res.data.user.username}" created with role "${res.data.role}". They can now log in to their dedicated ${selectedCat} dashboard.`
            );
            setDialogVisible(false);
            setFullName('');
            setUsername('');
            setPassword('');
            setMobileNumber('');
            setSelectedCat('Plumbing');
            setAccountActive(true);
            loadAll();
        } catch (err) {
            const { message } = extractApiError(err, 'Failed to create provider account.');
            Alert.alert('Registration Error', message);
        } finally {
            setSaving(false);
        }
    };

    const handleToggleStatus = async (p) => {
        try {
            await updateCategoryProvider(p.userId, { isActive: !p.isActive });
            loadAll();
        } catch (err) {
            Alert.alert('Error', err.response?.data?.error || 'Failed to update status.');
        }
    };

    const handleSaveSla = async (category) => {
        const hrs = parseFloat(slaEdits[category]);
        if (isNaN(hrs) || hrs <= 0) {
            Alert.alert('Invalid SLA', 'Enter a positive number of hours (e.g. 24, or 0.01 for quick testing).');
            return;
        }
        try {
            await updateSlaConfig(category, { slaHours: hrs });
            Alert.alert('SLA Updated', `${category} SLA set to ${hrs} hour(s) (${Math.round(hrs * 60 * 10) / 10} min).`);
            loadAll();
        } catch (err) {
            Alert.alert('Error', err.response?.data?.error || 'Failed to update SLA.');
        }
    };

    const handleCheckSlaNow = async () => {
        setCheckingSla(true);
        try {
            const res = await runSlaCheckNow();
            Alert.alert(
                'SLA Check Complete',
                `Escalated: ${res.data.escalated}\nApproaching warnings: ${res.data.approachingNotified}\nSkipped (deduplicated/assigned): ${res.data.skipped}`
            );
            loadAll();
        } catch (err) {
            Alert.alert('Error', err.response?.data?.error || 'SLA check failed.');
        } finally {
            setCheckingSla(false);
        }
    };

    const handleRunAiEval = async () => {
        setEvaluating(true);
        try {
            const res = await evaluateAiClassifier();
            setAiEval(res.data);
        } catch (err) {
            Alert.alert('Error', err.response?.data?.error || 'AI evaluation failed.');
        } finally {
            setEvaluating(false);
        }
    };

    const selectedRoleObj = CATEGORIES.find((c) => c.value === selectedCat);

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" />
            </View>
        );
    }

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadAll(); }} />}
        >
            <SegmentedButtons
                value={tab}
                onValueChange={setTab}
                buttons={[
                    { value: 'providers', label: `Workers (${providers.length})` },
                    { value: 'sla', label: 'SLA Config' },
                    { value: 'ai', label: 'AI Test (60)' },
                ]}
                style={{ marginBottom: 12 }}
            />

            {tab === 'providers' && (
                <View style={{ gap: 10 }}>
                    <Button mode="contained" icon="account-plus" onPress={() => setDialogVisible(true)}>
                        Register Service Provider
                    </Button>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                        <Chip selected={categoryFilter === 'ALL'} onPress={() => setCategoryFilter('ALL')}>All</Chip>
                        {CATEGORIES.map((c) => (
                            <Chip key={c.value} selected={categoryFilter === c.value} onPress={() => setCategoryFilter(c.value)}>
                                {c.label}
                            </Chip>
                        ))}
                    </ScrollView>

                    {providers.length === 0 ? (
                        <Card style={styles.card} mode="contained">
                            <Card.Content style={{ alignItems: 'center', paddingVertical: 24 }}>
                                <Text style={{ color: '#64748B' }}>No category-based service providers registered yet.</Text>
                            </Card.Content>
                        </Card>
                    ) : (
                        providers.map((p) => (
                            <Card key={p.userId} style={styles.card} mode="elevated">
                                <Card.Content style={{ gap: 6 }}>
                                    <View style={styles.rowBetween}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.pName}>{p.fullName}</Text>
                                            <Text style={styles.pSub}>@{p.username} • Role: {p.role}</Text>
                                        </View>
                                        <Chip compact style={{ backgroundColor: p.isActive ? '#DCFCE7' : '#FEE2E2' }}>
                                            {p.isActive ? 'ACTIVE' : 'INACTIVE'}
                                        </Chip>
                                    </View>
                                    <Text style={styles.pMeta}>📞 {p.phone} • Category: {p.category}</Text>
                                    <Text style={styles.pMeta}>
                                        Jobs: {p.jobsCompleted} done / {p.activeJobs} active
                                        {p.avgRating !== null ? ` • ★ ${p.avgRating} (${p.ratingCount})` : ''}
                                        {p.avgResolutionHours !== null ? ` • Avg: ${p.avgResolutionHours}h` : ''}
                                    </Text>
                                    <Divider style={{ marginVertical: 4 }} />
                                    <View style={styles.rowBetween}>
                                        <Text style={{ fontSize: 12, color: '#475569' }}>Account Status</Text>
                                        <Switch value={p.isActive} onValueChange={() => handleToggleStatus(p)} />
                                    </View>
                                </Card.Content>
                            </Card>
                        ))
                    )}
                </View>
            )}

            {tab === 'sla' && (
                <View style={{ gap: 12 }}>
                    <Card style={styles.card} mode="elevated">
                        <Card.Content style={{ gap: 10 }}>
                            <Text style={styles.sectionTitle}>Category-Based SLA (Hours)</Text>
                            <Text style={styles.sectionSub}>
                                Default is 24 hours. Use a smaller decimal (e.g. 0.01 hours ≈ 36 sec) for SLA escalation testing.
                            </Text>
                            {slaConfigs.map((cfg) => (
                                <View key={cfg.category} style={styles.slaRow}>
                                    <Text style={styles.slaCat}>{cfg.category}</Text>
                                    <TextInput
                                        value={slaEdits[cfg.category] ?? String(cfg.slaHours)}
                                        onChangeText={(val) => setSlaEdits((prev) => ({ ...prev, [cfg.category]: val }))}
                                        keyboardType="numeric"
                                        mode="outlined"
                                        dense
                                        style={styles.slaInput}
                                    />
                                    <Button mode="contained-tonal" compact onPress={() => handleSaveSla(cfg.category)}>
                                        Save
                                    </Button>
                                </View>
                            ))}
                            <Button mode="contained" buttonColor="#D97706" loading={checkingSla} onPress={handleCheckSlaNow}>
                                Run SLA Escalation Check Now
                            </Button>
                        </Card.Content>
                    </Card>

                    <Card style={styles.card} mode="elevated">
                        <Card.Content style={{ gap: 8 }}>
                            <Text style={styles.sectionTitle}>Escalation History ({escalations.length})</Text>
                            {escalations.length === 0 ? (
                                <Text style={styles.sectionSub}>No SLA escalations triggered yet.</Text>
                            ) : (
                                escalations.map((e) => (
                                    <View key={e.id} style={styles.escItem}>
                                        <Text style={{ fontWeight: '700', color: '#991B1B', fontSize: 13 }}>
                                            {e.event_type} • {e.category}
                                        </Text>
                                        <Text style={{ fontSize: 12, color: '#334155' }}>{e.title}</Text>
                                        <Text style={{ fontSize: 11, color: '#64748B' }}>
                                            {new Date(e.triggered_at).toLocaleString('en-IN')}
                                        </Text>
                                    </View>
                                ))
                            )}
                        </Card.Content>
                    </Card>
                </View>
            )}

            {tab === 'ai' && (
                <Card style={styles.card} mode="elevated">
                    <Card.Content style={{ gap: 12 }}>
                        <Text style={styles.sectionTitle}>AI Classification Benchmark (60 Samples)</Text>
                        <Text style={styles.sectionSub}>
                            Runs the live AI classifier against the 60 manually labelled complaints across Plumbing, Electrical, Security, Housekeeping, and Other. Target: ≥ 85%.
                        </Text>
                        <Button mode="contained" icon="robot-outline" loading={evaluating} onPress={handleRunAiEval}>
                            Run 60-Sample Evaluation
                        </Button>

                        {aiEval && (
                            <View style={{ gap: 10, marginTop: 6 }}>
                                <View style={[styles.evalBanner, { backgroundColor: aiEval.meetsR3Target ? '#DCFCE7' : '#FEE2E2' }]}>
                                    <Text style={{ fontSize: 22, fontWeight: '900', color: aiEval.meetsR3Target ? '#15803D' : '#B91C1C' }}>
                                        {aiEval.accuracyPercent}% Accuracy ({aiEval.correctPredictions}/{aiEval.totalSamples})
                                    </Text>
                                    <Text style={{ fontSize: 12, fontWeight: '700', color: aiEval.meetsR3Target ? '#166534' : '#991B1B' }}>
                                        {aiEval.meetsR3Target ? 'PASSES R3 Target (≥ 85%)' : 'BELOW R3 Target (85%)'}
                                    </Text>
                                </View>

                                {Object.entries(aiEval.perCategory || {}).map(([cat, stats]) => (
                                    <View key={cat} style={styles.evalCatRow}>
                                        <Text style={{ fontWeight: '700', color: '#0F172A', flex: 1 }}>{cat}</Text>
                                        <Text style={{ fontSize: 12, color: '#334155' }}>
                                            {stats.correct}/{stats.total} • P:{stats.precision}% R:{stats.recall}% F1:{stats.f1}%
                                        </Text>
                                    </View>
                                ))}

                                {aiEval.confusionMatrix && (
                                    <View style={styles.matrixBox}>
                                        <Text style={styles.matrixTitle}>Confusion Matrix (Actual → Predicted)</Text>
                                        <ScrollView horizontal showsHorizontalScrollIndicator>
                                            <View>
                                                <View style={styles.matrixRow}>
                                                    <Text style={[styles.matrixCell, styles.matrixHeader, { width: 92 }]}>Actual \ Pred</Text>
                                                    {CATEGORIES.map((c) => (
                                                        <Text key={c.value} style={[styles.matrixCell, styles.matrixHeader]}>
                                                            {c.value.slice(0, 5)}
                                                        </Text>
                                                    ))}
                                                </View>
                                                {CATEGORIES.map((actual) => (
                                                    <View key={actual.value} style={styles.matrixRow}>
                                                        <Text style={[styles.matrixCell, styles.matrixRowLabel, { width: 92 }]}>
                                                            {actual.value}
                                                        </Text>
                                                        {CATEGORIES.map((pred) => {
                                                            const count = aiEval.confusionMatrix?.[actual.value]?.[pred.value] ?? 0;
                                                            const isDiag = actual.value === pred.value;
                                                            return (
                                                                <Text
                                                                    key={pred.value}
                                                                    style={[
                                                                        styles.matrixCell,
                                                                        isDiag && count > 0 && styles.matrixDiag,
                                                                        !isDiag && count > 0 && styles.matrixOffDiag,
                                                                    ]}
                                                                >
                                                                    {count}
                                                                </Text>
                                                            );
                                                        })}
                                                    </View>
                                                ))}
                                            </View>
                                        </ScrollView>
                                    </View>
                                )}

                                {Array.isArray(aiEval.misclassified) && aiEval.misclassified.length > 0 && (
                                    <View style={{ gap: 6 }}>
                                        <Text style={styles.matrixTitle}>Misclassified Samples ({aiEval.misclassified.length})</Text>
                                        {aiEval.misclassified.map((m, idx) => (
                                            <View key={idx} style={styles.escItem}>
                                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#991B1B' }}>
                                                    Expected: {m.expected} → Predicted: {m.predicted} ({Math.round((m.confidence || 0) * 100)}%)
                                                </Text>
                                                <Text style={{ fontSize: 11, color: '#334155' }}>{m.title || m.description}</Text>
                                            </View>
                                        ))}
                                    </View>
                                )}
                            </View>
                        )}
                    </Card.Content>
                </Card>
            )}

            <Portal>
                <Dialog visible={dialogVisible} onDismiss={() => setDialogVisible(false)}>
                    <Dialog.Title>Register Service Provider</Dialog.Title>
                    <Dialog.Content style={{ gap: 8 }}>
                        <TextInput label="Full Name *" placeholder="e.g. Raju Kumar" value={fullName} onChangeText={setFullName} autoComplete="off" mode="outlined" dense />
                        <TextInput label="Username *" placeholder="e.g. raju_plumber" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="none" mode="outlined" dense />
                        <TextInput label="Password *" placeholder="e.g. Worker@123" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" mode="outlined" dense />
                        <TextInput label="Mobile Number *" placeholder="e.g. 9876543210" value={mobileNumber} onChangeText={setMobileNumber} keyboardType="phone-pad" inputMode="tel" autoComplete="tel" textContentType="telephoneNumber" mode="outlined" dense />
                        <Text style={styles.societyNote}>
                            Assigned Society: <Text style={{ fontWeight: '800', color: '#0F172A' }}>{selectedSociety?.name || 'Current Society'}</Text>
                        </Text>

                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 4 }}>
                            Service Provider Category (sets role: {selectedRoleObj?.role})
                        </Text>
                        <View style={styles.catGrid}>
                            {CATEGORIES.map((c) => {
                                const active = selectedCat === c.value;
                                return (
                                    <TouchableOpacity
                                        key={c.value}
                                        style={[styles.catOption, active && styles.catOptionActive]}
                                        onPress={() => setSelectedCat(c.value)}
                                    >
                                        <MaterialCommunityIcons name={c.icon} size={15} color={active ? '#FFFFFF' : '#334155'} />
                                        <Text style={[styles.catOptionText, active && { color: '#FFFFFF' }]}>{c.label}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={[styles.rowBetween, { marginTop: 4 }]}>
                            <Text style={{ fontSize: 13 }}>Account Active</Text>
                            <Switch value={accountActive} onValueChange={setAccountActive} />
                        </View>
                    </Dialog.Content>
                    <Dialog.Actions>
                        <Button onPress={() => setDialogVisible(false)}>Cancel</Button>
                        <Button mode="contained" loading={saving} disabled={saving} onPress={handleRegister}>
                            Create Account
                        </Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    content: { padding: 14, paddingBottom: 48 },
    card: { backgroundColor: '#FFFFFF', borderRadius: 12 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    pName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    pSub: { fontSize: 12, color: '#64748B' },
    pMeta: { fontSize: 12, color: '#334155' },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    sectionSub: { fontSize: 12, color: '#64748B' },
    slaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    slaCat: { flex: 1, fontSize: 13, fontWeight: '700', color: '#1E293B' },
    slaInput: { width: 90, backgroundColor: '#FFFFFF' },
    escItem: { backgroundColor: '#FEF2F2', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: '#FECACA' },
    evalBanner: { padding: 14, borderRadius: 12, alignItems: 'center' },
    evalCatRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    societyNote: { fontSize: 12, color: '#475569', backgroundColor: '#F1F5F9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
    matrixBox: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#E2E8F0', gap: 6 },
    matrixTitle: { fontSize: 12, fontWeight: '800', color: '#1E293B' },
    matrixRow: { flexDirection: 'row' },
    matrixCell: { width: 54, paddingVertical: 5, paddingHorizontal: 4, textAlign: 'center', fontSize: 11, color: '#334155', borderWidth: 0.5, borderColor: '#E2E8F0' },
    matrixHeader: { fontWeight: '800', backgroundColor: '#E2E8F0', color: '#0F172A' },
    matrixRowLabel: { fontWeight: '700', textAlign: 'left', backgroundColor: '#F1F5F9', color: '#0F172A' },
    matrixDiag: { backgroundColor: '#DCFCE7', color: '#166534', fontWeight: '800' },
    matrixOffDiag: { backgroundColor: '#FEE2E2', color: '#991B1B', fontWeight: '800' },
    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    catOption: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        backgroundColor: '#F8FAFC',
    },
    catOptionActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    catOptionText: { fontSize: 12, fontWeight: '700', color: '#334155' },
});
