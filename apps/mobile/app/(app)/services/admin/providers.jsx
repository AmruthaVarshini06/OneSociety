import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl, TouchableOpacity, TextInput, Platform } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getAllAdminProviders, convertExternalToPermanent } from '../../../../src/services/service-hub-admin';
import { reviewProvider } from '../../../../src/services/service-hub-providers';
import { useTranslation } from 'react-i18next';

const formatCategorySlug = (slug) => {
    const raw = String(slug || 'General').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    return raw.replace(/\b\w/g, (ch) => ch.toUpperCase());
};

export default function AdminAllProvidersScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('ALL');

    const { data: providers = [], isLoading, isRefetching, refetch } = useQuery({
        queryKey: ['admin-all-providers'],
        queryFn: async () => {
            const res = await getAllAdminProviders();
            return Array.isArray(res.data) ? res.data : [];
        },
    });

    const convertMutation = useMutation({
        mutationFn: async (profileId) => {
            return convertExternalToPermanent(profileId);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            Alert.alert(
                t('Converted to Permanent'),
                t('Account converted to PERMANENT. As per society rules, this action is IRREVERSIBLE and can never be changed back to temporary.')
            );
        },
        onError: (err) => {
            Alert.alert(t('Conversion Error'), err.response?.data?.message || err.message);
        },
    });

    const suspendMutation = useMutation({
        mutationFn: async ({ profileId, action }) => {
            return reviewProvider(profileId, { decision: action, notes: `President action: ${action}` });
        },
        onSuccess: (_, vars) => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            Alert.alert(
                t('Updated'),
                vars.action === 'SUSPEND' ? t('Provider account has been suspended.') : t('Provider account has been reactivated.')
            );
        },
    });

    const handleConvert = (p) => {
        const pid = p._id || p.id;
        const msg = t(
            'Converting {{name}} to PERMANENT is a permanent, one-way change. Once converted, this account can NEVER become TEMPORARY again. Do you want to proceed?',
            { name: p.name }
        );
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            if (window.confirm(msg)) {
                convertMutation.mutate(pid);
            }
            return;
        }
        Alert.alert(t('ONE-WAY CONVERSION RULE'), msg, [
            { text: t('Cancel'), style: 'cancel' },
            { text: t('Confirm Permanent Conversion'), style: 'destructive', onPress: () => convertMutation.mutate(pid) },
        ]);
    };

    const verifiedCount = providers.filter((p) => p.status === 'VERIFIED').length;
    const temporaryCount = providers.filter((p) => p.accountType === 'TEMPORARY').length;
    const suspendedCount = providers.filter((p) => p.status === 'SUSPENDED').length;

    const filteredProviders = providers.filter((p) => {
        if (activeFilter === 'VERIFIED' && p.status !== 'VERIFIED') return false;
        if (activeFilter === 'NEIGHBOUR' && p.providerType !== 'INTERNAL') return false;
        if (activeFilter === 'EXTERNAL' && p.providerType === 'INTERNAL') return false;
        if (activeFilter === 'TEMPORARY' && p.accountType !== 'TEMPORARY') return false;
        if (activeFilter === 'SUSPENDED' && p.status !== 'SUSPENDED') return false;

        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return (
            String(p.name || '').toLowerCase().includes(q) ||
            String(p.categorySlug || '').toLowerCase().includes(q) ||
            String(p.flatCode || '').toLowerCase().includes(q)
        );
    });

    const filterPills = [
        { key: 'ALL', label: `${t('All')} (${providers.length})` },
        { key: 'VERIFIED', label: `${t('Verified')} (${verifiedCount})` },
        { key: 'NEIGHBOUR', label: t('Neighbours') },
        { key: 'EXTERNAL', label: t('External') },
        { key: 'TEMPORARY', label: `${t('Temporary')} (${temporaryCount})` },
        { key: 'SUSPENDED', label: `${t('Suspended')} (${suspendedCount})` },
    ];

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={['#0284C7']} />}
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroTextCol}>
                            <Text style={styles.heroEyebrow}>{t('SKILLS MARKETPLACE • DIRECTORY')}</Text>
                            <Text style={styles.heroTitle}>{t('Society Providers Directory')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Manage provider statuses, suspend accounts, and convert temporary external providers.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.refreshBtn}
                            activeOpacity={0.85}
                            onPress={() => refetch()}
                            disabled={isRefetching}
                        >
                            {isRefetching ? (
                                <ActivityIndicator size={15} color="#E0F2FE" />
                            ) : (
                                <MaterialCommunityIcons name="refresh" size={17} color="#E0F2FE" />
                            )}
                            <Text style={styles.refreshBtnText}>{t('Refresh')}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.statsGrid}>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{providers.length}</Text>
                            <Text style={styles.statLabel}>{t('Total Providers')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{verifiedCount}</Text>
                            <Text style={styles.statLabel}>{t('Verified')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{temporaryCount}</Text>
                            <Text style={styles.statLabel}>{t('Temporary')}</Text>
                        </View>
                        <View style={[styles.statTile, suspendedCount > 0 && styles.statTileAlert]}>
                            <Text style={[styles.statValue, suspendedCount > 0 && styles.statValueAlert]}>
                                {suspendedCount}
                            </Text>
                            <Text style={[styles.statLabel, suspendedCount > 0 && styles.statLabelAlert]}>
                                {t('Suspended')}
                            </Text>
                        </View>
                    </View>
                </View>

                <View style={styles.filterPanel}>
                    <View style={styles.searchBox}>
                        <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
                        <TextInput
                            style={styles.searchInput}
                            placeholder={t('Search by provider name, category, or flat...')}
                            placeholderTextColor="#94A3B8"
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />
                        {searchQuery.length > 0 ? (
                            <TouchableOpacity onPress={() => setSearchQuery('')}>
                                <MaterialCommunityIcons name="close-circle" size={17} color="#94A3B8" />
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPillsRow}>
                        {filterPills.map((pill) => {
                            const active = activeFilter === pill.key;
                            return (
                                <TouchableOpacity
                                    key={pill.key}
                                    style={[styles.filterPill, active && styles.filterPillActive]}
                                    onPress={() => setActiveFilter(pill.key)}
                                >
                                    <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                                        {pill.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                </View>

                {isLoading ? (
                    <View style={styles.loadingBox}>
                        <ActivityIndicator size="large" color="#0284C7" />
                    </View>
                ) : filteredProviders.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <View style={styles.emptyIconWrap}>
                            <MaterialCommunityIcons name="account-search-outline" size={30} color="#64748B" />
                        </View>
                        <Text style={styles.emptyTitle}>{t('No Providers Found')}</Text>
                        <Text style={styles.emptySub}>{t('Try adjusting your search or filter selection.')}</Text>
                    </View>
                ) : (
                    <View style={styles.cardsGrid}>
                        {filteredProviders.map((p) => {
                            const pid = p._id || p.id;
                            const isNeighbour = p.providerType === 'INTERNAL';
                            const rawStatus = String(p.status || (p.isVerified === false ? 'PENDING' : 'VERIFIED')).toUpperCase();
                            const isSuspended = rawStatus === 'SUSPENDED';
                            const isTemporary = p.accountType === 'TEMPORARY';
                            const statusBg = rawStatus === 'VERIFIED' ? '#DCFCE7' : isSuspended ? '#FEE2E2' : '#FEF3C7';
                            const statusColor = rawStatus === 'VERIFIED' ? '#15803D' : isSuspended ? '#B91C1C' : '#B45309';
                            const statusLabel =
                                rawStatus === 'VERIFIED'
                                    ? t('Verified')
                                    : isSuspended
                                      ? t('Suspended')
                                      : t('Pending');
                            const ratingVal =
                                (p.ratingCount ?? 0) > 0 && p.averageRating
                                    ? `★ ${Number(p.averageRating).toFixed(1)} (${p.ratingCount} ${t('reviews')})`
                                    : t('No reviews yet');
                            const trustVal = `${p.trustScore ?? 100}%`;

                            return (
                                <View
                                    key={pid}
                                    style={[
                                        styles.providerCard,
                                        { borderLeftColor: isSuspended ? '#DC2626' : isNeighbour ? '#15803D' : '#1D4ED8' },
                                    ]}
                                >
                                    <View style={styles.cardHeader}>
                                        <View style={styles.identityRow}>
                                            <View
                                                style={[
                                                    styles.avatarCircle,
                                                    { backgroundColor: isNeighbour ? '#DCFCE7' : '#DBEAFE' },
                                                ]}
                                            >
                                                <MaterialCommunityIcons
                                                    name={isNeighbour ? 'home-account' : 'account-wrench-outline'}
                                                    size={21}
                                                    color={isNeighbour ? '#15803D' : '#1D4ED8'}
                                                />
                                            </View>
                                            <View style={styles.nameCol}>
                                                <Text style={styles.providerName}>{p.name}</Text>
                                                <Text
                                                    style={[
                                                        styles.providerType,
                                                        { color: isNeighbour ? '#15803D' : '#1D4ED8' },
                                                    ]}
                                                >
                                                    {isNeighbour
                                                        ? `${t('Neighbour')} • ${t('Flat')} ${p.flatCode || t('Resident')}`
                                                        : `${t('External')} • ${p.accountType || t('Permanent')}`}
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                                            <Text style={[styles.statusBadgeText, { color: statusColor }]}>
                                                {statusLabel}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.metaBox}>
                                        <View style={styles.metaRow}>
                                            <View style={styles.metaLabelRow}>
                                                <MaterialCommunityIcons name="tag-outline" size={14} color="#64748B" />
                                                <Text style={styles.metaLabel}>{t('Category')}</Text>
                                            </View>
                                            <Text style={styles.metaValue} numberOfLines={1}>
                                                {formatCategorySlug(p.categorySlug)}
                                            </Text>
                                        </View>
                                        <View style={styles.metaRow}>
                                            <View style={styles.metaLabelRow}>
                                                <MaterialCommunityIcons name="star-outline" size={14} color="#D97706" />
                                                <Text style={styles.metaLabel}>{t('Rating')}</Text>
                                            </View>
                                            <Text style={styles.metaRating}>{ratingVal}</Text>
                                        </View>
                                        <View style={styles.metaRow}>
                                            <View style={styles.metaLabelRow}>
                                                <MaterialCommunityIcons name="shield-check-outline" size={14} color="#15803D" />
                                                <Text style={styles.metaLabel}>{t('Trust Score')}</Text>
                                            </View>
                                            <View style={styles.trustPill}>
                                                <Text style={styles.trustPillText}>{trustVal}</Text>
                                            </View>
                                        </View>
                                        {p.accessExpiresAt ? (
                                            <View style={styles.metaRow}>
                                                <View style={styles.metaLabelRow}>
                                                    <MaterialCommunityIcons name="calendar-clock" size={14} color="#B45309" />
                                                    <Text style={styles.metaLabel}>{t('Access Expiry')}</Text>
                                                </View>
                                                <Text style={styles.metaExpiry}>
                                                    {new Date(p.accessExpiresAt).toLocaleDateString()}
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>

                                    <View style={styles.btnRow}>
                                        {isTemporary ? (
                                            <TouchableOpacity
                                                style={styles.convertBtn}
                                                activeOpacity={0.85}
                                                onPress={() => handleConvert(p)}
                                            >
                                                <MaterialCommunityIcons name="account-arrow-up-outline" size={15} color="#FFFFFF" />
                                                <Text style={styles.convertBtnText}>{t('Convert to Permanent')}</Text>
                                            </TouchableOpacity>
                                        ) : null}

                                        {!isSuspended ? (
                                            <TouchableOpacity
                                                style={styles.suspendBtn}
                                                activeOpacity={0.85}
                                                onPress={() => suspendMutation.mutate({ profileId: pid, action: 'SUSPEND' })}
                                            >
                                                <MaterialCommunityIcons name="account-off-outline" size={15} color="#DC2626" />
                                                <Text style={styles.suspendBtnText}>{t('Suspend')}</Text>
                                            </TouchableOpacity>
                                        ) : (
                                            <TouchableOpacity
                                                style={styles.reactivateBtn}
                                                activeOpacity={0.85}
                                                onPress={() => suspendMutation.mutate({ profileId: pid, action: 'ACTIVATE' })}
                                            >
                                                <MaterialCommunityIcons name="account-check-outline" size={15} color="#FFFFFF" />
                                                <Text style={styles.reactivateBtnText}>{t('Reactivate')}</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                )}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 60 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#0F172A',
        shadowOpacity: 0.14,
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
    statValue: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    statValueAlert: { color: '#B91C1C' },
    statLabel: { fontSize: 11, fontWeight: '600', color: '#E0F2FE', marginTop: 2 },
    statLabelAlert: { color: '#991B1B' },

    filterPanel: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    searchInput: { flex: 1, fontSize: 13, color: '#0F172A', paddingVertical: 2 },
    filterPillsRow: { flexDirection: 'row', gap: 8 },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterPillActive: { backgroundColor: '#E0F2FE', borderColor: '#0284C7' },
    filterPillText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    filterPillTextActive: { color: '#0369A1', fontWeight: '700' },

    loadingBox: { paddingVertical: 40, alignItems: 'center' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    emptyIconWrap: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },

    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    providerCard: {
        flexGrow: 1,
        flexBasis: 360,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        gap: 12,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    identityRow: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 },
    avatarCircle: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    nameCol: { flex: 1, gap: 2 },
    providerName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    providerType: { fontSize: 12, fontWeight: '600' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },

    metaBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 11,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 7,
    },
    metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    metaLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    metaLabel: { fontSize: 12, fontWeight: '600', color: '#64748B' },
    metaValue: { fontSize: 12, fontWeight: '700', color: '#0F172A', flex: 1, textAlign: 'right' },
    metaRating: { fontSize: 12, fontWeight: '700', color: '#B45309' },
    trustPill: {
        backgroundColor: '#DCFCE7',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 2,
    },
    trustPillText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
    metaExpiry: { fontSize: 12, fontWeight: '700', color: '#D97706' },

    btnRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 8,
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
        flexWrap: 'wrap',
    },
    convertBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#D97706',
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 10,
    },
    convertBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
    suspendBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 10,
    },
    suspendBtnText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
    reactivateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#15803D',
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 10,
    },
    reactivateBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
});
