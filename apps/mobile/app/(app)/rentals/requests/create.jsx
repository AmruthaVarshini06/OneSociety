import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity, Platform } from 'react-native';
import { Text, TextInput, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { createItemRequest } from '../../../../src/services/rental-requests';
import {
    validateTextField,
    validateIntegerRangeField,
    validatePositiveNumberField,
    extractApiError,
} from '../../../../src/utils/validation';

const QUICK_CATEGORIES = [
    { key: 'HOME', label: 'Home' },
    { key: 'ELECTRONICS', label: 'Electronics' },
    { key: 'TOOLS', label: 'Tools' },
    { key: 'SPORTS', label: 'Sports' },
    { key: 'OTHER', label: 'Other' },
];

const POPULAR_REQUESTS = [
    { name: '10ft Folding Ladder', cat: 'HOME' },
    { name: 'Impact Drill Kit', cat: 'TOOLS' },
    { name: 'Full HD Projector', cat: 'ELECTRONICS' },
    { name: 'Large Travel Suitcase', cat: 'HOME' },
    { name: 'Badminton Racket Set', cat: 'SPORTS' },
];

function formatLocalDateTime(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function getStartPreset(type) {
    const now = new Date();
    if (type === '1H') {
        return formatLocalDateTime(new Date(now.getTime() + 60 * 60 * 1000));
    }
    if (type === '6PM') {
        const d = new Date(now);
        d.setHours(18, 0, 0, 0);
        if (d <= now)
            d.setDate(d.getDate() + 1);
        return formatLocalDateTime(d);
    }
    if (type === 'TOM_9AM') {
        const d = new Date(now);
        d.setDate(d.getDate() + 1);
        d.setHours(9, 0, 0, 0);
        return formatLocalDateTime(d);
    }
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    d.setHours(17, 0, 0, 0);
    return formatLocalDateTime(d);
}

export default function CreateItemRequestScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const params = useLocalSearchParams();
    const [itemName, setItemName] = useState(typeof params.itemName === 'string' ? params.itemName : '');
    const [category, setCategory] = useState(typeof params.category === 'string' ? params.category : '');
    const [purpose, setPurpose] = useState(typeof params.purpose === 'string' ? params.purpose : '');
    const [neededFrom, setNeededFrom] = useState(() => getStartPreset('1H'));
    const [durationValue, setDurationValue] = useState(typeof params.durationValue === 'string' ? params.durationValue : '4');
    const [durationType, setDurationType] = useState(typeof params.durationType === 'string' ? params.durationType : 'HOURS');
    const [budgetRs, setBudgetRs] = useState(typeof params.budgetRs === 'string' ? params.budgetRs : '');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState('');

    const handleSubmit = async () => {
        setFormError('');
        const itemErr = validateTextField(itemName, { required: true, label: 'Item name', min: 2, max: 120 });
        if (itemErr) {
            setFormError(t(itemErr));
            return;
        }
        if (!category.trim()) {
            setFormError(t('Please enter or select a category.'));
            return;
        }
        if (!neededFrom.trim()) {
            setFormError(t('Please enter when you need the item (e.g. 2026-12-16T10:00).'));
            return;
        }
        const durErr = validateIntegerRangeField(durationValue, { required: true, label: 'Duration', min: 1, max: 365 });
        if (durErr) {
            setFormError(t(durErr));
            return;
        }
        const dur = parseInt(durationValue, 10);
        const neededDate = new Date(neededFrom.trim());
        if (isNaN(neededDate.getTime())) {
            setFormError(t('Please enter a valid date and time (YYYY-MM-DDTHH:MM).'));
            return;
        }
        if (neededDate <= new Date()) {
            setFormError(t('Needed-from date and time must be in the future.'));
            return;
        }
        if (budgetRs.trim()) {
            const budgetErr = validatePositiveNumberField(budgetRs, { required: false, label: 'Budget', min: 1, max: 1000000 });
            if (budgetErr) {
                setFormError(t(budgetErr));
                return;
            }
        }
        const budgetPaise = budgetRs.trim() ? Math.round(parseFloat(budgetRs) * 100) : undefined;
        try {
            setIsSubmitting(true);
            await createItemRequest({
                itemName: itemName.trim(),
                category: category.trim().toLowerCase(),
                purpose: purpose.trim() || undefined,
                neededFrom: neededDate.toISOString(),
                durationValue: dur,
                durationType,
                budgetPaise,
            });
            queryClient.invalidateQueries({ queryKey: ['item-requests-society'] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-mine'] });
            if (Platform.OS === 'web') {
                router.replace('/(app)/rentals/requests');
            } else {
                Alert.alert(t('Request Sent!'), t('Your item request has been posted to the society. Neighbours will be notified and can respond with offers.'), [
                    { text: t('View Requests'), onPress: () => router.replace('/(app)/rentals/requests') },
                ]);
            }
        }
        catch (err) {
            const { message } = extractApiError(err, t('Failed to submit request'));
            setFormError(message);
        }
        finally {
            setIsSubmitting(false);
        }
    };

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <Text style={styles.heroEyebrow}>{t('COMMUNITY WANTED BOARD')}</Text>
              <Text variant="headlineSmall" style={styles.heroTitle}>{t('Request an Item')}</Text>
              <Text style={styles.heroSub}>
                {t('Describe what you need. Society neighbours will be notified and can offer to lend it to you.')}
              </Text>
            </View>

            <View style={styles.card}>
              <View style={styles.stepHeader}>
                <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>1</Text></View>
                <Text variant="titleMedium" style={styles.sectionHeader}>{t('What do you need?')}</Text>
              </View>

              <Text style={styles.fieldLabel}>{t('Popular Items')}</Text>
              <View style={styles.pillRow}>
                {POPULAR_REQUESTS.map((req) => (
                  <TouchableOpacity
                    key={req.name}
                    style={styles.pill}
                    onPress={() => {
                        setItemName(req.name);
                        setCategory(req.cat);
                    }}
                  >
                    <Text style={styles.pillText}>{t(req.name)}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                label={t('Item Name *')}
                value={itemName}
                onChangeText={setItemName}
                placeholder={t('e.g. Telescopic Ladder 12ft')}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#16A34A"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>{t('Category *')}</Text>
              <View style={styles.pillRow}>
                {QUICK_CATEGORIES.map((cat) => {
                    const active = category.toUpperCase() === cat.key;
                    return (
                      <TouchableOpacity
                        key={cat.key}
                        style={[styles.pill, active && styles.pillActive]}
                        onPress={() => setCategory(active ? '' : cat.key)}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>{t(cat.label)}</Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              <TextInput
                label={t('Custom Category (if not above)')}
                value={category}
                onChangeText={setCategory}
                placeholder={t('e.g. projector, tent, embroidery frame')}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#16A34A"
                style={styles.input}
              />

              <TextInput
                label={t('What is it for? (optional)')}
                value={purpose}
                onChangeText={setPurpose}
                placeholder={t('e.g. Painting living room ceiling this weekend')}
                multiline
                numberOfLines={2}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#16A34A"
                style={styles.input}
              />
            </View>

            <View style={styles.card}>
              <View style={styles.stepHeader}>
                <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>2</Text></View>
                <Text variant="titleMedium" style={styles.sectionHeader}>{t('When & How Long?')}</Text>
              </View>

              <Text style={styles.fieldLabel}>{t('Quick Start Time')}</Text>
              <View style={styles.pillRow}>
                {[
                  { key: '1H', label: t('In 1 Hour') },
                  { key: '6PM', label: t('Today 6 PM') },
                  { key: 'TOM_9AM', label: t('Tomorrow 9 AM') },
                  { key: 'TOM_5PM', label: t('Tomorrow 5 PM') },
                ].map((p) => {
                    const target = getStartPreset(p.key);
                    const active = neededFrom === target;
                    return (
                      <TouchableOpacity
                        key={p.key}
                        style={[styles.pill, active && styles.pillActive]}
                        onPress={() => setNeededFrom(target)}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>{p.label}</Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              <TextInput
                label={t('Needed From (Date & Time) *')}
                value={neededFrom}
                onChangeText={setNeededFrom}
                placeholder={t('2026-12-16T10:00')}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#16A34A"
                style={styles.input}
              />
              <Text style={styles.helperNote}>{t('Format: YYYY-MM-DDTHH:MM (24-hour)')}</Text>

              <View style={styles.row}>
                <TextInput
                  label={t('Duration *')}
                  value={durationValue}
                  onChangeText={(v) => setDurationValue(v.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#16A34A"
                  style={[styles.input, styles.half]}
                />
                <View style={[styles.half, styles.unitSwitch]}>
                  {[
                    { value: 'HOURS', label: t('Hours') },
                    { value: 'DAYS', label: t('Days') },
                  ].map((opt) => {
                      const active = durationType === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          style={[styles.unitOption, active && styles.unitOptionActive]}
                          onPress={() => setDurationType(opt.value)}
                        >
                          <Text style={[styles.unitOptionText, active && styles.unitOptionTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                  })}
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.stepHeader}>
                <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>3</Text></View>
                <Text variant="titleMedium" style={styles.sectionHeader}>{t('Budget (optional)')}</Text>
              </View>

              <View style={styles.pillRow}>
                {[
                  { val: '0', label: t('Free / Goodwill') },
                  { val: '100', label: '₹100' },
                  { val: '200', label: '₹200' },
                  { val: '500', label: '₹500' },
                ].map((b) => {
                    const active = budgetRs === b.val;
                    return (
                      <TouchableOpacity
                        key={b.val}
                        style={[styles.pill, active && styles.pillActive]}
                        onPress={() => setBudgetRs(active ? '' : b.val)}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>{b.label}</Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              <TextInput
                label={t('Max Willing to Pay (₹)')}
                value={budgetRs}
                onChangeText={(v) => setBudgetRs(v.replace(/[^0-9.]/g, ''))}
                placeholder={t('e.g. 200')}
                keyboardType="numeric"
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#16A34A"
                style={styles.input}
              />
              <Text style={styles.helperNote}>
                {t('Lenders see this as a guide. The actual agreed price comes from their offer.')}
              </Text>
            </View>

            {!!formError && (
              <View style={styles.errorBanner}>
                <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            )}

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={isSubmitting}
              style={[styles.submitBtn, isSubmitting && { opacity: 0.7 }]}
              onPress={handleSubmit}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF"/>
              ) : (
                <>
                  <MaterialCommunityIcons name="send-outline" size={18} color="#FFFFFF"/>
                  <Text style={styles.submitBtnText}>{t('Post Request to Society')}</Text>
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
    heroCard: { backgroundColor: '#15803D', borderRadius: 18, padding: 18, gap: 4 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BBF7D0', letterSpacing: 0.6 },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    heroSub: { color: '#DCFCE7', fontSize: 13, marginTop: 2 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepBadge: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: '#16A34A',
        justifyContent: 'center',
        alignItems: 'center',
    },
    stepBadgeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    sectionHeader: { fontWeight: '800', color: '#0F172A' },
    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 2 },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pill: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    pillActive: { backgroundColor: '#DCFCE7', borderColor: '#16A34A' },
    pillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    pillTextActive: { color: '#15803D' },
    input: { backgroundColor: '#FFFFFF' },
    helperNote: { fontSize: 11, color: '#64748B', marginTop: -4 },
    row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
    half: { flex: 1 },
    unitSwitch: {
        flexDirection: 'row',
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        padding: 4,
        gap: 6,
        marginTop: 6,
    },
    unitOption: {
        flex: 1,
        paddingVertical: 11,
        borderRadius: 9,
        alignItems: 'center',
    },
    unitOptionActive: { backgroundColor: '#16A34A' },
    unitOptionText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    unitOptionTextActive: { color: '#FFFFFF' },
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
    errorText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#DC2626' },
    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#16A34A',
        paddingVertical: 15,
        borderRadius: 12,
    },
    submitBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
