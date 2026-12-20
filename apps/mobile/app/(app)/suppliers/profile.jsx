import React, { useState, useEffect } from 'react';
import {
    View,
    ScrollView,
    StyleSheet,
    Alert,
    Platform,
    TouchableOpacity,
    RefreshControl,
} from 'react-native';
import { Text, TextInput, HelperText, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getMyProfile, updateMyProfile } from '../../../src/services/suppliers';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';

const STATUS_META = {
    PENDING_REVIEW: { label: 'Pending Review', bg: '#FEF3C7', text: '#B45309', icon: 'clock-outline' },
    GST_VERIFIED: { label: 'GST Verified', bg: '#DBEAFE', text: '#1D4ED8', icon: 'shield-check-outline' },
    APPROVED: { label: 'Approved', bg: '#DCFCE7', text: '#15803D', icon: 'check-decagram' },
    REJECTED: { label: 'Rejected', bg: '#FEE2E2', text: '#B91C1C', icon: 'close-circle-outline' },
};

function validateProfile(form, t) {
    const errors = {};
    if (!form.businessName.trim()) errors.businessName = t('Business name is required');
    if (!form.contactName.trim()) errors.contactName = t('Contact name is required');
    if (!form.contactPhone.trim()) errors.contactPhone = t('Phone is required');
    else if (!/^[6-9]\d{9}$/.test(form.contactPhone)) {
        errors.contactPhone = t('Enter a valid 10-digit Indian mobile number');
    }
    if (
        form.gstNumber &&
        !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(form.gstNumber.toUpperCase())
    ) {
        errors.gstNumber = t('Invalid GSTIN format (15 characters)');
    }
    return errors;
}

