import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/store/auth';
import { authService } from '../../../src/services/auth';
import { getLiveGateDashboard, getMaintenanceAccounts, listVisitorRequests } from '../../../src/services/society-help';
import { formatLocaleNumber } from '../../../src/i18n';
export default function PresidentHomeScreen() {
    const { t } = useTranslation();
    const user = useAuthStore((s) => s.user);
    const [headcount, setHeadcount] = useState(0);
    const [balanceRupees, setBalanceRupees] = useState(0);
    const [pendingResidents, setPendingResidents] = useState(0);
    const [escalatedVisitors, setEscalatedVisitors] = useState(0);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        loadPresidentKpis();
    }, []);

    const loadPresidentKpis = async () => {
        try {
            const gateRes = await getLiveGateDashboard();
            if (gateRes.data?.totalInside !== undefined) {
                setHeadcount(gateRes.data.totalInside);
            }
        }
        catch {
        }
        try {
            const finRes = await getMaintenanceAccounts();
            if (finRes.data?.currentBalancePaise !== undefined) {
                setBalanceRupees(Math.round(finRes.data.currentBalancePaise / 100));
            }
        }
        catch {
        }
        try {
            const reqRes = await authService.getResidentRequests('PENDING');
            setPendingResidents(reqRes?.counts?.pending || 0);
        }
        catch {
        }
        try {
            const escRes = await listVisitorRequests({ scope: 'ESCALATED', status: 'ESCALATED' });
            setEscalatedVisitors((escRes.data?.requests || []).length);
        }
        catch {
        }
    };

    const onRefresh = async () => {
        setRefreshing(true);
        await loadPresidentKpis();
        setRefreshing(false);
    };

    const displayName = user?.fullName || user?.username || t('Society President');
    const flatLabel = user?.flatNumber || 'A-101';
    const societyLabel = user?.societyName || 'Green Valley Apartments';

    const adminModules = [
        {
            title: t('Escalated Visitors & Monitoring'),
            category: t('GATE SECURITY'),
            subtitle: escalatedVisitors > 0
                ? `${escalatedVisitors} ${t('escalated visitor approval request(s) awaiting committee decision.')}`
                : t('Review visitor requests escalated when residents are unavailable and monitor gate visitor history.'),
            icon: 'shield-alert',
            iconBg: '#FFEDD5',
            accent: '#EA580C',
            primaryAction: {
                label: escalatedVisitors > 0 ? `${t('Escalated Queue')} (${escalatedVisitors})` : t('Visitor Monitoring'),
                onPress: () => router.push('/(app)/society-help/admin/visitor-monitoring'),
            },
        },
        {
            title: t('Resident Approvals'),
            category: t('MEMBER ACCESS'),
            subtitle: pendingResidents > 0
                ? `${pendingResidents} ${t('pending resident signup request(s) awaiting your approval.')}`
                : t('Review resident signup requests, inspect flat/contact details, and approve or reject access.'),
            icon: 'account-check',
            iconBg: '#DCFCE7',
            accent: '#15803D',
            primaryAction: {
                label: pendingResidents > 0 ? `${t('Review Pending')} (${pendingResidents})` : t('Resident Approvals'),
                onPress: () => router.push('/(app)/society-help/admin/resident-approvals'),
            },
        },
        {
            title: t('Society Help & Accounts'),
            category: t('GATE, FINANCE & EVENTS'),
            subtitle: t('Audit financial ledger with bill photos, pay guard salaries, and answer resident queries.'),
            icon: 'shield-account',
            iconBg: '#EEF2FF',
            accent: '#4F46E5',
            primaryAction: {
                label: t('Financial Ledger'),
                onPress: () => router.push('/(app)/society-help/admin/maintenance-control'),
            },
            secondaryAction: {
                label: t('Resident Queries'),
                onPress: () => router.push('/(app)/society-help/admin/queries'),
            },
        },
        {
            title: t('Smart Complaints Control'),
            category: t('FACILITY REPAIRS'),
            subtitle: t('AI duplicate issue clusters (Lift, Water, Electricity) · Direct vendor quotation & repair tracking'),
            icon: 'alert-decagram',
            iconBg: '#FFFBEB',
            accent: '#D97706',
            primaryAction: {
                label: t('Complaints Queue'),
                onPress: () => router.push('/(app)/complaints/admin'),
            },
            secondaryAction: {
                label: t('Vendors & Rates'),
                onPress: () => router.push('/(app)/complaints/admin/vendors'),
            },
        },
        {
            title: t('ServiceHub Provider Control'),
            category: t('SKILLS MARKETPLACE'),
            subtitle: t('Verify external domestic help & tutors · Issue temporary & permanent passes · Resolve provider disputes'),
            icon: 'account-wrench',
            iconBg: '#F0F9FF',
            accent: '#0284C7',
            primaryAction: {
                label: t('Manage Providers'),
                onPress: () => router.push('/(app)/services/admin'),
            },
            secondaryAction: {
                label: t('View Providers'),
                onPress: () => router.push('/(app)/services/admin/providers'),
            },
        },
        {
            title: t('Group Buying & Suppliers'),
            category: t('BULK ORDERS'),
            subtitle: t('Verify supplier GST credentials, launch demand windows, and settle bulk escrow.'),
            icon: 'cart-outline',
            iconBg: '#EFF6FF',
            accent: '#1D4ED8',
            primaryAction: {
                label: t('Bulk Orders'),
                onPress: () => router.push('/(app)/group-orders'),
            },
            secondaryAction: {
                label: t('Manage Suppliers'),
                onPress: () => router.push('/(app)/suppliers'),
            },
        },
    ];

    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}
        >
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.societyEyebrow}>{societyLabel.toUpperCase()}</Text>
                  <Text variant="headlineSmall" style={styles.presidentName}>{displayName}</Text>
                  <View style={styles.badgesRow}>
                    <View style={styles.flatPill}>
                      <MaterialCommunityIcons name="home-outline" size={13} color="#DBEAFE"/>
                      <Text style={styles.flatPillText}>{t('Flat')} {flatLabel}</Text>
                    </View>
                    <View style={styles.rolePill}>
                      <MaterialCommunityIcons name="crown" size={13} color="#FEF3C7"/>
                      <Text style={styles.rolePillText}>{t('Society President')}</Text>
                    </View>
                  </View>
                </View>

                <TouchableOpacity style={styles.avatarBtn} onPress={() => router.push('/(app)/profile')}>
                  <MaterialCommunityIcons name="crown" size={26} color="#1E3A8A"/>
                </TouchableOpacity>
              </View>

              <View style={styles.kpiRow}>
                <View style={styles.kpiCard}>
                  <View style={styles.kpiIconBox}>
                    <MaterialCommunityIcons name="account-group" size={20} color="#DBEAFE"/>
                  </View>
                  <View>
                    <Text style={styles.kpiLabel}>{t('People Inside')}</Text>
                    <Text style={styles.kpiValue}>{headcount} {t('inside')}</Text>
                  </View>
                </View>

                <View style={styles.kpiCard}>
                  <View style={styles.kpiIconBox}>
                    <MaterialCommunityIcons name="wallet-outline" size={20} color="#BBF7D0"/>
                  </View>
                  <View>
                    <Text style={styles.kpiLabel}>{t('Treasury Balance')}</Text>
                    <Text style={styles.kpiValue}>₹{formatLocaleNumber(balanceRupees)}</Text>
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>{t('ADMINISTRATION COMMAND MODULES')}</Text>
              <View style={styles.modulesGrid}>
                {adminModules.map((m) => (
                  <View key={m.title} style={[styles.moduleCard, { borderLeftColor: m.accent }]}>
                    <View style={styles.cardHeaderRow}>
                      <View style={[styles.iconBox, { backgroundColor: m.iconBg }]}>
                        <MaterialCommunityIcons name={m.icon} size={24} color={m.accent}/>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.categoryTag, { color: m.accent }]}>{m.category}</Text>
                        <Text variant="titleMedium" style={styles.cardTitle}>{m.title}</Text>
                      </View>
                    </View>

                    <Text style={styles.cardSub}>{m.subtitle}</Text>

                    <View style={styles.cardActions}>
                      {m.secondaryAction && (
                        <TouchableOpacity
                          style={[styles.secBtn, { borderColor: m.accent }]}
                          onPress={m.secondaryAction.onPress}
                        >
                          <Text style={[styles.secBtnText, { color: m.accent }]}>
                            {m.secondaryAction.label}
                          </Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={[styles.priBtn, { backgroundColor: m.accent }]}
                        onPress={m.primaryAction.onPress}
                      >
                        <Text style={styles.priBtnText}>
                          {m.primaryAction.label}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 16 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 18,
        gap: 16,
        shadowColor: '#1E3A8A',
        shadowOpacity: 0.16,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    societyEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 0.8 },
    presidentName: { fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
    badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
    flatPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(255,255,255,0.16)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    flatPillText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
    rolePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(254,243,199,0.2)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    rolePillText: { fontSize: 11, fontWeight: '700', color: '#FEF3C7' },
    avatarBtn: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiCard: {
        flex: 1,
        minWidth: 140,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: 'rgba(255,255,255,0.14)',
        padding: 12,
        borderRadius: 14,
    },
    kpiIconBox: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: 'rgba(255,255,255,0.14)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    kpiLabel: { fontSize: 11, color: '#DBEAFE', fontWeight: '600' },
    kpiValue: { fontSize: 15, fontWeight: '800', color: '#FFFFFF', marginTop: 1 },
    sectionBlock: { gap: 10 },
    sectionTitle: { fontSize: 11, fontWeight: '800', color: '#64748B', letterSpacing: 0.8 },
    quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    quickTile: {
        flex: 1,
        minWidth: 92,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 8,
        alignItems: 'center',
        gap: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    quickIconBox: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    quickLabel: { fontSize: 12, fontWeight: '700', color: '#1E293B', textAlign: 'center' },
    modulesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    moduleCard: {
        flexGrow: 1,
        flexBasis: 300,
        minWidth: 260,
        maxWidth: '100%',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        gap: 10,
    },
    cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBox: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    categoryTag: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
    cardTitle: { fontWeight: '800', color: '#0F172A' },
    cardSub: { fontSize: 12, color: '#475569', lineHeight: 18, flex: 1 },
    cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    secBtn: {
        flex: 1,
        minWidth: 110,
        borderWidth: 1,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
    },
    secBtnText: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
    priBtn: {
        flex: 1,
        minWidth: 110,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    priBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
});
