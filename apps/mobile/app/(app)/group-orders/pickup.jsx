import React from 'react';
import { View, ScrollView, StyleSheet, Alert } from 'react-native';
import { Text, Button, Card, Chip, ActivityIndicator, Divider, } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getMyDeliveryPass, verifyDeliveryQr } from '../../../src/services/delivery';
import { formatLocaleDateTime, translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';
export default function ResidentPickupScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const { data, isLoading, isError, refetch, } = useQuery({
        queryKey: ['my-delivery-pass', id],
        queryFn: () => getMyDeliveryPass(id),
        enabled: !!id,
    });
    const pass = data?.pass;
    const verifyMutation = useMutation({
        mutationFn: (token) => verifyDeliveryQr(id, token),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['my-delivery-pass', id] });
            queryClient.invalidateQueries({ queryKey: ['group-order', id] });
            Alert.alert(t('Delivery Confirmed!'), t('Your package delivery has been verified successfully.'));
        },
        onError: (err) => {
            const msg = err.response?.data?.message ?? err.message ?? t('Verification failed');
            Alert.alert(t('Verification Error'), msg);
        },
    });
    if (isLoading) {
        return (<SafeAreaView style={styles.center}>
        <ActivityIndicator size="large"/>
        <Text style={styles.subtext}>{t('Loading delivery pass...')}</Text>
      </SafeAreaView>);
    }
    if (isError || !pass) {
        return (<SafeAreaView style={styles.center}>
        <Text style={styles.title}>{t('No Delivery Pass Found')}</Text>
        <Text style={[styles.subtext, { textAlign: 'center', marginTop: 8 }]}>
          {t('Your delivery pass will be generated once the supplier dispatches the order.')}
        </Text>
        <Button mode="outlined" onPress={() => router.back()} style={{ marginTop: 24 }}>
          {t('Go Back')}
        </Button>
      </SafeAreaView>);
    }
    const isDelivered = pass.status === 'DELIVERED';
    const isAtGate = pass.status === 'AT_GATE';
    return (<SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.card}>
          <Card.Content>
            <View style={styles.headerRow}>
              <Text variant="titleMedium" style={styles.title}>
                {t('Delivery Pass — {{flatLabel}}', { flatLabel: pass.flatLabel ?? t('My Flat') })}
              </Text>
              <Chip style={{
            backgroundColor: isDelivered ? '#E8F5E9' : isAtGate ? '#E1F5FE' : '#FFF9C4',
        }} textStyle={{
            color: isDelivered ? '#2E7D32' : isAtGate ? '#0277BD' : '#F57F17',
            fontWeight: 'bold',
        }}>
                {translateIfKnown(`groupOrders.status.${pass.status}`, pass.status)}
              </Chip>
            </View>

            <Divider style={styles.divider}/>

            <View style={styles.row}>
              <Text style={styles.label}>{t('Storage Location:')}</Text>
              <TranslatedText style={styles.value}>{pass.storageLocation}</TranslatedText>
            </View>

            <View style={styles.row}>
              <Text style={styles.label}>{t('Delivery Type:')}</Text>
              <Text style={styles.value}>
                {pass.deliveryType === 'SOCIETY_GATE' ? t('Gate Pickup') : t('Door-to-Door')}
              </Text>
            </View>

            <Divider style={styles.divider}/>

            <Text variant="titleSmall" style={{ fontWeight: 'bold', marginBottom: 8 }}>
              {t('Package Items Checklist:')}
            </Text>
            {pass.items.map((item, idx) => (<View key={idx} style={styles.itemRow}>
                <Text style={styles.itemBullet}>✓</Text>
                <Text style={styles.itemName}>
                  <TranslatedText style={styles.itemName}>{item.productName}</TranslatedText> — {item.quantity} {translateIfKnown(`unit.${item.unit}`, item.unit)}
                </Text>
              </View>))}
          </Card.Content>
        </Card>

        {isDelivered && (<Card style={[styles.card, { backgroundColor: '#F1F8E9' }]}>
            <Card.Content>
              <Text variant="titleMedium" style={{ color: '#2E7D32', fontWeight: 'bold' }}>
                {t('✓ Delivery Successfully Verified')}
              </Text>
              <Text style={[styles.subtext, { marginTop: 6 }]}>
                {t('Verified via {{method}} on {{date}}.', {
                    method: pass.verificationMethod ?? t('QR scan'),
                    date: pass.deliveredAt ? formatLocaleDateTime(pass.deliveredAt) : t('today'),
                })}
              </Text>
              <Text style={[styles.subtext, { marginTop: 6 }]}>
                {t('You have 24 hours to report any item quality or quantity issues before escrow is settled.')}
              </Text>
            </Card.Content>
          </Card>)}

        {!isDelivered && (<Card style={styles.card}>
            <Card.Content>
              <Text variant="titleSmall" style={{ fontWeight: 'bold', marginBottom: 4 }}>
                {t('Gate Pickup Verification')}
              </Text>
              <Text style={styles.subtext}>
                {t("Visit the society gate and scan the QR pass on the watchman's device, or show this pass for scan verification.")}
              </Text>

              <View style={styles.tokenBox}>
                <Text style={styles.tokenLabel}>{t('Secure Single-Use QR Token:')}</Text>
                <Text style={styles.tokenText} numberOfLines={2}>
                  {pass.qrToken}
                </Text>
              </View>

              <Button mode="contained" style={styles.verifyBtn} loading={verifyMutation.isPending} onPress={() => verifyMutation.mutate(pass.qrToken)}>
                {t('Simulate QR Scan Verification')}
              </Button>
            </Card.Content>
          </Card>)}
      </ScrollView>
    </SafeAreaView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    card: { marginBottom: 16, backgroundColor: '#FFFFFF' },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { fontWeight: 'bold', flex: 1 },
    divider: { marginVertical: 12 },
    row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
    label: { color: '#666666' },
    value: { fontWeight: '600' },
    itemRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 4 },
    itemBullet: { color: '#2E7D32', fontWeight: 'bold', marginRight: 8 },
    itemName: { fontSize: 14, fontWeight: '500' },
    subtext: { color: '#555555', fontSize: 13, lineHeight: 18 },
    tokenBox: {
        backgroundColor: '#F5F5F5',
        padding: 10,
        borderRadius: 6,
        marginVertical: 12,
    },
    tokenLabel: { fontSize: 11, color: '#757575', marginBottom: 4 },
    tokenText: { fontSize: 11, fontFamily: 'monospace', color: '#333333' },
    verifyBtn: { backgroundColor: '#1565C0', marginTop: 4 },
});
