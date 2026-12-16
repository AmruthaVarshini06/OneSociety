import React, { useState, useEffect } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity, Platform } from 'react-native';
import { Text, TextInput, HelperText, IconButton, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { submitOffer, getMyOffer } from '../../../../src/services/offers';
import { getGroupOrder } from '../../../../src/services/group-orders';

function emptyTier() {
    return { minQuantity: '', pricePerUnit: '' };
}

function validateTierRows(rows, unit, t) {
    const errors = [];
    if (rows.length === 0) {
        errors.push(t('Add at least one tier'));
        return errors;
    }
    let prevMin = 0;
    let prevPrice = Infinity;
    rows.forEach((r, i) => {
        const min = parseInt(r.minQuantity, 10);
        const price = parseFloat(r.pricePerUnit);
        if (!min || min <= 0)
            errors.push(t('Tier {{index}}: min quantity must be a positive integer', { index: i + 1 }));
        else if (min <= prevMin)
            errors.push(t('Tier {{index}}: min quantity must be greater than tier {{prev}}', { index: i + 1, prev: i }));
        if (!price || price <= 0)
            errors.push(t('Tier {{index}}: price must be positive', { index: i + 1 }));
        else if (price >= prevPrice)
            errors.push(t('Tier {{index}}: price must be lower than tier {{prev}} (bulk discount)', { index: i + 1, prev: i }));
        if (min > 0)
            prevMin = min;
        if (price > 0)
            prevPrice = price;
    });
    return errors;
}

export default function SubmitOfferScreen() {
    const { t } = useTranslation();
    const { orderId } = useLocalSearchParams();
    const queryClient = useQueryClient();
    const [tiers, setTiers] = useState([emptyTier()]);
    const [deliveryDays, setDeliveryDays] = useState('7');
    const [note, setNote] = useState('');
    const [tierErrors, setTierErrors] = useState([]);
    const [deliveryError, setDeliveryError] = useState('');

    const { data: orderData } = useQuery({
        queryKey: ['group-order', orderId],
        queryFn: () => getGroupOrder(orderId),
        enabled: !!orderId,
    });

    const { data: myOfferData, isLoading: loadingMyOffer } = useQuery({
        queryKey: ['my-offer', orderId],
        queryFn: () => getMyOffer(orderId),
        enabled: !!orderId,
    });

    useEffect(() => {
        if (myOfferData?.offer) {
            const o = myOfferData.offer;
            setTiers(o.tiers.map((tier) => ({
                minQuantity: String(tier.minQuantity),
                pricePerUnit: (tier.pricePerUnit / 100).toFixed(2),
            })));
            setDeliveryDays(String(o.deliveryDays));
            setNote(o.note ?? '');
        }
    }, [myOfferData]);

    const mutation = useMutation({
        mutationFn: () => {
            const tierPayload = tiers.map((tier) => ({
                minQuantity: parseInt(tier.minQuantity, 10),
                pricePerUnit: Math.round(parseFloat(tier.pricePerUnit) * 100),
            }));
            return submitOffer(orderId, {
                tiers: tierPayload,
                deliveryDays: parseInt(deliveryDays, 10),
                note: note.trim() || undefined,
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['my-offer', orderId] });
            if (Platform.OS === 'web') {
                router.back();
            } else {
                Alert.alert(t('Done'), t('Your offer has been submitted.'), [
                    { text: t('OK'), onPress: () => router.back() },
                ]);
            }
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? t('Failed to submit offer.');
            Alert.alert(t('Error'), msg);
        },
    });

    const handleSubmit = () => {
        const errs = validateTierRows(tiers, orderData?.order?.unit ?? 'unit', t);
        const days = parseInt(deliveryDays, 10);
        let dErr = '';
        if (!days || days < 1)
            dErr = t('At least 1 day');
        else if (days > 60)
            dErr = t('Maximum 60 days');
        setTierErrors(errs);
        setDeliveryError(dErr);
        if (errs.length > 0 || dErr)
            return;
        mutation.mutate();
    };

    const addTier = () => setTiers((p) => [...p, emptyTier()]);
    const removeTier = (i) => setTiers((p) => p.filter((_, idx) => idx !== i));
    const updateTier = (i, field, val) => setTiers((p) => p.map((tier, idx) => (idx === i ? { ...tier, [field]: val } : tier)));

    const unit = orderData?.order?.unit ?? 'unit';
    const hasExisting = !!myOfferData?.offer;

    if (loadingMyOffer) {
        return (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
          </View>
        );
    }

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <Text style={styles.heroEyebrow}>{t('SUPPLIER QUOTE')}</Text>
              <Text variant="headlineSmall" style={styles.heroTitle}>
                {hasExisting ? t('Update Offer') : t('Submit Offer')}
              </Text>
              {orderData?.order && (
                <Text style={styles.heroSub}>
                  {orderData.order.productName} • {t('Demand')}: {orderData.order.totalDemandedQuantity} {unit}
                </Text>
              )}
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('Wholesale Price Tiers')}</Text>
              <Text style={styles.hint}>
                {t('More units = lower price. Each tier applies when total demand reaches the minimum.')}
              </Text>

              {tiers.map((tier, i) => (
                <View key={i} style={styles.tierBox}>
                  <View style={styles.tierHeader}>
                    <Text style={styles.tierLabel}>{t('Tier {{index}}', { index: i + 1 })}</Text>
                    {tiers.length > 1 && (
                      <IconButton icon="close" size={16} onPress={() => removeTier(i)}/>
                    )}
                  </View>
                  <View style={styles.tierRow}>
                    <View style={styles.flex1}>
                      <TextInput
                        label={t('Min qty ({{unit}})', { unit })}
                        value={tier.minQuantity}
                        onChangeText={(v) => updateTier(i, 'minQuantity', v.replace(/[^0-9]/g, ''))}
                        mode="outlined"
                        outlineColor="#CBD5E1"
                        activeOutlineColor="#1D4ED8"
                        keyboardType="number-pad"
                        dense
                        style={styles.input}
                      />
                    </View>
                    <View style={[styles.flex1, styles.ml8]}>
                      <TextInput
                        label={t('Price / unit (₹)')}
                        value={tier.pricePerUnit}
                        onChangeText={(v) => updateTier(i, 'pricePerUnit', v.replace(/[^0-9.]/g, ''))}
                        mode="outlined"
                        outlineColor="#CBD5E1"
                        activeOutlineColor="#1D4ED8"
                        keyboardType="decimal-pad"
                        dense
                        style={styles.input}
                      />
                    </View>
                  </View>
                </View>
              ))}

              {tierErrors.length > 0 && (
                <View style={styles.errorBox}>
                  {tierErrors.map((e, i) => (
                    <Text key={i} style={styles.errorText}>{e}</Text>
                  ))}
                </View>
              )}

              <TouchableOpacity style={styles.addTierBtn} onPress={addTier}>
                <MaterialCommunityIcons name="plus" size={16} color="#1D4ED8"/>
                <Text style={styles.addTierText}>{t('Add Another Tier')}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('Delivery & Notes')}</Text>

              <TextInput
                label={t('Estimated delivery (days after confirmation)')}
                value={deliveryDays}
                onChangeText={(v) => {
                    setDeliveryDays(v.replace(/[^0-9]/g, ''));
                    setDeliveryError('');
                }}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                keyboardType="number-pad"
                error={!!deliveryError}
                style={styles.input}
              />
              {!!deliveryError && <HelperText type="error" visible>{deliveryError}</HelperText>}

              <TextInput
                label={t('Additional note for the society (optional)')}
                value={note}
                onChangeText={setNote}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                multiline
                numberOfLines={3}
                style={styles.input}
              />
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
                  <MaterialCommunityIcons name="send-check-outline" size={18} color="#FFFFFF"/>
                  <Text style={styles.submitBtnText}>
                    {hasExisting ? t('Update Offer') : t('Submit Offer')}
                  </Text>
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
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' },
    heroCard: { backgroundColor: '#1E40AF', borderRadius: 18, padding: 18, gap: 4 },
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
    hint: { color: '#64748B', fontSize: 12, lineHeight: 17 },
    tierBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    tierHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    tierLabel: { fontSize: 12, fontWeight: '800', color: '#1D4ED8' },
    tierRow: { flexDirection: 'row' },
    flex1: { flex: 1 },
    ml8: { marginLeft: 8 },
    input: { backgroundColor: '#FFFFFF' },
    addTierBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingVertical: 10,
        borderRadius: 10,
    },
    addTierText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
    errorBox: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', padding: 10, borderRadius: 10, gap: 3 },
    errorText: { color: '#DC2626', fontSize: 12, fontWeight: '600' },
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
