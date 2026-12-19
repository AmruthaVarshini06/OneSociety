import React, { useState } from 'react';
import {
    View,
    ScrollView,
    StyleSheet,
    Alert,
    Platform,
    TouchableOpacity,
    ActivityIndicator,
} from 'react-native';
import { Text, TextInput, HelperText } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { createSupplier } from '../../../src/services/suppliers';
import { useTranslation } from 'react-i18next';

function validate(form, t) {
    const errors = {};
    if (!form.username.trim())
        errors.username = t('Username is required');
    else if (!/^[a-z0-9_]{3,30}$/.test(form.username))
        errors.username = t('Lowercase letters, digits, underscores (3–30 chars)');
    if (!form.tempPassword.trim())
        errors.tempPassword = t('Password is required');
    else if (form.tempPassword.length < 8)
        errors.tempPassword = t('At least 8 characters');
    if (!form.businessName.trim())
        errors.businessName = t('Business name is required');
    if (!form.contactName.trim())
        errors.contactName = t('Contact name is required');
    if (!form.contactPhone.trim())
        errors.contactPhone = t('Phone is required');
    else if (!/^[6-9]\d{9}$/.test(form.contactPhone))
        errors.contactPhone = t('Enter a valid 10-digit Indian mobile number');
    if (
        form.gstNumber &&
        !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(form.gstNumber.toUpperCase())
    ) {
        errors.gstNumber = t('Invalid GSTIN format (15 characters)');
    }
    return errors;
}