export default function SupplierProfileScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [editing, setEditing] = useState(false);
    const [savedBanner, setSavedBanner] = useState('');
    const [apiError, setApiError] = useState('');
    const [form, setForm] = useState({
        businessName: '',
        contactName: '',
        contactPhone: '',
        gstNumber: '',
    });
    const [errors, setErrors] = useState({});

    const { data, isLoading, isError, refetch, isFetching } = useQuery({
        queryKey: ['supplierMe'],
        queryFn: getMyProfile,
    });

    useEffect(() => {
        if (data?.supplier) {
            setForm({
                businessName: data.supplier.businessName,
                contactName: data.supplier.contactName,
                contactPhone: data.supplier.contactPhone,
                gstNumber: data.supplier.gstNumber ?? '',
            });
        }
    }, [data]);

    const setField = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
        setErrors((prev) => ({ ...prev, [key]: undefined }));
        setApiError('');
    };

    const updateMutation = useMutation({
        mutationFn: () => {
            const payload = {
                businessName: form.businessName.trim(),
                contactName: form.contactName.trim(),
                contactPhone: form.contactPhone.trim(),
            };
            if (form.gstNumber.trim()) payload.gstNumber = form.gstNumber.toUpperCase();
            return updateMyProfile(payload);
        },
        onSuccess: (result) => {
            queryClient.invalidateQueries({ queryKey: ['supplierMe'] });
            queryClient.invalidateQueries({ queryKey: ['supplier-me'] });
            setEditing(false);
            let msg = result.message ?? t('Profile updated.');
            if (result.gstWarning) {
                msg += ` (${t('GST Note: {{warning}}', { warning: result.gstWarning })})`;
            }
            setSavedBanner(msg);
            if (Platform.OS !== 'web') Alert.alert(t('Saved'), msg);
        },
        onError: (err) => {
            const msg =
                err?.response?.data?.message ??
                err?.response?.data?.error ??
                t('Failed to save. Please try again.');
            setApiError(msg);
            if (Platform.OS !== 'web') Alert.alert(t('Error'), msg);
        },
    });

    const handleSave = () => {
        setSavedBanner('');
        setApiError('');
        const validationErrors = validateProfile(form, t);
        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);
            return;
        }
        setErrors({});
        updateMutation.mutate();
    };

    const handleCancelEdit = () => {
        if (data?.supplier) {
            setForm({
                businessName: data.supplier.businessName,
                contactName: data.supplier.contactName,
                contactPhone: data.supplier.contactPhone,
                gstNumber: data.supplier.gstNumber ?? '',
            });
        }
        setErrors({});
        setApiError('');
        setEditing(false);
    };

    if (isLoading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#1D4ED8" />
                <Text style={styles.loadingText}>{t('Loading profile…')}</Text>
            </View>
        );
    }

    if (isError || !data) {
        return (
            <View style={styles.center}>
                <View style={styles.errorCard}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={32} color="#DC2626" />
                    <Text style={styles.errorText}>{t('Failed to load profile.')}</Text>
                    <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
                        <Text style={styles.retryBtnText}>{t('Retry')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    const { supplier } = data;
    const statusMeta = STATUS_META[supplier.verificationStatus] ?? {
        label: supplier.verificationStatus,
        bg: '#F1F5F9',
        text: '#475569',
        icon: 'information-outline',
    };

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <Stack.Screen options={{ title: t('Business & GST Details') }} />
            <ScrollView
                contentContainerStyle={styles.scroll}
                keyboardShouldPersistTaps="handled"
                refreshControl={
                    <RefreshControl
                        refreshing={isFetching && !isLoading}
                        onRefresh={refetch}
                        colors={['#1D4ED8']}
                    />
                }
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroIconBox}>
                                <MaterialCommunityIcons name="storefront-outline" size={26} color="#FFFFFF" />
                            </View>
                            <View style={styles.heroTextCol}>
                                <Text style={styles.heroEyebrow}>
                                    {t('SUPPLIER ACCOUNT • BUSINESS & GST')}
                                </Text>
                                <TranslatedText style={styles.heroTitle}>{supplier.businessName}</TranslatedText>
                                <Text style={styles.heroSub}>
                                    <TranslatedText>{supplier.contactName}</TranslatedText> • {supplier.contactPhone}
                                </Text>
                            </View>
                            <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
                                <MaterialCommunityIcons name={statusMeta.icon} size={14} color={statusMeta.text} />
                                <Text style={[styles.statusBadgeText, { color: statusMeta.text }]}>
                                    {t(statusMeta.label)}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {supplier.verificationStatus === 'APPROVED' ? (
                        <View style={[styles.noticeCard, styles.noticeApproved]}>
                            <MaterialCommunityIcons name="check-circle" size={20} color="#15803D" />
                            <Text style={styles.noticeApprovedText}>
                                {t('Your account is approved. You can participate in society group orders.')}
                            </Text>
                        </View>
                    ) : supplier.verificationStatus === 'REJECTED' && supplier.verificationNote ? (
                        <View style={[styles.noticeCard, styles.noticeRejected]}>
                            <MaterialCommunityIcons name="alert-circle" size={20} color="#DC2626" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.noticeRejectedTitle}>{t('Rejection Reason')}</Text>
                                <TranslatedText style={styles.noticeRejectedText}>{supplier.verificationNote}</TranslatedText>
                            </View>
                        </View>
                    ) : null}

                    {savedBanner ? (
                        <View style={[styles.noticeCard, styles.noticeApproved]}>
                            <MaterialCommunityIcons name="check-decagram" size={18} color="#15803D" />
                            <Text style={styles.noticeApprovedText}>{savedBanner}</Text>
                        </View>
                    ) : null}

                    <View style={styles.card}>
                        <View style={styles.sectionHeader}>
                            <View style={styles.sectionTitleRow}>
                                <MaterialCommunityIcons name="domain" size={19} color="#1D4ED8" />
                                <Text style={styles.sectionTitle}>{t('Business Details')}</Text>
                            </View>
                            {!editing ? (
                                <TouchableOpacity
                                    style={styles.editBtn}
                                    activeOpacity={0.85}
                                    onPress={() => {
                                        setSavedBanner('');
                                        setEditing(true);
                                    }}
                                >
                                    <MaterialCommunityIcons name="pencil-outline" size={15} color="#1D4ED8" />
                                    <Text style={styles.editBtnText}>{t('Edit')}</Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        {editing ? (
                            <View style={styles.formWrap}>
                                <TextInput
                                    label={t('Business Name *')}
                                    value={form.businessName}
                                    onChangeText={(v) => setField('businessName', v)}
                                    mode="outlined"
                                    outlineColor="#CBD5E1"
                                    activeOutlineColor="#1D4ED8"
                                    error={!!errors.businessName}
                                    style={styles.input}
                                />
                                {errors.businessName ? (
                                    <HelperText type="error" visible>{errors.businessName}</HelperText>
                                ) : null}

                                <View style={styles.twoCol}>
                                    <View style={styles.col}>
                                        <TextInput
                                            label={t('Contact Person *')}
                                            value={form.contactName}
                                            onChangeText={(v) => setField('contactName', v)}
                                            mode="outlined"
                                            outlineColor="#CBD5E1"
                                            activeOutlineColor="#1D4ED8"
                                            error={!!errors.contactName}
                                            style={styles.input}
                                        />
                                        {errors.contactName ? (
                                            <HelperText type="error" visible>{errors.contactName}</HelperText>
                                        ) : null}
                                    </View>

                                    <View style={styles.col}>
                                        <TextInput
                                            label={t('Mobile Number *')}
                                            value={form.contactPhone}
                                            onChangeText={(v) => setField('contactPhone', v.replace(/\D/g, ''))}
                                            mode="outlined"
                                            keyboardType="phone-pad"
                                            maxLength={10}
                                            outlineColor="#CBD5E1"
                                            activeOutlineColor="#1D4ED8"
                                            error={!!errors.contactPhone}
                                            style={styles.input}
                                        />
                                        {errors.contactPhone ? (
                                            <HelperText type="error" visible>{errors.contactPhone}</HelperText>
                                        ) : null}
                                    </View>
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
                                    {errors.gstNumber ?? t('15-character GSTIN registration number.')}
                                </HelperText>

                                {apiError ? (
                                    <View style={styles.errorBanner}>
                                        <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626" />
                                        <Text style={styles.errorBannerText}>{apiError}</Text>
                                    </View>
                                ) : null}

                                <View style={styles.editActions}>
                                    <TouchableOpacity
                                        style={styles.cancelBtn}
                                        onPress={handleCancelEdit}
                                        disabled={updateMutation.isPending}
                                    >
                                        <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.saveBtn, updateMutation.isPending && { opacity: 0.7 }]}
                                        onPress={handleSave}
                                        disabled={updateMutation.isPending}
                                    >
                                        {updateMutation.isPending ? (
                                            <ActivityIndicator size="small" color="#FFFFFF" />
                                        ) : (
                                            <>
                                                <MaterialCommunityIcons name="content-save-outline" size={17} color="#FFFFFF" />
                                                <Text style={styles.saveBtnText}>{t('Save Changes')}</Text>
                                            </>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : (
                            <View style={styles.detailsGrid}>
                                <View style={styles.detailTile}>
                                    <Text style={styles.detailLabel}>{t('Business Name')}</Text>
                                    <TranslatedText style={styles.detailValue}>{supplier.businessName}</TranslatedText>
                                </View>
                                <View style={styles.detailTile}>
                                    <Text style={styles.detailLabel}>{t('Contact Person')}</Text>
                                    <TranslatedText style={styles.detailValue}>{supplier.contactName}</TranslatedText>
                                </View>
                                <View style={styles.detailTile}>
                                    <Text style={styles.detailLabel}>{t('Mobile')}</Text>
                                    <Text style={styles.detailValue}>{supplier.contactPhone}</Text>
                                </View>
                                <View style={styles.detailTile}>
                                    <Text style={styles.detailLabel}>{t('GSTIN')}</Text>
                                    <View style={styles.gstRow}>
                                        <Text style={styles.detailValue}>
                                            {supplier.gstNumber || t('Not provided')}
                                        </Text>
                                        {supplier.gstNumber ? (
                                            <View
                                                style={[
                                                    styles.gstTag,
                                                    { backgroundColor: supplier.gstVerified ? '#DCFCE7' : '#FEF3C7' },
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.gstTagText,
                                                        { color: supplier.gstVerified ? '#15803D' : '#B45309' },
                                                    ]}
                                                >
                                                    {supplier.gstVerified ? t('Verified') : t('Unverified')}
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>
                                </View>
                            </View>
                        )}
                    </View>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9', padding: 24 },
    loadingText: { marginTop: 12, color: '#64748B', fontWeight: '600' },
    errorCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    errorText: { color: '#DC2626', fontWeight: '700', fontSize: 15 },
    retryBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 18, paddingVertical: 9, borderRadius: 10 },
    retryBtnText: { color: '#FFFFFF', fontWeight: '800' },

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
    heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 },
    heroIconBox: {
        width: 48,
        height: 48,
        borderRadius: 13,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTextCol: { flex: 1, minWidth: 200 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1 },
    heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 3 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 3, fontWeight: '600' },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 9,
    },
    statusBadgeText: { fontSize: 12, fontWeight: '800' },

    noticeCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
    },
    noticeApproved: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    noticeApprovedText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#166534' },
    noticeRejected: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    noticeRejectedTitle: { fontSize: 12, fontWeight: '800', color: '#B91C1C' },
    noticeRejectedText: { fontSize: 13, color: '#7F1D1D', marginTop: 2 },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    editBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 9,
    },
    editBtnText: { fontSize: 12, fontWeight: '800', color: '#1D4ED8' },

    detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    detailTile: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 240,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 13,
        gap: 4,
    },
    detailLabel: { fontSize: 11, fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: 0.4 },
    detailValue: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    gstRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    gstTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
    gstTagText: { fontSize: 11, fontWeight: '800' },

    formWrap: { gap: 10 },
    twoCol: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    col: { flexGrow: 1, flexShrink: 1, flexBasis: 220 },
    input: { backgroundColor: '#FFFFFF' },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 10,
        padding: 10,
    },
    errorBannerText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#B91C1C' },
    editActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
    cancelBtn: {
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 10,
        backgroundColor: '#F1F5F9',
    },
    cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    saveBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 18,
        paddingVertical: 11,
        borderRadius: 10,
        backgroundColor: '#1D4ED8',
    },
    saveBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
