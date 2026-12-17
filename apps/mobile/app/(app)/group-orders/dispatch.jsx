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

export default function DispatchOrderScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const tomorrowStr = new Date(Date.now() + 86400_000).toISOString();
    const [deliveryDate, setDeliveryDate] = useState(tomorrowStr);
    const [deliveryType, setDeliveryType] = useState('SOCIETY_GATE');
    const [storageLocation, setStorageLocation] = useState('Society Gate Storage');
    const [packagesDeclared, setPackagesDeclared] = useState('10');

    const { data: orderData, isLoading, isError } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const order = orderData?.order;

    const dispatchMutation = useMutation({
        mutationFn: () => dispatchOrder(id, {
            promisedDeliveryDate: deliveryDate,
            deliveryType,
            storageLocation,
            totalPackagesDeclared: parseInt(packagesDeclared, 10) || 1,
        }),
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            queryClient.invalidateQueries({ queryKey: ['delivery-manifest', id] });
            if (Platform.OS === 'web') {
                router.back();
            } else {
                Alert.alert(t('Order Dispatched!'), t('Manifest created and {{count}} flat delivery passes generated.', { count: data.passesCreated }), [{ text: t('OK'), onPress: () => router.back() }]);
            }
        },
        onError: (err) => {
            const msg = err?.response?.data?.message ?? err.message ?? t('Failed to dispatch order');
            Alert.alert(t('Dispatch Error'), msg);
        },
    });

    if (isLoading) {
        return (
          <SafeAreaView style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
            <Text style={styles.subtext}>{t('Loading order details...')}</Text>
          </SafeAreaView>
        );
    }

    if (isError || !order) {
        return (
          <SafeAreaView style={styles.center}>
            <Text style={styles.errorText}>{t('Failed to load order details.')}</Text>
          </SafeAreaView>
        );
    }

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <Text style={styles.heroEyebrow}>{t('BULK DISPATCH & MANIFEST')}</Text>
              <Text variant="headlineSmall" style={styles.heroTitle}>{order.productName}</Text>
              <Text style={styles.heroSub}>
                {t('Confirm delivery details to generate the society gate manifest and resident QR passes.')}
              </Text>
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('Delivery Configuration')}</Text>

              <TextInput
                label={t('Promised Delivery Date (ISO)')}
                value={deliveryDate}
                onChangeText={setDeliveryDate}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>{t('Delivery Type')}</Text>
              <View style={styles.typeRow}>
                {[
                  { key: 'SOCIETY_GATE', label: 'Society Gate Handover', icon: 'gate' },
                  { key: 'DOOR_TO_DOOR', label: 'Door-to-Door Delivery', icon: 'home-outline' },
                ].map((opt) => {
                    const active = deliveryType === opt.key;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        style={[styles.typeOption, active && styles.typeOptionActive]}
                        onPress={() => setDeliveryType(opt.key)}
                      >
                        <MaterialCommunityIcons name={opt.icon} size={18} color={active ? '#FFFFFF' : '#475569'}/>
                        <Text style={[styles.typeOptionText, active && styles.typeOptionTextActive]}>
                          {t(opt.label)}
                        </Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              <TextInput
                label={t('Storage Location at Gate')}
                value={storageLocation}
                onChangeText={setStorageLocation}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                style={styles.input}
                placeholder={t('e.g. Society Gate Storage / Rack B')}
              />

              <TextInput
                label={t('Total Packages Declared')}
                value={packagesDeclared}
                onChangeText={setPackagesDeclared}
                keyboardType="number-pad"
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                style={styles.input}
              />

              <TouchableOpacity
                activeOpacity={0.85}
                disabled={dispatchMutation.isPending}
                style={[styles.dispatchBtn, dispatchMutation.isPending && { opacity: 0.7 }]}
                onPress={() => dispatchMutation.mutate()}
              >
                {dispatchMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF"/>
                ) : (
                  <>
                    <MaterialCommunityIcons name="truck-fast-outline" size={18} color="#FFFFFF"/>
                    <Text style={styles.dispatchBtnText}>{t('Confirm Dispatch & Generate Manifest')}</Text>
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
        gap: 12,
    },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
    typeRow: { flexDirection: 'row', gap: 10 },
    typeOption: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 11,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    typeOptionActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
    typeOptionText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    typeOptionTextActive: { color: '#FFFFFF' },
    input: { backgroundColor: '#FFFFFF' },
    subtext: { color: '#64748B', fontSize: 13 },
    errorText: { color: '#DC2626', fontSize: 15, fontWeight: '700' },
    dispatchBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#16A34A',
        paddingVertical: 14,
        borderRadius: 12,
        marginTop: 4,
    },
    dispatchBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
