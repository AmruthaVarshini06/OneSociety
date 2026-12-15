import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, ActivityIndicator, Alert, } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getPresenceStatus, updatePresenceStatus, getMaintenanceAccounts, getMaintenanceDues, } from '../../../src/services/society-help';
import { useRouter, useFocusEffect } from 'expo-router';
import { useAuthStore } from '../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '../../../src/i18n';
export default function SocietyHelpIndexScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const [presence, setPresence] = useState(null);
    const [loadingPresence, setLoadingPresence] = useState(true);
    const [updatingPresence, setUpdatingPresence] = useState(false);
    const [pendingDue, setPendingDue] = useState(null);
    const [balanceRs, setBalanceRs] = useState(null);
    const loadData = async () => {
        try {
            if (user?.role === 'resident') {
                const presRes = await getPresenceStatus();
                setPresence(presRes.data);
                const duesRes = await getMaintenanceDues();
                const duesList = Array.isArray(duesRes.data) ? duesRes.data : (duesRes.data?.dues || []);
                const pending = duesList.find((d) => d.status !== 'PAID');
                setPendingDue(pending || null);
            }
            const accRes = await getMaintenanceAccounts();
            setBalanceRs(Math.round((accRes.data.currentBalancePaise || 0) / 100));
        }
        catch {
        }
        finally {
            setLoadingPresence(false);
        }
    };
    useFocusEffect(useCallback(() => {
        loadData();
    }, []));
    const handleTogglePresence = async (newVal) => {
        try {
            setUpdatingPresence(true);
            const res = await updatePresenceStatus({ isAtHome: newVal });
            setPresence(res.data);
            Alert.alert(t('society_help.presence_updated_title', 'Presence Updated'), newVal
                ? t('society_help.presence_home_alert', 'Flat marked as "Someone is at home". Visitors and deliveries are welcome!')
                : t('society_help.presence_away_alert', 'Flat marked as "Nobody is at home". Visitors will be blocked at the gate.'));
        }
        catch (err) {
            Alert.alert(t('common.error', 'Error'), err.response?.data?.error || t('society_help.presence_error', 'Failed to update presence.'));
        }
        finally {
            setUpdatingPresence(false);
        }
    };
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      
      {user?.role === 'resident' && presence ? (<View style={[
                styles.presenceCard,
                presence.isAtHome ? styles.presenceHome : styles.presenceAway,
            ]}>
          <View style={styles.presenceHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.presenceTitle}>
                {presence.isAtHome ? t('society_help.someone_home', '🏡 Someone is at home') : t('society_help.nobody_home', '🔒 Nobody is at home')}
              </Text>
              <Text style={styles.presenceSub}>
                {t('society_help.flat_label', 'Flat')} {presence.flatCode} •{' '}
                {presence.isAtHome
                ? t('society_help.visitors_allowed', 'Visitors & deliveries allowed')
                : t('society_help.visitors_blocked', 'Visitors blocked at gate. Parcels accepted at gate.')}
              </Text>
            </View>
            {updatingPresence ? (<ActivityIndicator size="small" color="#1E3A8A"/>) : (<Switch value={presence.isAtHome} onValueChange={handleTogglePresence} trackColor={{ false: '#FECACA', true: '#BBF7D0' }} thumbColor={presence.isAtHome ? '#16A34A' : '#DC2626'}/>)}
          </View>
        </View>) : null}

      
      {pendingDue ? (<TouchableOpacity style={styles.dueBanner} onPress={() => router.push('/(app)/society-help/maintenance/pay')}>
          <MaterialCommunityIcons name="alert-circle" size={24} color="#D97706"/>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.dueBannerTitle}>{t('society_help.maintenance_due', 'Maintenance Due')}: {pendingDue.billingMonth}</Text>
            <Text style={styles.dueBannerSub}>
              ₹{formatLocaleNumber(pendingDue.amountPaise / 100)} {t('society_help.pending_pay_receipt', 'pending • Pay now with receipt')}
            </Text>
          </View>
          <View style={styles.payNowBtn}>
            <Text style={styles.payNowText}>{t('society_help.pay_btn', 'Pay')}</Text>
          </View>
        </TouchableOpacity>) : null}

      
      <Text style={styles.sectionHeader}>{t('society_help.services_header', 'Society Help Services')}</Text>

      
      <TouchableOpacity style={styles.pillarCard} onPress={() => router.push('/(app)/society-help/passes')}>
        <View style={[styles.pillarIcon, { backgroundColor: '#DBEAFE' }]}>
          <MaterialCommunityIcons name="qrcode-scan" size={26} color="#1E40AF"/>
        </View>
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={styles.pillarTitle}>{t('society_help.passes_title', 'Gate Passes & Visitors')}</Text>
          <Text style={styles.pillarDesc}>
            {t('society_help.passes_desc', 'Family QR pass, create visitor passes with links, track entry/exit times.')}
          </Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={24} color="#94A3B8"/>
      </TouchableOpacity>

      
      <TouchableOpacity style={styles.pillarCard} onPress={() => router.push('/(app)/society-help/maintenance')}>
        <View style={[styles.pillarIcon, { backgroundColor: '#DCFCE7' }]}>
          <MaterialCommunityIcons name="chart-pie" size={26} color="#15803D"/>
        </View>
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={styles.pillarTitle}>{t('society_help.maintenance_title', 'Maintenance Money')}</Text>
          <Text style={styles.pillarDesc}>
            {balanceRs !== null ? `${t('society_help.fund_balance', 'Fund Balance')}: ₹${formatLocaleNumber(balanceRs)}` : t('common.loading', 'Loading...')} •{' '}
            {t('society_help.maintenance_desc', 'Every rupee with proof & queries.')}
          </Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={24} color="#94A3B8"/>
      </TouchableOpacity>

      
      <TouchableOpacity style={styles.pillarCard} onPress={() => router.push('/(app)/society-help/events')}>
        <View style={[styles.pillarIcon, { backgroundColor: '#FEF3C7' }]}>
          <MaterialCommunityIcons name="party-popper" size={26} color="#B45309"/>
        </View>
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={styles.pillarTitle}>{t('society_help.events_title', 'Community Events')}</Text>
          <Text style={styles.pillarDesc}>
            {t('society_help.events_desc', 'Announce birthdays, pujas, gatherings. Single guest pass with headcount alert.')}
          </Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={24} color="#94A3B8"/>
      </TouchableOpacity>

      
      {user?.role === 'president' ? (<View style={styles.presidentBox}>
          <Text style={styles.presidentBoxTitle}>{t('society_help.president_controls', 'President Controls')}</Text>
          <View style={styles.presBtnRow}>
            <TouchableOpacity style={styles.presBtn} onPress={() => router.push('/(app)/society-help/admin/maintenance-control')}>
              <MaterialCommunityIcons name="calculator" size={20} color="#1E3A8A"/>
              <Text style={styles.presBtnText}>{t('society_help.record_expense', 'Record Expense / Payroll')}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.presBtn} onPress={() => router.push('/(app)/society-help/admin/queries')}>
              <MaterialCommunityIcons name="comment-question" size={20} color="#1E3A8A"/>
              <Text style={styles.presBtnText}>{t('society_help.resident_queries', 'Resident Queries')}</Text>
            </TouchableOpacity>
          </View>
        </View>) : null}
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    content: { padding: 16 },
    presenceCard: {
        borderRadius: 16,
        padding: 16,
        borderWidth: 1.5,
        marginBottom: 16,
    },
    presenceHome: { backgroundColor: '#F0FDF4', borderColor: '#86EFAC' },
    presenceAway: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
    presenceHeader: { flexDirection: 'row', alignItems: 'center' },
    presenceTitle: { fontSize: 16, fontWeight: '800', color: '#1E293B' },
    presenceSub: { fontSize: 12, color: '#64748B', marginTop: 3 },
    dueBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFBEB',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#FDE68A',
        marginBottom: 16,
    },
    dueBannerTitle: { fontSize: 14, fontWeight: '800', color: '#92400E' },
    dueBannerSub: { fontSize: 12, color: '#B45309', marginTop: 2 },
    payNowBtn: {
        backgroundColor: '#D97706',
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 8,
    },
    payNowText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    sectionHeader: { fontSize: 16, fontWeight: '800', color: '#1E293B', marginBottom: 12 },
    pillarCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    pillarIcon: {
        width: 50,
        height: 50,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
    pillarTitle: { fontSize: 16, fontWeight: '800', color: '#1E293B' },
    pillarDesc: { fontSize: 12, color: '#64748B', marginTop: 3, lineHeight: 16 },
    presidentBox: {
        backgroundColor: '#F1F5F9',
        borderRadius: 14,
        padding: 14,
        marginTop: 8,
        marginBottom: 16,
    },
    presidentBoxTitle: { fontSize: 14, fontWeight: '800', color: '#334155', marginBottom: 10 },
    presBtnRow: { flexDirection: 'row', gap: 10 },
    presBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        gap: 6,
    },
    presBtnText: { fontSize: 12, fontWeight: '700', color: '#1E3A8A' },
    sosBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#DC2626',
        borderRadius: 16,
        padding: 16,
        marginTop: 10,
        marginBottom: 30,
        shadowColor: '#DC2626',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 4,
    },
    sosTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '900', letterSpacing: 1 },
    sosSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 2 },
});
