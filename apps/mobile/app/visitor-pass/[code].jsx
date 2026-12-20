import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { getVisitorPassByCode } from '../../src/services/society-help';
import { QrCodeDisplay } from '../../src/components/QrCodeDisplay';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime, translateIfKnown, translateServerMessage } from '../../src/i18n';
import TranslatedText from '../../src/components/TranslatedText';
export default function PublicVisitorPassScreen() {
    const { t } = useTranslation();
    const { code } = useLocalSearchParams();
    const [pass, setPass] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    useEffect(() => {
        if (code) {
            getVisitorPassByCode(code)
                .then((res) => setPass(res.data))
                .catch((err) => setError(err.response?.data?.error || 'PASS_NOT_FOUND'))
                .finally(() => setLoading(false));
        }
    }, [code]);
    if (loading) {
        return (<View style={styles.center}>
        <ActivityIndicator size="large" color="#1E3A8A"/>
        <Text style={styles.loadingText}>{t('Loading Visitor Pass...')}</Text>
      </View>);
    }
    if (error || !pass) {
        const displayError = error && error !== 'PASS_NOT_FOUND'
            ? translateServerMessage(error, 'Pass not found or link expired.')
            : t('Pass not found or link expired.');
        return (<View style={styles.center}>
        <MaterialCommunityIcons name="alert-circle-outline" size={56} color="#DC2626"/>
        <Text style={styles.errorTitle}>{t('Invalid or Expired Pass')}</Text>
        <Text style={styles.errorDesc}>{error ? displayError : t('This pass could not be retrieved.')}</Text>
      </View>);
    }
    const validUntil = pass.validUntil ?? pass.valid_until;
    const isExpired = validUntil ? new Date(validUntil) < new Date() : false;
    const isValid = pass.status === 'ACTIVE' && !isExpired;
    const passType = pass.passType ?? pass.pass_type ?? 'VISITOR';
    const expectedPeople = pass.expectedPeople ?? pass.expected_people ?? 1;
    const passCode = pass.passCode ?? pass.pass_code ?? code;
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.societyName}>{t('OneSociety Gate Pass')}</Text>
        <Text style={styles.headerSub}>{t('Authorized Visitor Digital Access')}</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.badgeRow}>
          <View style={[styles.badge, isValid ? styles.badgeValid : styles.badgeInvalid]}>
            <Text style={[styles.badgeText, isValid ? { color: '#15803D' } : { color: '#991B1B' }]}>
              {isValid ? t('VALID PASS') : pass.status === 'REVOKED' ? t('REVOKED') : t('EXPIRED')}
            </Text>
          </View>
          <Text style={styles.passType}>{translateIfKnown(`passType.${passType}`, String(passType).replace(/_/g, ' '))}</Text>
        </View>

        <TranslatedText style={styles.visitorName}>{pass.visitorName ?? pass.visitor_name ?? pass.ownerName ?? pass.owner_name}</TranslatedText>
        <Text style={styles.visitingFlat}>{t('Visiting Flat {{flatCode}}', { flatCode: pass.flatCode ?? pass.flat_code ?? '' })}</Text>

        <QrCodeDisplay code={passCode} size={200} sublabel={t('Show this QR code or code text to the security guard at the gate')}/>

        <View style={styles.detailsTable}>
          <View style={styles.tableRow}>
            <Text style={styles.tableLabel}>{t('Purpose')}</Text>
            {pass.purpose ? (
              <TranslatedText style={styles.tableVal}>{pass.purpose}</TranslatedText>
            ) : (
              <Text style={styles.tableVal}>{t('Visit')}</Text>
            )}
          </View>
          <View style={styles.tableRow}>
            <Text style={styles.tableLabel}>{t('People Allowed')}</Text>
            <Text style={styles.tableVal}>{t('{{count}} Person(s)', { count: expectedPeople })}</Text>
          </View>
          <View style={styles.tableRow}>
            <Text style={styles.tableLabel}>{t('Valid Till')}</Text>
            <Text style={styles.tableVal}>
              {validUntil ? formatLocaleDateTime(validUntil) : '-'}
            </Text>
          </View>
        </View>

        <View style={styles.instructionBox}>
          <MaterialCommunityIcons name="information-outline" size={18} color="#1E3A8A"/>
          <Text style={styles.instructionText}>
            {t('The security guard will scan this pass and log entry into the society. Entry is only permitted during valid hours.')}
          </Text>
        </View>
      </View>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
    loadingText: { marginTop: 12, fontSize: 14, color: '#64748B' },
    errorTitle: { fontSize: 18, fontWeight: '800', color: '#1E293B', marginTop: 12 },
    errorDesc: { fontSize: 13, color: '#64748B', marginTop: 4, textAlign: 'center' },
    header: { alignItems: 'center', marginVertical: 12 },
    societyName: { fontSize: 22, fontWeight: '900', color: '#1E3A8A' },
    headerSub: { fontSize: 13, color: '#64748B', marginTop: 2 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        elevation: 3,
    },
    badgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
    badgeValid: { backgroundColor: '#DCFCE7' },
    badgeInvalid: { backgroundColor: '#FEE2E2' },
    badgeText: { fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
    passType: { fontSize: 12, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
    visitorName: { fontSize: 22, fontWeight: '800', color: '#0F172A', marginTop: 12 },
    visitingFlat: { fontSize: 15, fontWeight: '700', color: '#1E40AF', marginTop: 2 },
    detailsTable: { marginTop: 16, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
    tableRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    tableLabel: { fontSize: 13, color: '#64748B' },
    tableVal: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
    instructionBox: {
        flexDirection: 'row',
        backgroundColor: '#EFF6FF',
        borderRadius: 12,
        padding: 12,
        marginTop: 16,
        gap: 8,
    },
    instructionText: { fontSize: 12, color: '#1E40AF', flex: 1, lineHeight: 16 },
});
