import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity, RefreshControl } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getVerificationQueue, getAdminComplaints, getAdminReports } from '../../../../src/services/service-hub-admin';
import { useTranslation } from 'react-i18next';

export default function PresidentAdminDashboardScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const [refreshing, setRefreshing] = useState(false);

    const { data: queue = [], refetch: refetchQueue } = useQuery({
        queryKey: ['admin-verification-queue'],
        queryFn: async () => {
            const res = await getVerificationQueue();
            return Array.isArray(res.data) ? res.data : [];
        },
    });

    const { data: complaints = [], refetch: refetchComplaints } = useQuery({
        queryKey: ['admin-complaints-count'],
        queryFn: async () => {
            const res = await getAdminComplaints('OPEN');
            return Array.isArray(res.data) ? res.data : [];
        },
    });

    const { data: reports, refetch: refetchReports } = useQuery({
        queryKey: ['admin-reports-summary'],
        queryFn: async () => {
            const res = await getAdminReports();
            return res.data;
        },
    });

    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            await Promise.all([refetchQueue(), refetchComplaints(), refetchReports()]);
        } finally {
            setRefreshing(false);
        }
    };

    const pendingApprovalCount = queue.length;
    const openComplaintsCount = complaints.length;
    const overdueCount = reports?.overduePayments?.length ?? 0;
    const activeCount = reports?.activeServices?.length ?? 0;

    const actions = [
        {
            key: 'approvals',
            title: t('Provider Approvals'),
            subtitle: t('Review new provider applications and approve or reject access'),
            icon: 'account-check-outline',
            iconColor: '#0369A1',
            iconBg: '#E0F2FE',
            badge: pendingApprovalCount,
            badgeBg: pendingApprovalCount > 0 ? '#FEF3C7' : '#F1F5F9',
            badgeColor: pendingApprovalCount > 0 ? '#B45309' : '#64748B',
            route: '/(app)/services/admin/verification-queue',
        },
        {
            key: 'create',
            title: t('Create External Provider'),
            subtitle: t('Onboard external maids, technicians, or tutors directly'),
            icon: 'account-plus-outline',
            iconColor: '#1D4ED8',
            iconBg: '#DBEAFE',
            route: '/(app)/services/admin/create-provider',
        },
        {
            key: 'providers',
            title: t('All Providers Directory'),
            subtitle: t('Browse active providers, conversions & account controls'),
            icon: 'account-group-outline',
            iconColor: '#15803D',
            iconBg: '#DCFCE7',
            route: '/(app)/services/admin/providers',
        },
        {
            key: 'complaints',
            title: t('Complaints & Violations'),
            subtitle: t('Investigate service disputes and resolve resident complaints'),
            icon: 'alert-octagon-outline',
            iconColor: '#DC2626',
            iconBg: '#FEE2E2',
            badge: openComplaintsCount,
            badgeBg: openComplaintsCount > 0 ? '#FEE2E2' : '#F1F5F9',
            badgeColor: openComplaintsCount > 0 ? '#B91C1C' : '#64748B',
            route: '/(app)/services/admin/complaints',
        },
        {
            key: 'reports',
            title: t('Service Reports & Audit'),
            subtitle: t('Track active service agreements and overdue payment alerts'),
            icon: 'chart-bar',
            iconColor: '#B45309',
            iconBg: '#FEF3C7',
            route: '/(app)/services/admin/reports',
        },
    ];

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#0284C7']} />}
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroTextCol}>
                            <Text style={styles.heroEyebrow}>{t('SKILLS MARKETPLACE • PRESIDENT CONTROL')}</Text>
                            <Text style={styles.heroTitle}>{t('ServiceHub Provider Control')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Approve new providers, manage the society directory, and oversee service quality.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.refreshBtn}
                            activeOpacity={0.85}
                            onPress={handleRefresh}
                            disabled={refreshing}
                        >
                            {refreshing ? (
                                <ActivityIndicator size={15} color="#E0F2FE" />
                            ) : (
                                <MaterialCommunityIcons name="refresh" size={17} color="#E0F2FE" />
                            )}
                            <Text style={styles.refreshBtnText}>{t('Refresh')}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.statsGrid}>
                        <TouchableOpacity
                            style={styles.statTile}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/services/admin/verification-queue')}
                        >
                            <Text style={styles.statValue}>{pendingApprovalCount}</Text>
                            <Text style={styles.statLabel}>{t('Pending Approval')}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.statTile, openComplaintsCount > 0 && styles.statTileAlert]}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/services/admin/complaints')}
                        >
                            <Text style={[styles.statValue, openComplaintsCount > 0 && styles.statValueAlert]}>
                                {openComplaintsCount}
                            </Text>
                            <Text style={[styles.statLabel, openComplaintsCount > 0 && styles.statLabelAlert]}>
                                {t('Open Complaints')}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.statTile}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/services/admin/reports')}
                        >
                            <Text style={styles.statValue}>{activeCount}</Text>
                            <Text style={styles.statLabel}>{t('Active Services')}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.statTile, overdueCount > 0 && styles.statTileWarn]}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/services/admin/reports')}
                        >
                            <Text style={[styles.statValue, overdueCount > 0 && styles.statValueWarn]}>
                                {overdueCount}
                            </Text>
                            <Text style={[styles.statLabel, overdueCount > 0 && styles.statLabelWarn]}>
                                {t('Overdue Payments')}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <View style={styles.sectionHeaderRow}>
                    <MaterialCommunityIcons name="shield-account-outline" size={18} color="#0369A1" />
                    <Text style={styles.sectionTitle}>{t('Administrative Functions')}</Text>
                </View>

                <View style={styles.actionsGrid}>
                    {actions.map((item) => (
                        <TouchableOpacity
                            key={item.key}
                            style={styles.actionCard}
                            activeOpacity={0.88}
                            onPress={() => router.push(item.route)}
                        >
                            <View style={styles.actionTopRow}>
                                <View style={[styles.actionIconWrap, { backgroundColor: item.iconBg }]}>
                                    <MaterialCommunityIcons name={item.icon} size={22} color={item.iconColor} />
                                </View>
                                <View style={styles.actionRightTop}>
                                    {typeof item.badge === 'number' ? (
                                        <View style={[styles.countBadge, { backgroundColor: item.badgeBg }]}>
                                            <Text style={[styles.countBadgeText, { color: item.badgeColor }]}>
                                                {item.badge}
                                            </Text>
                                        </View>
                                    ) : null}
                                    <MaterialCommunityIcons name="chevron-right" size={20} color="#94A3B8" />
                                </View>
                            </View>
                            <Text style={styles.actionTitle}>{item.title}</Text>
                            <Text style={styles.actionSub}>{item.subtitle}</Text>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 60 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#0369A1',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#0C4A6E',
        shadowOpacity: 0.16,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroTextCol: { flex: 1 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BAE6FD', letterSpacing: 0.8, marginBottom: 4 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginBottom: 4 },
    heroSub: { fontSize: 13, color: '#E0F2FE', lineHeight: 19 },
    refreshBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.18)',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.22)',
    },
    refreshBtnText: { fontSize: 12, fontWeight: '700', color: '#E0F2FE' },

    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    statTile: {
        flex: 1,
        minWidth: 140,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 11,
        paddingHorizontal: 14,
    },
    statTileAlert: { backgroundColor: '#FEE2E2' },
    statTileWarn: { backgroundColor: '#FEF3C7' },
    statValue: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    statValueAlert: { color: '#B91C1C' },
    statValueWarn: { color: '#B45309' },
    statLabel: { fontSize: 11, fontWeight: '600', color: '#E0F2FE', marginTop: 2 },
    statLabelAlert: { color: '#991B1B' },
    statLabelWarn: { color: '#92400E' },

    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },

    actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    actionCard: {
        flexGrow: 1,
        flexBasis: 260,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    actionTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    actionIconWrap: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    actionRightTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    countBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
    countBadgeText: { fontSize: 12, fontWeight: '800' },
    actionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    actionSub: { fontSize: 12, color: '#64748B', lineHeight: 18 },
});
