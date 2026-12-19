import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Image } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getGuardSalaryRecords } from '../../../src/services/salary';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber } from '../../../src/i18n/index';

export default function SalaryScreen() {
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
            data={records}
            keyExtractor={(item) => item._id || item.id}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                    setRefreshing(true);
                    loadData();
                }}
              />
            }
            ListHeaderComponent={
              <Text style={styles.sectionHeader}>
                {t('President Salary Disbursements')}
              </Text>
            }
            ListEmptyComponent={
              <View style={styles.emptyRealBox}>
                <MaterialCommunityIcons name="cash-clock" size={26} color="#64748B"/>
                <Text style={styles.emptyRealText}>
                  {t('No real salary disbursements recorded by the President yet.')}
                </Text>
              </View>
            }
            renderItem={({ item }) => {
                const statusLabel = item.status === 'CREDITED' || !item.status ? t('Credited') : translateKnown(item.status);
                return (
                  <View style={styles.card}>
                    <View style={styles.cardTop}>
                      <View style={styles.badgeGroup}>
                        <View style={styles.monthBadge}>
                          <Text style={styles.monthText}>{item.payrollMonth || t('Monthly Salary')}</Text>
                        </View>
                        <View style={styles.statusBadge}>
                          <Text style={styles.statusText}>{statusLabel}</Text>
                        </View>
                      </View>
                      <Text style={styles.amountText}>
                        ₹{formatLocaleNumber((item.amountPaise || 0) / 100, i18n.language)}
                      </Text>
                    </View>

                    <Text style={styles.descText}>{item.description}</Text>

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
    amountText: { fontSize: 18, fontWeight: '900', color: '#16A34A' },
    descText: { fontSize: 13, color: '#334155', marginTop: 8 },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, marginTop: 8 },
    metaLabel: { fontSize: 12, color: '#64748B' },
    proofBox: { marginTop: 10 },
    proofTitle: { fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 },
    proofImg: { width: '100%', height: 120, borderRadius: 8 },
});