export default function CreateSupplierScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [form, setForm] = useState({
        username: '',
        tempPassword: '',
        businessName: '',
        contactName: '',
        contactPhone: '',
        gstNumber: '',
    });
    const [errors, setErrors] = useState({});
    const [submitted, setSubmitted] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [apiError, setApiError] = useState('');

    const setField = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
        setApiError('');
        if (submitted) {
            setErrors((prev) => ({ ...prev, [key]: undefined }));
        }
    };

    const mutation = useMutation({
        mutationFn: (payload) => createSupplier(payload),
        onSuccess: (result) => {
            queryClient.invalidateQueries({ queryKey: ['suppliers'] });
            const warning = result.gstWarning
                ? `\n\n${t('Note: {{warning}} — GST status set to Pending Review.', {
                      warning: result.gstWarning,
                  })}`
                : '';
            if (Platform.OS === 'web') {
                router.back();
            } else {
                Alert.alert(
                    t('Supplier Created'),
                    `${t('Account created for {{businessName}}.', {
                        businessName: result.supplier.businessName,
                    })}${warning}`,
                    [{ text: t('OK'), onPress: () => router.back() }]
                );
            }
        },
        onError: (err) => {
            const msg =
                err?.response?.data?.message ??
                err?.response?.data?.error ??
                t('Failed to create supplier. Please try again.');
            setApiError(msg);
            if (Platform.OS !== 'web') Alert.alert(t('Error'), msg);
        },
    });

    const handleSubmit = () => {
        setSubmitted(true);
        setApiError('');
        const validationErrors = validate(form, t);
        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);
            return;
        }
        setErrors({});
        const payload = {
            username: form.username.toLowerCase(),
            tempPassword: form.tempPassword,
            businessName: form.businessName.trim(),
            contactName: form.contactName.trim(),
            contactPhone: form.contactPhone.trim(),
        };
        if (form.gstNumber.trim()) payload.gstNumber = form.gstNumber.toUpperCase();
        mutation.mutate(payload);
    };

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroRow}>
                            <View style={styles.heroIconBox}>
                                <MaterialCommunityIcons name="store-plus-outline" size={26} color="#FFFFFF" />
                            </View>
                            <View style={styles.heroTextCol}>
                                <Text style={styles.heroEyebrow}>
                                    {t('BULK ORDERS • ONBOARD PARTNER')}
                                </Text>
                                <Text style={styles.heroTitle}>{t('Add Supplier')}</Text>
                                <Text style={styles.heroSub}>
                                    {t('Creates a login for the supplier. They will receive credentials via WhatsApp.')}
                                </Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.card}>
                        <View style={styles.stepHeader}>
                            <View style={styles.stepBadge}>
                                <Text style={styles.stepBadgeText}>1</Text>
                            </View>
                            <Text style={styles.sectionTitle}>{t('Login Credentials')}</Text>
                        </View>

                        <View style={styles.twoCol}>
                            <View style={styles.col}>
                                <TextInput
                                    label={t('Username *')}
                                    placeholder={t('e.g. supplier.greenvalley')}
                                    value={form.username}
                                    onChangeText={(v) => setField('username', v.toLowerCase())}
                                    mode="outlined"
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    autoComplete="off"
                                    textContentType="none"
                                    outlineColor="#CBD5E1"
                                    activeOutlineColor="#1D4ED8"
                                    error={!!errors.username}
                                    style={styles.input}
                                />
                                {errors.username ? (
                                    <HelperText type="error" visible>
                                        {errors.username}
                                    </HelperText>
                                ) : null}
                            </View>

                            <View style={styles.col}>
                                <TextInput
                                    label={t('Temporary Password *')}
                                    placeholder={t('e.g. Temp@1234')}
                                    value={form.tempPassword}
                                    onChangeText={(v) => setField('tempPassword', v)}
                                    mode="outlined"
                                    secureTextEntry={!showPassword}
                                    autoComplete="new-password"
                                    textContentType="newPassword"
                                    outlineColor="#CBD5E1"
                                    activeOutlineColor="#1D4ED8"
                                    right={
                                        <TextInput.Icon
                                            icon={showPassword ? 'eye-off-outline' : 'eye-outline'}
                                            onPress={() => setShowPassword((s) => !s)}
                                        />
                                    }
                                    error={!!errors.tempPassword}
                                    style={styles.input}
                                />
                                {errors.tempPassword ? (
                                    <HelperText type="error" visible>
                                        {errors.tempPassword}
                                    </HelperText>
                                ) : null}
                            </View>
                        </View>
                    </View>

                    <View style={styles.card}>
                        <View style={styles.stepHeader}>
                            <View style={styles.stepBadge}>
                                <Text style={styles.stepBadgeText}>2</Text>
                            </View>
                            <Text style={styles.sectionTitle}>{t('Business Details')}</Text>
                        </View>

                        <TextInput
                            label={t('Business Name *')}
                            placeholder={t('e.g. Green Harvest Wholesale')}
                            value={form.businessName}
                            onChangeText={(v) => setField('businessName', v)}
                            mode="outlined"
                            autoComplete="off"
                            outlineColor="#CBD5E1"
                            activeOutlineColor="#1D4ED8"
                            error={!!errors.businessName}
                            style={styles.input}
                        />
                        {errors.businessName ? (
                            <HelperText type="error" visible>
                                {errors.businessName}
                            </HelperText>
                        ) : null}

                        <View style={styles.twoCol}>
                            <View style={styles.col}>
                                <TextInput
                                    label={t('Contact Person *')}
                                    placeholder={t('e.g. Krishna Rao')}
                                    value={form.contactName}
                                    onChangeText={(v) => setField('contactName', v)}
                                    mode="outlined"
                                    autoComplete="off"
                                    outlineColor="#CBD5E1"
                                    activeOutlineColor="#1D4ED8"
                                    error={!!errors.contactName}
                                    style={styles.input}
                                />
                                {errors.contactName ? (
                                    <HelperText type="error" visible>
                                        {errors.contactName}
                                    </HelperText>
                                ) : null}
                            </View>

                            <View style={styles.col}>
                                <TextInput
                                    label={t('Mobile Number *')}
                                    placeholder={t('e.g. 9876543210')}
                                    value={form.contactPhone}
                                    onChangeText={(v) => setField('contactPhone', v.replace(/\D/g, ''))}
                                    mode="outlined"
                                    keyboardType="phone-pad"
                                    inputMode="tel"
                                    autoComplete="tel"
                                    textContentType="telephoneNumber"
                                    maxLength={10}
                                    outlineColor="#CBD5E1"
                                    activeOutlineColor="#1D4ED8"
                                    error={!!errors.contactPhone}
                                    style={styles.input}
                                />
                                {errors.contactPhone ? (
                                    <HelperText type="error" visible>
                                        {errors.contactPhone}
                                    </HelperText>
                                ) : null}
                            </View>
                        </View>
                    </View>

                    <View style={styles.card}>
                        <View style={styles.stepHeader}>
                            <View style={[styles.stepBadge, { backgroundColor: '#EFF6FF' }]}>
                                <Text style={[styles.stepBadgeText, { color: '#1D4ED8' }]}>3</Text>
                            </View>
                            <Text style={styles.sectionTitle}>{t('GSTIN Verification (Optional)')}</Text>
                        </View>

                        <TextInput
                            label={t('GSTIN (optional)')}
                            value={form.gstNumber}
                            onChangeText={(v) => setField('gstNumber', v.toUpperCase())}
                            mode="outlined"
                            autoCapitalize="characters"
                            maxLength={15}
                            outlineColor="#CBD5E1"
                            activeOutlineColor="#1D4ED8"
                            error={!!errors.gstNumber}
                            style={styles.input}
                        />
                        <HelperText type={errors.gstNumber ? 'error' : 'info'} visible>
                            {errors.gstNumber ?? t('15-character GSTIN. Auto-verified on save.')}
                        </HelperText>
                    </View>

                    {apiError ? (
                        <View style={styles.errorBanner}>
                            <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626" />
                            <Text style={styles.errorBannerText}>{apiError}</Text>
                        </View>
                    ) : null}

                    <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={handleSubmit}
                        disabled={mutation.isPending}
                        style={[styles.submitBtn, mutation.isPending && { opacity: 0.7 }]}
                    >
                        {mutation.isPending ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                            <>
                                <MaterialCommunityIcons name="account-check-outline" size={19} color="#FFFFFF" />
                                <Text style={styles.submitBtnText}>{t('Create Supplier')}</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1D4ED8',
        borderRadius: 18,
        padding: 20,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
    heroIconBox: {
        width: 48,
        height: 48,
        borderRadius: 13,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTextCol: { flex: 1 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1 },
    heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 3 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 4, lineHeight: 19 },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepBadge: {
        width: 26,
        height: 26,
        borderRadius: 8,
        backgroundColor: '#1D4ED8',
        alignItems: 'center',
        justifyContent: 'center',
    },
    stepBadgeText: { fontSize: 13, fontWeight: '900', color: '#FFFFFF' },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },

    twoCol: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    col: { flexGrow: 1, flexShrink: 1, flexBasis: 240 },
    input: { backgroundColor: '#FFFFFF' },

    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 12,
        padding: 12,
    },
    errorBannerText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#B91C1C' },

    submitBtn: {
        height: 50,
        borderRadius: 13,
        backgroundColor: '#1D4ED8',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    submitBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
});
