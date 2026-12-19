import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity, Platform } from 'react-native';
import { Text, TextInput, HelperText, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { createGroupOrder } from '../../../src/services/group-orders';

const CATEGORIES = [
    { key: 'GROCERY', label: 'Grocery', icon: 'basket-outline' },
    { key: 'FRUITS', label: 'Fruits', icon: 'food-apple-outline' },
    { key: 'DAIRY', label: 'Dairy', icon: 'cup-outline' },
    { key: 'HOUSEHOLD', label: 'Household', icon: 'home-variant-outline' },
];

const UNIT_PRESETS = ['kg', 'Litre', '5kg Box', 'Pack', 'Dozen'];
const DAY_PRESETS = ['3', '5', '7', '14'];

function validate(f, t) {
    const e = {};
    if (!f.productName.trim()) e.productName = t('Product name is required');
    if (!f.productCategory.trim()) e.productCategory = t('Category is required');
    if (!f.description.trim() || f.description.trim().length < 10)
        e.description = t('Description must be at least 10 characters');
    if (!f.unit.trim()) e.unit = t('Unit is required');
    const minQty = parseInt(f.minimumQuantity, 10);
    if (!minQty || minQty < 1) e.minimumQuantity = t('Enter a positive minimum quantity');
    const days = parseFloat(f.demandCloseDays);
    if (!days || days < 0.5) e.demandCloseDays = t('At least half a day (0.5) required');
    if (days > 30) e.demandCloseDays = t('Maximum 30 days');
    return e;
}

export default function CreateGroupOrderScreen() {
    const { t } = useTranslation();
    const params = useLocalSearchParams();
    const queryClient = useQueryClient();
    const validCatKeys = CATEGORIES.map((c) => c.key);
    const initialCat = validCatKeys.includes(String(params?.productCategory || '').toUpperCase())
        ? String(params.productCategory).toUpperCase()
        : 'GROCERY';

    const [form, setForm] = useState({
        productName: params?.productName ? String(params.productName) : '',
        productCategory: initialCat,
        description: params?.description ? String(params.description) : '',
        unit: 'kg',
        minimumQuantity: '10',
        demandCloseDays: '7',
    });
    const [errors, setErrors] = useState({});
    const [apiError, setApiError] = useState('');
    const [submitted, setSubmitted] = useState(false);

    const setField = (key, val) => {
        setForm((p) => ({ ...p, [key]: val }));
        if (submitted) setErrors((p) => ({ ...p, [key]: undefined }));
        if (apiError) setApiError('');
    };

    const mutation = useMutation({
        mutationFn: (payload) => createGroupOrder(payload),
        onSuccess: (result) => {
            queryClient.invalidateQueries({ queryKey: ['group-orders'] });
            if (Platform.OS === 'web') {
                router.replace(`/(app)/group-orders/${result.order._id}`);
            } else {
                Alert.alert(
                    t('Created'),
                    `${t('Demand window opened for')} "${result.order.productName}"`,
                    [
                        { text: t('View'), onPress: () => router.replace(`/(app)/group-orders/${result.order._id}`) },
                        { text: t('Back to list'), onPress: () => router.back() },
                    ]
                );
            }
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? t('Failed to create. Please try again.');
            setApiError(msg);
            Alert.alert(t('Error'), msg);
        },
    });

    const handleSubmit = () => {
        setSubmitted(true);
        setApiError('');
        const errs = validate(form, t);
        if (Object.keys(errs).length > 0) {
            setErrors(errs);
            return;
        }
        setErrors({});
        const days = parseFloat(form.demandCloseDays);
        const closeAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
        mutation.mutate({
            productName: form.productName.trim(),
            productCategory: form.productCategory.trim(),
            description: form.description.trim(),
            unit: form.unit.trim() || 'piece',
            minimumQuantity: parseInt(form.minimumQuantity, 10),
            demandCloseAt: closeAt,
        });
    };

    const daysNum = parseFloat(form.demandCloseDays);
    const closePreview =
        daysNum > 0
            ? new Date(Date.now() + daysNum * 24 * 60 * 60 * 1000).toLocaleDateString(undefined, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
              })
            : null;

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <Text style={styles.heroEyebrow}>{t('PRESIDENT • LAUNCH DEAL')}</Text>
                        <Text style={styles.heroTitle}>{t('Open Demand Window')}</Text>
                        <Text style={styles.heroSub}>
                            {t('Residents express how many units they want. The bulk order proceeds once the minimum is reached.')}
                        </Text>
                    </View>

                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <View style={[styles.iconCircle, { backgroundColor: '#EFF6FF' }]}>
                                <MaterialCommunityIcons name="package-variant-closed" size={21} color="#1E3A8A" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.sectionTitle}>{t('1. Product Details')}</Text>
                                <Text style={styles.sectionSub}>{t('Specify item name, category, and quality details')}</Text>
                            </View>
                        </View>

                        <TextInput
                            label={t('Product Name *')}
                            value={form.productName}
                            onChangeText={(v) => setField('productName', v)}
                            mode="outlined"
                            outlineStyle={styles.inputOutline}
                            error={!!errors.productName}
                            style={styles.input}
                            placeholder={t('e.g. Organic Sona Masoori Rice (25kg Bag)')}
                        />
                        {!!errors.productName && <HelperText type="error" visible>{errors.productName}</HelperText>}

                        <Text style={styles.fieldLabel}>{t('Category *')}</Text>
                        <View style={styles.pillRow}>
                            {CATEGORIES.map((cat) => {
                                const active = form.productCategory.toUpperCase() === cat.key;
                                return (
                                    <TouchableOpacity
                                        key={cat.key}
                                        style={[styles.pill, active && styles.pillActive]}
                                        activeOpacity={0.85}
                                        onPress={() => setField('productCategory', cat.key)}
                                    >
                                        <MaterialCommunityIcons
                                            name={cat.icon}
                                            size={15}
                                            color={active ? '#FFFFFF' : '#475569'}
                                        />
                                        <Text style={[styles.pillText, active && styles.pillTextActive]}>
                                            {t(cat.label)}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                        {!!errors.productCategory && <HelperText type="error" visible>{errors.productCategory}</HelperText>}

                        <TextInput
                            label={t('Description *')}
                            value={form.description}
                            onChangeText={(v) => setField('description', v)}
                            mode="outlined"
                            outlineStyle={styles.inputOutline}
                            multiline
                            numberOfLines={3}
                            error={!!errors.description}
                            style={styles.input}
                            placeholder={t('Describe brand, grade, packaging, or delivery details...')}
                        />
                        {!!errors.description && <HelperText type="error" visible>{errors.description}</HelperText>}
                    </View>

                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <View style={[styles.iconCircle, { backgroundColor: '#DCFCE7' }]}>
                                <MaterialCommunityIcons name="bullseye-arrow" size={21} color="#15803D" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.sectionTitle}>{t('2. Target & Deadline')}</Text>
                                <Text style={styles.sectionSub}>{t('Set minimum pooled quantity and demand collection window')}</Text>
                            </View>
                        </View>

                        <Text style={styles.fieldLabel}>{t('Quick Unit Presets')}</Text>
                        <View style={styles.pillRow}>
                            {UNIT_PRESETS.map((u) => {
                                const active = form.unit === u;
                                return (
                                    <TouchableOpacity
                                        key={u}
                                        style={[styles.presetChip, active && styles.presetChipActive]}
                                        onPress={() => setField('unit', u)}
                                    >
                                        <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                                            {u}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={styles.twoColRow}>
                            <View style={styles.halfField}>
                                <TextInput
                                    label={t('Unit *')}
                                    value={form.unit}
                                    onChangeText={(v) => setField('unit', v)}
                                    mode="outlined"
                                    outlineStyle={styles.inputOutline}
                                    error={!!errors.unit}
                                    style={styles.input}
                                    placeholder={t('kg / litre / box')}
                                />
                                {!!errors.unit && <HelperText type="error" visible>{errors.unit}</HelperText>}
                            </View>
                            <View style={styles.halfField}>
                                <TextInput
                                    label={t('Min Quantity *')}
                                    value={form.minimumQuantity}
                                    onChangeText={(v) => setField('minimumQuantity', v.replace(/[^0-9]/g, ''))}
                                    mode="outlined"
                                    outlineStyle={styles.inputOutline}
                                    keyboardType="number-pad"
                                    error={!!errors.minimumQuantity}
                                    style={styles.input}
                                />
                                {!!errors.minimumQuantity && (
                                    <HelperText type="error" visible>{errors.minimumQuantity}</HelperText>
                                )}
                            </View>
                        </View>

                        <Text style={styles.fieldLabel}>{t('Demand Window Duration')}</Text>
                        <View style={styles.pillRow}>
                            {DAY_PRESETS.map((d) => {
                                const active = form.demandCloseDays === d;
                                return (
                                    <TouchableOpacity
                                        key={d}
                                        style={[styles.presetChip, active && styles.presetChipActive]}
                                        onPress={() => setField('demandCloseDays', d)}
                                    >
                                        <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                                            {`${d} ${t('Days')}`}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <TextInput
                            label={t('Days to collect demand *')}
                            value={form.demandCloseDays}
                            onChangeText={(v) => setField('demandCloseDays', v.replace(/[^0-9.]/g, ''))}
                            mode="outlined"
                            outlineStyle={styles.inputOutline}
                            keyboardType="decimal-pad"
                            error={!!errors.demandCloseDays}
                            style={styles.input}
                        />
                        {errors.demandCloseDays ? (
                            <HelperText type="error" visible>{errors.demandCloseDays}</HelperText>
                        ) : (
                            <View style={styles.previewBanner}>
                                <MaterialCommunityIcons name="calendar-check-outline" size={16} color="#1E40AF" />
                                <Text style={styles.previewBannerText}>
                                    {closePreview
                                        ? `${t('Window closes on')} ${closePreview} (${form.demandCloseDays} ${t('day(s) from now')})`
                                        : t('Enter number of days for the demand window')}
                                </Text>
                            </View>
                        )}
                    </View>

                    {apiError ? (
                        <View style={styles.errorBanner}>
                            <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B91C1C" />
                            <Text style={styles.errorBannerText}>{apiError}</Text>
                        </View>
                    ) : null}

                    <TouchableOpacity
                        activeOpacity={0.85}
                        disabled={mutation.isPending}
                        style={[styles.submitBtn, mutation.isPending && { opacity: 0.7 }]}
                        onPress={handleSubmit}
                    >
                        {mutation.isPending ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                            <>
                                <MaterialCommunityIcons name="rocket-launch-outline" size={19} color="#FFFFFF" />
                                <Text style={styles.submitBtnText}>{t('Open Demand Window')}</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 90 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 6,
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1.1 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { color: '#DBEAFE', fontSize: 13, lineHeight: 19 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconCircle: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    sectionSub: { fontSize: 12.5, color: '#64748B', marginTop: 1 },
    fieldLabel: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginTop: 2 },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
    },
    pillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    pillText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
    pillTextActive: { color: '#FFFFFF' },
    presetChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    presetChipActive: { backgroundColor: '#EFF6FF', borderColor: '#3B82F6' },
    presetChipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    presetChipTextActive: { color: '#1E40AF' },
    input: { backgroundColor: '#F8FAFC', fontSize: 14 },
    inputOutline: { borderRadius: 12, borderColor: '#CBD5E1' },
    twoColRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    halfField: { flex: 1, minWidth: 220 },
    previewBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#EFF6FF',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    previewBannerText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: '#1E40AF' },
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
    errorBannerText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#B91C1C' },
    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        paddingVertical: 15,
        borderRadius: 12,
    },
    submitBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
