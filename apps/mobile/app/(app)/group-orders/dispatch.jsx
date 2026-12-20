import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity, Platform } from 'react-native';
import { Text, TextInput, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getGroupOrder } from '../../../src/services/group-orders';
import { dispatchOrder } from '../../../src/services/delivery';
import { translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';

function formatLocalDateInput(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export default function DispatchOrderScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();

    const tomorrow = new Date(Date.now() + 86400_000);
    const [dateStr, setDateStr] = useState(() => formatLocalDateInput(tomorrow));
    const [timeStr, setTimeStr] = useState('10:00');
    const [deliveryType, setDeliveryType] = useState('SOCIETY_GATE');
    const [storageLocation, setStorageLocation] = useState('Society Gate Storage');
    const [packagesDeclared, setPackagesDeclared] = useState('10');
    const [errorText, setErrorText] = useState('');

    const { data: orderData, isLoading, isError } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const order = orderData?.order;

    const applyPreset = (daysOffset, time) => {
        const d = new Date(Date.now() + daysOffset * 86400_000);
        setDateStr(formatLocalDateInput(d));
        setTimeStr(time);
    };

    const buildIsoDate = () => {
        const parsed = new Date(`${dateStr.trim()}T${timeStr.trim() || '10:00'}:00`);
        if (Number.isNaN(parsed.getTime())) {
            return new Date(Date.now() + 86400_000).toISOString();
        }
        return parsed.toISOString();
    };

    const dispatchMutation = useMutation({
        mutationFn: () => {
            setErrorText('');
            return dispatchOrder(id, {
                promisedDeliveryDate: buildIsoDate(),
                deliveryType,
                storageLocation: deliveryType === 'SOCIETY_GATE' ? storageLocation.trim() : 'Doorstep Delivery',
                totalPackagesDeclared: parseInt(packagesDeclared, 10) || 1,
            });
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['delivery-manifest', id] });
            if (Platform.OS === 'web') {
                router.back();
            } else {
                Alert.alert(
                    t('Order Dispatched!'),
                    `${t('Manifest created and')} ${data.passesCreated} ${t('flat delivery passes generated.')}`,
                    [{ text: t('OK'), onPress: () => router.back() }]
                );
            }
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? err.message ?? t('Failed to dispatch order');
            setErrorText(msg);
            Alert.alert(t('Dispatch Error'), msg);
        },
    });

    if (isLoading) {
        return (
            <SafeAreaView style={styles.center}>
                <ActivityIndicator size="large" color="#1E3A8A" />
                <Text style={styles.subtext}>{t('Loading order details...')}</Text>
            </SafeAreaView>
        );
    }

    if (isError || !order) {
        return (
            <SafeAreaView style={styles.center}>
                <MaterialCommunityIcons name="alert-circle-outline" size={38} color="#DC2626" />
                <Text style={styles.errorTitle}>{t('Failed to load order details.')}</Text>
            </SafeAreaView>
        );
    }

    const unitLabel = translateIfKnown(`unit.${order.unit}`, order.unit);
    const statusLabel = translateIfKnown(`groupOrders.status.${order.status}`, order.status);

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.scroll}>
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <Text style={styles.heroEyebrow}>{t('BULK DISPATCH & MANIFEST')}</Text>
                        <TranslatedText style={styles.heroTitle}>{order.productName}</TranslatedText>
                        <Text style={styles.heroSub}>
                            {t('Confirm delivery schedule and package count to generate the society gate manifest and resident QR passes.')}
                        </Text>

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{statusLabel}</Text>
                                <Text style={styles.kpiLbl}>{t('Order Status')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{order.totalDemandedQuantity || 0} {unitLabel}</Text>
                                <Text style={styles.kpiLbl}>{t('Pooled Quantity')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{order.minimumQuantity || 1} {unitLabel}</Text>
                                <Text style={styles.kpiLbl}>{t('Minimum Target')}</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <View style={[styles.iconCircle, { backgroundColor: '#EFF6FF' }]}>
                                <MaterialCommunityIcons name="calendar-clock" size={21} color="#1E3A8A" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.sectionTitle}>{t('1. Delivery Schedule')}</Text>
                                <Text style={styles.sectionSub}>{t('Choose a quick preset or set exact date and time')}</Text>
                            </View>
                        </View>

                        <View style={styles.presetRow}>
                            {[
                                { label: t('Today Evening (6 PM)'), days: 0, time: '18:00' },
                                { label: t('Tomorrow Morning (10 AM)'), days: 1, time: '10:00' },
                                { label: t('Tomorrow Evening (6 PM)'), days: 1, time: '18:00' },
                            ].map((p) => (
                                <TouchableOpacity
                                    key={p.label}
                                    style={styles.presetPill}
                                    activeOpacity={0.85}
                                    onPress={() => applyPreset(p.days, p.time)}
                                >
                                    <Text style={styles.presetText}>{p.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={styles.twoColRow}>
                            <TextInput
                                label={t('Delivery Date (YYYY-MM-DD)')}
                                value={dateStr}
                                onChangeText={setDateStr}
                                mode="outlined"
                                outlineStyle={styles.inputOutline}
                                style={[styles.input, styles.halfField]}
                                placeholder="2026-12-19"
                            />
                            <TextInput
                                label={t('Delivery Time (HH:MM)')}
                                value={timeStr}
                                onChangeText={setTimeStr}
                                mode="outlined"
                                outlineStyle={styles.inputOutline}
                                style={[styles.input, styles.halfField]}
                                placeholder="10:00"
                            />
                        </View>
                    </View>

                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <View style={[styles.iconCircle, { backgroundColor: '#DCFCE7' }]}>
                                <MaterialCommunityIcons name="truck-delivery-outline" size={21} color="#15803D" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.sectionTitle}>{t('2. Handover & Package Details')}</Text>
                                <Text style={styles.sectionSub}>{t('Select how packages will be handed over at the society')}</Text>
                            </View>
                        </View>

                        <View style={styles.typeRow}>
                            {[
                                {
                                    key: 'SOCIETY_GATE',
                                    label: t('Society Gate Handover'),
                                    desc: t('Guard verifies bulk manifest at gate storage'),
                                    icon: 'gate',
                                },
                                {
                                    key: 'DOOR_TO_DOOR',
                                    label: t('Door-to-Door Delivery'),
                                    desc: t('Deliver directly to each flat doorstep'),
                                    icon: 'home-outline',
                                },
                            ].map((opt) => {
                                const active = deliveryType === opt.key;
                                return (
                                    <TouchableOpacity
                                        key={opt.key}
                                        style={[styles.typeOption, active && styles.typeOptionActive]}
                                        activeOpacity={0.85}
                                        onPress={() => setDeliveryType(opt.key)}
                                    >
                                        <MaterialCommunityIcons
                                            name={opt.icon}
                                            size={22}
                                            color={active ? '#FFFFFF' : '#1E3A8A'}
                                        />
                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.typeOptionText, active && styles.typeOptionTextActive]}>
                                                {opt.label}
                                            </Text>
                                            <Text style={[styles.typeOptionDesc, active && { color: '#DBEAFE' }]}>
                                                {opt.desc}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={styles.twoColRow}>
                            {deliveryType === 'SOCIETY_GATE' ? (
                                <TextInput
                                    label={t('Storage Location at Gate')}
                                    value={storageLocation}
                                    onChangeText={setStorageLocation}
                                    mode="outlined"
                                    outlineStyle={styles.inputOutline}
                                    style={[styles.input, styles.halfField]}
                                    placeholder={t('e.g. Society Gate Storage / Rack B')}
                                />
                            ) : null}

                            <TextInput
                                label={t('Total Packages Declared')}
                                value={packagesDeclared}
                                onChangeText={setPackagesDeclared}
                                keyboardType="number-pad"
                                mode="outlined"
                                outlineStyle={styles.inputOutline}
                                style={[styles.input, styles.halfField]}
                            />
                        </View>

                        {errorText ? (
                            <View style={styles.errorBanner}>
                                <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B91C1C" />
                                <Text style={styles.errorBannerText}>{errorText}</Text>
                            </View>
                        ) : null}

                        <TouchableOpacity
                            activeOpacity={0.85}
                            disabled={dispatchMutation.isPending}
                            style={[styles.dispatchBtn, dispatchMutation.isPending && { opacity: 0.7 }]}
                            onPress={() => dispatchMutation.mutate()}
                        >
                            {dispatchMutation.isPending ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                                <>
                                    <MaterialCommunityIcons name="truck-fast-outline" size={19} color="#FFFFFF" />
                                    <Text style={styles.dispatchBtnText}>
                                        {t('Confirm Dispatch & Generate Manifest')}
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>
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
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F1F5F9', gap: 10 },
    heroCard: { backgroundColor: '#1E3A8A', borderRadius: 20, padding: 20, gap: 10 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1.1 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { color: '#DBEAFE', fontSize: 13, lineHeight: 19 },
    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
    kpiTile: {
        flex: 1,
        minWidth: 140,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    kpiVal: { fontSize: 16, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11, fontWeight: '700', color: '#DBEAFE', marginTop: 2 },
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
    presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    presetPill: {
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
    },
    presetText: { fontSize: 12, fontWeight: '700', color: '#1E40AF' },
    twoColRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    halfField: { flex: 1, minWidth: 220 },
    input: { backgroundColor: '#F8FAFC', fontSize: 14 },
    inputOutline: { borderRadius: 12, borderColor: '#CBD5E1' },
    typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    typeOption: {
        flex: 1,
        minWidth: 240,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderRadius: 14,
        backgroundColor: '#F8FAFC',
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
    },
    typeOptionActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    typeOptionText: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    typeOptionTextActive: { color: '#FFFFFF' },
    typeOptionDesc: { fontSize: 12, color: '#64748B', marginTop: 2 },
    subtext: { color: '#64748B', fontSize: 13 },
    errorTitle: { color: '#DC2626', fontSize: 15, fontWeight: '700' },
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
    dispatchBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#15803D',
        paddingVertical: 14,
        borderRadius: 12,
        marginTop: 4,
    },
    dispatchBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14.5 },
});
