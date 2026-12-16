import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert, TouchableOpacity, TextInput, Modal, Platform } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createExternalAccount } from '../../../../src/services/service-hub-admin';
import { useTranslation } from 'react-i18next';

const CATEGORY_PRESETS = [
    { slug: 'domestic-help', label: 'Domestic Help', options: 'Cleaning + Washing Utensils, Cooking' },
    { slug: 'home-repair', label: 'Home Repair', options: 'Plumbing, Electrical, Carpentry' },
    { slug: 'electrician-&-appliance-repair', label: 'Electrician', options: 'Wiring, Fan & AC Repair' },
    { slug: 'plumber-&-drain-cleaning', label: 'Plumber', options: 'Tap Repair, Pipe Leak, Drain Cleaning' },
    { slug: 'cleaning-&-housekeeping', label: 'Cleaning', options: 'Deep Cleaning, Bathroom Sanitization' },
];

const generateOneTimePass = () => 'OnePass#' + Math.floor(1000 + Math.random() * 9000);

export default function CreateExternalProviderScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [name, setName] = useState('');
    const [username, setUsername] = useState('');
    const [phone, setPhone] = useState('');
    const [categorySlug, setCategorySlug] = useState('domestic-help');
    const [optionsStr, setOptionsStr] = useState('');
    const [accountType, setAccountType] = useState('TEMPORARY');
    const [expiryDays, setExpiryDays] = useState('');
    const [oneTimePass, setOneTimePass] = useState('');
    const [credentialsDialog, setCredentialsDialog] = useState(false);
    const [issuedCreds, setIssuedCreds] = useState(null);
    const [copiedCreds, setCopiedCreds] = useState(false);

    const createMutation = useMutation({
        mutationFn: async () => {
            const accessExpiresAt =
                accountType === 'TEMPORARY'
                    ? new Date(Date.now() + (parseInt(expiryDays, 10) || 30) * 86400000)
                    : undefined;
            const optionsOffered = optionsStr
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
            const res = await createExternalAccount({
                name: name.trim(),
                username: username.toLowerCase().trim(),
                oneTimePassword: oneTimePass,
                phone: phone.trim(),
                categorySlug: categorySlug.trim(),
                optionsOffered,
                accountType,
                accessExpiresAt,
            });
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            setIssuedCreds({
                name: name.trim(),
                username: username.toLowerCase().trim(),
                oneTimePass,
            });
            setCopiedCreds(false);
            setCredentialsDialog(true);
        },
        onError: (err) => {
            Alert.alert(t('Account Creation Failed'), err.response?.data?.message || err.message);
        },
    });

    const canSubmit = Boolean(name.trim() && username.trim() && phone.trim() && oneTimePass.trim());

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroTextCol}>
                            <Text style={styles.heroEyebrow}>{t('SKILLS MARKETPLACE • ONBOARDING')}</Text>
                            <Text style={styles.heroTitle}>{t('Create External Provider Account')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Issue temporary or permanent portal credentials for external helpers and technicians.')}
                            </Text>
                        </View>
                        <View style={styles.heroIconWrap}>
                            <MaterialCommunityIcons name="account-plus-outline" size={26} color="#E0F2FE" />
                        </View>
                    </View>
                </View>

                <View style={styles.formCard}>
                    <View style={styles.sectionHeader}>
                        <View style={[styles.sectionIcon, { backgroundColor: '#E0F2FE' }]}>
                            <MaterialCommunityIcons name="card-account-details-outline" size={18} color="#0369A1" />
                        </View>
                        <View style={styles.sectionTextCol}>
                            <Text style={styles.sectionTitle}>{t('Provider Identity & Login Credentials')}</Text>
                            <Text style={styles.sectionSub}>{t('Required details to generate portal access')}</Text>
                        </View>
                    </View>

                    <View style={styles.formGrid}>
                        <View style={styles.inputHalf}>
                            <Text style={styles.inputLabel}>{t('Full Name *')}</Text>
                            <TextInput
                                style={styles.textInput}
                                value={name}
                                onChangeText={setName}
                                placeholder={t('e.g. Lakshmi Devi')}
                                placeholderTextColor="#94A3B8"
                            />
                        </View>
                        <View style={styles.inputHalf}>
                            <Text style={styles.inputLabel}>{t('Phone Number *')}</Text>
                            <TextInput
                                style={styles.textInput}
                                value={phone}
                                onChangeText={setPhone}
                                keyboardType="phone-pad"
                                placeholder={t('10-digit mobile number')}
                                placeholderTextColor="#94A3B8"
                            />
                        </View>
                    </View>

                    <View style={styles.formGrid}>
                        <View style={styles.inputHalf}>
                            <Text style={styles.inputLabel}>{t('Initial Username *')}</Text>
                            <TextInput
                                style={styles.textInput}
                                value={username}
                                onChangeText={setUsername}
                                autoCapitalize="none"
                                placeholder={t('e.g. lakshmi_maid')}
                                placeholderTextColor="#94A3B8"
                            />
                        </View>
                        <View style={styles.inputHalf}>
                            <View style={styles.labelActionRow}>
                                <Text style={styles.inputLabel}>{t('Initial One-Time Password *')}</Text>
                                <TouchableOpacity onPress={() => setOneTimePass(generateOneTimePass())}>
                                    <Text style={styles.regenText}>{t('Generate')}</Text>
                                </TouchableOpacity>
                            </View>
                            <TextInput
                                style={styles.textInput}
                                value={oneTimePass}
                                onChangeText={setOneTimePass}
                                placeholder={t('Enter or generate password')}
                                placeholderTextColor="#94A3B8"
                            />
                        </View>
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.sectionHeader}>
                        <View style={[styles.sectionIcon, { backgroundColor: '#DCFCE7' }]}>
                            <MaterialCommunityIcons name="briefcase-outline" size={18} color="#15803D" />
                        </View>
                        <View style={styles.sectionTextCol}>
                            <Text style={styles.sectionTitle}>{t('Service Category & Services Offered')}</Text>
                            <Text style={styles.sectionSub}>{t('Select a service category and list offered tasks')}</Text>
                        </View>
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetsRow}>
                        {CATEGORY_PRESETS.map((preset) => {
                            const active = categorySlug === preset.slug;
                            return (
                                <TouchableOpacity
                                    key={preset.slug}
                                    style={[styles.presetPill, active && styles.presetPillActive]}
                                    onPress={() => {
                                        setCategorySlug(preset.slug);
                                    }}
                                >
                                    <Text style={[styles.presetText, active && styles.presetTextActive]}>
                                        {t(preset.label)}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>{t('Services Offered (comma separated)')}</Text>
                        <TextInput
                            style={styles.textInput}
                            value={optionsStr}
                            onChangeText={setOptionsStr}
                            placeholder={t('e.g. Cleaning, Washing Utensils, Cooking')}
                            placeholderTextColor="#94A3B8"
                        />
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.sectionHeader}>
                        <View style={[styles.sectionIcon, { backgroundColor: '#FEF3C7' }]}>
                            <MaterialCommunityIcons name="shield-key-outline" size={18} color="#B45309" />
                        </View>
                        <View style={styles.sectionTextCol}>
                            <Text style={styles.sectionTitle}>{t('Account Type & Access Duration')}</Text>
                            <Text style={styles.sectionSub}>{t('Choose temporary pass validity or permanent status')}</Text>
                        </View>
                    </View>

                    <View style={styles.typeGrid}>
                        <TouchableOpacity
                            style={[styles.typeCard, accountType === 'TEMPORARY' && styles.typeCardActive]}
                            activeOpacity={0.85}
                            onPress={() => setAccountType('TEMPORARY')}
                        >
                            <View style={styles.typeTopRow}>
                                <MaterialCommunityIcons
                                    name="clock-outline"
                                    size={18}
                                    color={accountType === 'TEMPORARY' ? '#0369A1' : '#64748B'}
                                />
                                <Text style={[styles.typeTitle, accountType === 'TEMPORARY' && styles.typeTitleActive]}>
                                    {t('Temporary (Expiring)')}
                                </Text>
                            </View>
                            <Text style={styles.typeSub}>
                                {t('Auto-expires after selected days; can be converted to permanent later.')}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.typeCard, accountType === 'PERMANENT' && styles.typeCardActive]}
                            activeOpacity={0.85}
                            onPress={() => setAccountType('PERMANENT')}
                        >
                            <View style={styles.typeTopRow}>
                                <MaterialCommunityIcons
                                    name="infinity"
                                    size={18}
                                    color={accountType === 'PERMANENT' ? '#0369A1' : '#64748B'}
                                />
                                <Text style={[styles.typeTitle, accountType === 'PERMANENT' && styles.typeTitleActive]}>
                                    {t('Permanent')}
                                </Text>
                            </View>
                            <Text style={styles.typeSub}>
                                {t('Long-term society access. One-way setting (cannot revert to temporary).')}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {accountType === 'TEMPORARY' ? (
                        <View style={styles.validityBox}>
                            <View style={styles.labelActionRow}>
                                <Text style={styles.inputLabel}>{t('Access Validity (Days from today)')}</Text>
                                <View style={styles.daysPillsRow}>
                                    {['7', '30', '90', '180'].map((d) => (
                                        <TouchableOpacity
                                            key={d}
                                            style={[styles.dayPill, expiryDays === d && styles.dayPillActive]}
                                            onPress={() => setExpiryDays(d)}
                                        >
                                            <Text style={[styles.dayPillText, expiryDays === d && styles.dayPillTextActive]}>
                                                {d}d
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>
                            <TextInput
                                style={styles.textInput}
                                value={expiryDays}
                                onChangeText={setExpiryDays}
                                keyboardType="numeric"
                                placeholder={t('e.g. 30')}
                                placeholderTextColor="#94A3B8"
                            />
                        </View>
                    ) : null}

                    <TouchableOpacity
                        style={[styles.submitBtn, (!canSubmit || createMutation.isPending) && styles.submitBtnDisabled]}
                        activeOpacity={0.85}
                        disabled={!canSubmit || createMutation.isPending}
                        onPress={() => createMutation.mutate()}
                    >
                        {createMutation.isPending ? (
                            <ActivityIndicator size={18} color="#FFFFFF" />
                        ) : (
                            <MaterialCommunityIcons name="account-check-outline" size={18} color="#FFFFFF" />
                        )}
                        <Text style={styles.submitBtnText}>{t('Create External Account')}</Text>
                    </TouchableOpacity>
                </View>

                <Modal
                    visible={credentialsDialog}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setCredentialsDialog(false)}
                >
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalCard}>
                            <View style={styles.modalIconWrap}>
                                <MaterialCommunityIcons name="check-decagram" size={34} color="#15803D" />
                            </View>
                            <Text style={styles.modalTitle}>{t('Credentials Issued!')}</Text>
                            <Text style={styles.modalSub}>
                                {t('Share these initial login details with {{name}}:', {
                                    name: issuedCreds?.name || t('the provider'),
                                })}
                            </Text>

                            <View style={styles.credBox}>
                                <View style={styles.credRow}>
                                    <Text style={styles.credLabel}>{t('Username')}</Text>
                                    <Text style={styles.credValue}>{issuedCreds?.username}</Text>
                                </View>
                                <View style={styles.credDivider} />
                                <View style={styles.credRow}>
                                    <Text style={styles.credLabel}>{t('One-Time Password')}</Text>
                                    <Text style={styles.credPass}>{issuedCreds?.oneTimePass}</Text>
                                </View>
                            </View>

                            <Text style={styles.modalHint}>
                                {t('The provider will be prompted to change their password on first login.')}
                            </Text>

                            <TouchableOpacity
                                style={styles.copyBtn}
                                activeOpacity={0.85}
                                onPress={() => {
                                    const text = `Username: ${issuedCreds?.username}\nPassword: ${issuedCreds?.oneTimePass}`;
                                    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                                        navigator.clipboard.writeText(text).catch(() => {});
                                    }
                                    setCopiedCreds(true);
                                }}
                            >
                                <MaterialCommunityIcons
                                    name={copiedCreds ? 'check' : 'content-copy'}
                                    size={16}
                                    color={copiedCreds ? '#15803D' : '#0369A1'}
                                />
                                <Text style={[styles.copyBtnText, copiedCreds && { color: '#15803D' }]}>
                                    {copiedCreds ? t('Copied to Clipboard') : t('Copy Credentials')}
                                </Text>
                            </TouchableOpacity>

                            <View style={styles.modalActions}>
                                <TouchableOpacity
                                    style={styles.modalSecondaryBtn}
                                    activeOpacity={0.85}
                                    onPress={() => {
                                        setCredentialsDialog(false);
                                        setName('');
                                        setUsername('');
                                        setPhone('');
                                        setOneTimePass('');
                                        setOptionsStr('');
                                        setExpiryDays('');
                                    }}
                                >
                                    <Text style={styles.modalSecondaryText}>{t('Create Another')}</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.modalPrimaryBtn}
                                    activeOpacity={0.85}
                                    onPress={() => {
                                        setCredentialsDialog(false);
                                        router.replace('/(app)/services/admin/providers');
                                    }}
                                >
                                    <Text style={styles.modalPrimaryText}>{t('View Providers')}</Text>
                                    <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 60 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#0369A1',
        borderRadius: 18,
        padding: 20,
        shadowColor: '#0C4A6E',
        shadowOpacity: 0.16,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroTextCol: { flex: 1 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BAE6FD', letterSpacing: 0.8, marginBottom: 4 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginBottom: 4 },
    heroSub: { fontSize: 13, color: '#E0F2FE', lineHeight: 19 },
    heroIconWrap: {
        width: 46,
        height: 46,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
        justifyContent: 'center',
        alignItems: 'center',
    },

    formCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    sectionIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
    sectionTextCol: { flex: 1 },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    sectionSub: { fontSize: 12, color: '#64748B' },

    formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    inputHalf: { flex: 1, minWidth: 220, gap: 5 },
    inputGroup: { gap: 5 },
    labelActionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    inputLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
    regenText: { fontSize: 11, fontWeight: '700', color: '#0284C7' },
    textInput: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: '#0F172A',
    },
    divider: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 2 },

    presetsRow: { gap: 8 },
    presetPill: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    presetPillActive: { backgroundColor: '#E0F2FE', borderColor: '#0284C7' },
    presetText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    presetTextActive: { color: '#0369A1', fontWeight: '700' },

    typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    typeCard: {
        flex: 1,
        minWidth: 220,
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 13,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 4,
    },
    typeCardActive: { backgroundColor: '#F0F9FF', borderColor: '#0284C7', borderWidth: 1.5 },
    typeTopRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    typeTitle: { fontSize: 14, fontWeight: '700', color: '#334155' },
    typeTitleActive: { color: '#0369A1' },
    typeSub: { fontSize: 12, color: '#64748B', lineHeight: 17 },

    validityBox: { gap: 6 },
    daysPillsRow: { flexDirection: 'row', gap: 6 },
    dayPill: {
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    dayPillActive: { backgroundColor: '#E0F2FE', borderColor: '#0284C7' },
    dayPillText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    dayPillTextActive: { color: '#0369A1' },

    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#0284C7',
        borderRadius: 12,
        paddingVertical: 13,
        marginTop: 4,
    },
    submitBtnDisabled: { opacity: 0.55 },
    submitBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },

    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.52)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalCard: {
        width: '100%',
        maxWidth: 440,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 24,
        alignItems: 'center',
        gap: 12,
        shadowColor: '#0F172A',
        shadowOpacity: 0.22,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 8 },
        elevation: 6,
    },
    modalIconWrap: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalTitle: { fontSize: 19, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
    modalSub: { fontSize: 13, color: '#475569', textAlign: 'center', lineHeight: 19 },
    credBox: {
        width: '100%',
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    credRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    credLabel: { fontSize: 12, fontWeight: '600', color: '#64748B' },
    credValue: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    credDivider: { height: 1, backgroundColor: '#E2E8F0' },
    credPass: { fontSize: 14, fontWeight: '800', color: '#0369A1' },
    modalHint: { fontSize: 12, color: '#64748B', textAlign: 'center' },
    copyBtn: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#F0F9FF',
        borderWidth: 1,
        borderColor: '#BAE6FD',
        borderRadius: 11,
        paddingVertical: 10,
    },
    copyBtnText: { fontSize: 13, fontWeight: '700', color: '#0369A1' },
    modalActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 },
    modalSecondaryBtn: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 11,
        borderRadius: 11,
        backgroundColor: '#F1F5F9',
    },
    modalSecondaryText: { fontSize: 13, fontWeight: '700', color: '#334155' },
    modalPrimaryBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 11,
        borderRadius: 11,
        backgroundColor: '#0284C7',
    },
    modalPrimaryText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
