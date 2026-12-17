import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Image } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getGuardSalaryRecords } from '../../../src/services/society-help';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber } from '../../../src/i18n/index';

const SAMPLE_SALARY_RECORDS = [
    {
        _id: 'sample-salary-2026-10',
        payrollMonth: '2026-10',
        amountPaise: 2600000,
        status: 'CREDITED',
        paymentMode: 'BANK_TRANSFER',
        date: '2026-10-31T00:00:00.000Z',
        description: 'Sample monthly watchman salary credit (Ref: NEFT-SAMPLE-202610)',
        proofPhotos: [],
        isSample: true,
    },
    {
        _id: 'sample-salary-2026-09',
        payrollMonth: '2026-09',
        amountPaise: 2600000,
        status: 'CREDITED',
        paymentMode: 'BANK_TRANSFER',
        date: '2026-09-30T00:00:00.000Z',
        description: 'Sample monthly watchman salary credit (Ref: NEFT-SAMPLE-202609)',
        proofPhotos: [],
        isSample: true,
    },
];

export default function GuardSalaryScreen() {
    const { t, i18n } = useTranslation();
    const translateKnown = (val) => (val && i18n.exists(val) ? t(val) : val);
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const loadData = async () => {
        try {
            const res = await getGuardSalaryRecords();
            setRecords(Array.isArray(res.data) ? res.data : []);
        }
        catch {
            setRecords((prev) => prev);
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(useCallback(() => {
        loadData();
    }, []));

    const listItems = [
        { _id: 'header-real', itemType: 'SECTION_HEADER', title: t('President Salary Disbursements') },
        ...(records.length > 0
            ? records.map((r) => ({ ...r, itemType: 'RECORD', isSample: false }))
            : [{ _id: 'empty-real', itemType: 'EMPTY_REAL' }]),
        { _id: 'header-sample', itemType: 'SECTION_HEADER', title: t('Sample Salary Preview'), isSampleHeader: true },
        ...SAMPLE_SALARY_RECORDS.map((s) => ({ ...s, itemType: 'RECORD' })),
    ];

    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>{t('My Salary Disbursements')}</Text>
          <Text style={styles.subtitle}>
            {t('Paid directly from Society Maintenance Funds by the Society President.')}
          </Text>
        </View>

        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color="#1E3A8A"/>
          </View>
        ) : (
          <FlatList
            contentContainerStyle={{ padding: 16 }}
            data={listItems}
            keyExtractor={(item) => item._id}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                    setRefreshing(true);
                    loadData();
                }}
              />
            }
            renderItem={({ item }) => {
                if (item.itemType === 'SECTION_HEADER') {
                    return (
                      <Text style={[styles.sectionHeader, item.isSampleHeader && styles.sampleSectionHeader]}>
                        {item.title}
                      </Text>
                    );
                }
                if (item.itemType === 'EMPTY_REAL') {
                    return (
                      <View style={styles.emptyRealBox}>
                        <MaterialCommunityIcons name="cash-clock" size={26} color="#64748B"/>
                        <Text style={styles.emptyRealText}>
                          {t('No real salary disbursements recorded by the President yet.')}
                        </Text>
                      </View>
                    );
                }

                const isSample = !!item.isSample;
                const statusLabel = item.status === 'CREDITED' || !item.status ? t('Credited') : translateKnown(item.status);
                return (
                  <View style={[styles.card, isSample && styles.sampleCard]}>
                    <View style={styles.cardTop}>
                      <View style={styles.badgeGroup}>
                        <View style={styles.monthBadge}>
                          <Text style={styles.monthText}>{item.payrollMonth || t('Monthly Salary')}</Text>
                        </View>
                        <View style={styles.statusBadge}>
                          <Text style={styles.statusText}>{statusLabel}</Text>
                        </View>
                        {isSample ? (
                          <View style={styles.sampleBadge}>
                            <Text style={styles.sampleBadgeText}>{t('Sample Data')}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.amountText}>
                        ₹{formatLocaleNumber((item.amountPaise || 0) / 100, i18n.language)}
                      </Text>
                    </View>

                    <Text style={styles.descText}>{isSample ? t(item.description) : item.description}</Text>

                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>
                        {t('Payment Mode: {{mode}}', { mode: translateKnown(item.paymentMode || 'BANK_TRANSFER') })}
                      </Text>
                      <Text style={styles.metaLabel}>
                        {t('Date: {{date}}', {
                            date: formatLocaleDate(item.date, { month: 'short', day: 'numeric', year: 'numeric' }, i18n.language),
                        })}
                      </Text>
                    </View>

                    {item.proofPhotos && item.proofPhotos.length > 0 ? (
                      <View style={styles.proofBox}>
                        <Text style={styles.proofTitle}>{t('Transfer Receipt / Proof:')}</Text>
                        <Image source={{ uri: item.proofPhotos[0] }} style={styles.proofImg} resizeMode="cover"/>
                      </View>
                    ) : null}
                  </View>
                );
            }}
          />
        )}
      </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    header: { backgroundColor: '#1E3A8A', padding: 16 },
    title: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    subtitle: { fontSize: 13, color: '#BFDBFE', marginTop: 4 },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    sectionHeader: {
        fontSize: 12,
        fontWeight: '800',
        color: '#334155',
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        marginBottom: 8,
        marginTop: 4,
    },
    sampleSectionHeader: {
        color: '#92400E',
        marginTop: 10,
    },
    emptyRealBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    emptyRealText: {
        flex: 1,
        fontSize: 13,
        color: '#64748B',
        lineHeight: 18,
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    sampleCard: {
        backgroundColor: '#FFFBEB',
        borderColor: '#F59E0B',
        borderStyle: 'dashed',
    },
    cardTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    badgeGroup: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    monthBadge: {
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    monthText: { fontSize: 13, fontWeight: '800', color: '#1E40AF' },
    statusBadge: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    statusText: { fontSize: 11, fontWeight: '800', color: '#166534' },
    sampleBadge: {
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#F59E0B',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
    },
    sampleBadgeText: { fontSize: 11, fontWeight: '800', color: '#92400E' },
    amountText: { fontSize: 18, fontWeight: '900', color: '#16A34A' },
    descText: { fontSize: 13, color: '#334155', marginTop: 8 },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, marginTop: 8 },
    metaLabel: { fontSize: 12, color: '#64748B' },
    proofBox: { marginTop: 10 },
    proofTitle: { fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 },
    proofImg: { width: '100%', height: 120, borderRadius: 8 },
});
