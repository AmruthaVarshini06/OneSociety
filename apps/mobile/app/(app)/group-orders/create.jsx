import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity, Platform } from 'react-native';
import { Text, TextInput, HelperText, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { createGroupOrder } from '../../../src/services/group-orders';

const CATEGORIES = ['GROCERY', 'FRUITS', 'DAIRY', 'HOUSEHOLD'];

function validate(f, t) {
    const e = {};
    if (!f.productName.trim())
        e.productName = t('Product name is required');
    if (!f.productCategory.trim())
        e.productCategory = t('Category is required');
    if (!f.description.trim() || f.description.trim().length < 10)
        e.description = t('Description must be at least 10 characters');
    if (!f.unit.trim())
        e.unit = t('Unit is required');
    const minQty = parseInt(f.minimumQuantity, 10);
    if (!minQty || minQty < 1)
        e.minimumQuantity = t('Enter a positive minimum quantity');
    const days = parseFloat(f.demandCloseDays);
    if (!days || days < 0.5)
        e.demandCloseDays = t('At least half a day (0.5) required');
    if (days > 30)
        e.demandCloseDays = t('Maximum 30 days');
    return e;
}

export default function CreateGroupOrderScreen() {
    const { t } = useTranslation();
    const params = useLocalSearchParams();
    const queryClient = useQueryClient();
    const initialCat = CATEGORIES.includes(String(params?.productCategory || '').toUpperCase())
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
    const [submitted, setSubmitted] = useState(false);

    const setField = (key, val) => {
        setForm((p) => ({ ...p, [key]: val }));
        if (submitted)
            setErrors((p) => ({ ...p, [key]: undefined }));
    };

    const mutation = useMutation({
        mutationFn: (payload) => createGroupOrder(payload),
        onSuccess: (result) => {
            queryClient.invalidateQueries({ queryKey: ['group-orders'] });
            if (Platform.OS === 'web') {
                router.replace(`/(app)/group-orders/${result.order._id}`);
            } else {
                Alert.alert(t('Created'), t('Demand window opened for "{{productName}}"', { productName: result.order.productName }), [
                    { text: t('View'), onPress: () => router.replace(`/(app)/group-orders/${result.order._id}`) },
                    { text: t('Back to list'), onPress: () => router.back() },
                ]);
            }
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? t('Failed to create. Please try again.');
            Alert.alert(t('Error'), msg);
        },
    });

    const handleSubmit = () => {
        setSubmitted(true);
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

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <Text style={styles.heroEyebrow}>{t('PRESIDENT • LAUNCH DEAL')}</Text>
              <Text variant="headlineSmall" style={styles.heroTitle}>{t('Open Demand Window')}</Text>
              <Text style={styles.heroSub}>
                {t('Residents express how many units they want. The bulk order proceeds once the minimum is reached.')}
              </Text>
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('1. Product Details')}</Text>

              <TextInput
                label={t('Product Name *')}
                value={form.productName}
                onChangeText={(v) => setField('productName', v)}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                error={!!errors.productName}
                style={styles.input}
                placeholder={t('e.g. Organic Sona Masoori Rice (25kg Bag)')}
              />
              {!!errors.productName && <HelperText type="error" visible>{errors.productName}</HelperText>}

              <Text style={styles.fieldLabel}>{t('Category')}</Text>
              <View style={styles.pillRow}>
                {CATEGORIES.map((cat) => {
                    const active = form.productCategory.toUpperCase() === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        style={[styles.pill, active && styles.pillActive]}
                        onPress={() => setField('productCategory', cat)}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>{cat}</Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              <TextInput
                label={t('Category *')}
                value={form.productCategory}
                onChangeText={(v) => setField('productCategory', v)}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                error={!!errors.productCategory}
                style={styles.input}
              />
              {!!errors.productCategory && <HelperText type="error" visible>{errors.productCategory}</HelperText>}

              <TextInput
                label={t('Description *')}
                value={form.description}
                onChangeText={(v) => setField('description', v)}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                multiline
                numberOfLines={3}
                error={!!errors.description}
                style={styles.input}
                placeholder={t('Describe brand, grade, packaging, or delivery details...')}
              />
              {!!errors.description && <HelperText type="error" visible>{errors.description}</HelperText>}
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('2. Target & Deadline')}</Text>

              <View style={styles.row}>
                <View style={styles.flex1}>
                  <TextInput
                    label={t('Unit *')}
                    value={form.unit}
                    onChangeText={(v) => setField('unit', v)}
                    mode="outlined"
                    outlineColor="#CBD5E1"
                    activeOutlineColor="#1D4ED8"
                    error={!!errors.unit}
                    style={styles.input}
                    placeholder={t('kg / litre / box')}
                  />
                  {!!errors.unit && <HelperText type="error" visible>{errors.unit}</HelperText>}
                </View>
                <View style={[styles.flex1, styles.ml10]}>
                  <TextInput
                    label={t('Min Quantity *')}
                    value={form.minimumQuantity}
                    onChangeText={(v) => setField('minimumQuantity', v.replace(/[^0-9]/g, ''))}
                    mode="outlined"
                    outlineColor="#CBD5E1"
                    activeOutlineColor="#1D4ED8"
                    keyboardType="number-pad"
                    error={!!errors.minimumQuantity}
                    style={styles.input}
                  />
                  {!!errors.minimumQuantity && <HelperText type="error" visible>{errors.minimumQuantity}</HelperText>}
                </View>
              </View>

              <TextInput
                label={t('Days to collect demand *')}
                value={form.demandCloseDays}
                onChangeText={(v) => setField('demandCloseDays', v.replace(/[^0-9.]/g, ''))}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                keyboardType="decimal-pad"
                error={!!errors.demandCloseDays}
                style={styles.input}
              />
              <HelperText type={errors.demandCloseDays ? 'error' : 'info'} visible>
                {errors.demandCloseDays ?? t('Window closes {{days}} day(s) from now', { days: form.demandCloseDays || '?' })}
              </HelperText>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={mutation.isPending}
              style={[styles.submitBtn, mutation.isPending && { opacity: 0.7 }]}
              onPress={handleSubmit}
            >
              {mutation.isPending ? (
                <ActivityIndicator size="small" color="#FFFFFF"/>
              ) : (
                <>
                  <MaterialCommunityIcons name="plus-circle-outline" size={20} color="#FFFFFF"/>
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
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E40AF',
        borderRadius: 18,
        padding: 18,
        gap: 4,
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 0.6 },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    heroSub: { color: '#DBEAFE', fontSize: 13, marginTop: 2 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 4 },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pill: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    pillActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
    pillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    pillTextActive: { color: '#FFFFFF' },
    input: { backgroundColor: '#FFFFFF' },
    row: { flexDirection: 'row' },
    flex1: { flex: 1 },
    ml10: { marginLeft: 10 },
    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1D4ED8',
        paddingVertical: 15,
        borderRadius: 12,
    },
    submitBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
