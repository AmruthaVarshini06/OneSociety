import React from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl } from 'react-native';
import { Card, Text, Button, Chip, Divider, ActivityIndicator } from 'react-native-paper';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getAllAdminProviders, convertExternalToPermanent } from '../../../../src/services/service-hub-admin';
import { reviewProvider } from '../../../../src/services/service-hub-providers';
import { useTranslation } from 'react-i18next';
<<<<<<< Updated upstream
=======

const CATEGORY_META = {
    MAID: { label: 'Maid', badge: 'MAID', icon: 'broom', color: '#D97706', bg: '#FFFBEB' },
    TUTOR: { label: 'Tutor', badge: 'TUTOR', icon: 'school', color: '#15803D', bg: '#F0FDF4' },
    PLUMBER: { label: 'Plumber', badge: 'PLUMBER', icon: 'pipe-wrench', color: '#0284C7', bg: '#E0F2FE' },
    ELECTRICIAN: { label: 'Electrician', badge: 'ELECTRICIAN', icon: 'lightning-bolt', color: '#EA580C', bg: '#FFF7ED' },
    SECURITY: { label: 'Security', badge: 'SECURITY', icon: 'shield-account', color: '#4F46E5', bg: '#EEF2FF' },
    HOUSEKEEPING: { label: 'Housekeeping', badge: 'HOUSEKEEPING', icon: 'spray-bottle', color: '#059669', bg: '#ECFDF5' },
    OTHER: { label: 'Other', badge: 'OTHER', icon: 'wrench', color: '#475569', bg: '#F1F5F9' },
};

>>>>>>> Stashed changes
export default function AdminAllProvidersScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const { data: providers = [], isLoading, refetch } = useQuery({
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
            Alert.alert(t('Converted to Permanent'), t('Account converted to PERMANENT. As per society rules, this action is IRREVERSIBLE and can never be changed back to temporary.'));
        },
        onError: (err) => {
            Alert.alert(t('Conversion Error'), err.response?.data?.message || err.message);
        },
    });
<<<<<<< Updated upstream
    const suspendMutation = useMutation({
        mutationFn: async ({ profileId, action }) => {
            return reviewProvider(profileId, { decision: action, notes: `President action: ${action}` });
        },
        onSuccess: (_, vars) => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            Alert.alert(t('Updated'), vars.action === 'SUSPEND' ? t('Provider account has been suspended.') : t('Provider account has been reactivated.'));
        },
    });
    const handleConvert = (p) => {
        Alert.alert(t('⚠️ ONE-WAY CONVERSION RULE'), t('Converting {{name}} to PERMANENT is a permanent, one-way change.\n\nOnce converted, this account can NEVER become TEMPORARY again. The provider will be allowed to update their username and accept long-term contracts.\n\nDo you want to proceed?', { name: p.name }), [
=======

    const handleDelete = (p) => {
        const pid = p._id || p.id;
        const cat = getCategory(p);
        const catLabel = CATEGORY_META[cat]?.label || cat;
        const msg = t(
            'Are you sure you want to permanently delete {{name}} ({{category}})? This will remove the provider and their login account from the database.',
            { name: p.name, category: t(catLabel) }
        );
        if (Platform.OS === 'web' && typeof globalThis !== 'undefined' && typeof globalThis.confirm === 'function') {
            if (globalThis.confirm(msg)) {
                deleteMutation.mutate(pid);
            }
            return;
        }
        Alert.alert(t('Delete Provider'), msg, [
>>>>>>> Stashed changes
            { text: t('Cancel'), style: 'cancel' },
            { text: t('Confirm Permanent Conversion'), style: 'destructive', onPress: () => convertMutation.mutate(p._id) },
        ]);
    };
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch}/>}>
      <View style={styles.header}>
        <Text variant="headlineSmall" style={styles.title}>{t('Society Providers Directory')}</Text>
        <Text variant="bodySmall" style={styles.subtitle}>
          {t('Manage provider statuses, suspend accounts, and convert temporary external providers')}
        </Text>
      </View>

<<<<<<< Updated upstream
      {isLoading && <ActivityIndicator animating={true} style={{ marginTop: 24 }}/>}

      {providers.map((p) => {
            const isNeighbour = p.providerType === 'INTERNAL';
            const isSuspended = p.status === 'SUSPENDED';
            const isTemporary = p.accountType === 'TEMPORARY';
            return (<Card key={p._id} style={styles.card} mode="elevated">
            <Card.Content style={{ gap: 8 }}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text variant="titleMedium" style={{ fontWeight: '700' }}>{p.name}</Text>
                  <Text variant="bodySmall" style={{ color: isNeighbour ? '#2E7D32' : '#1565C0' }}>
                    {isNeighbour ? t('🏡 Neighbour (Flat {{flat}})', { flat: p.flatCode || t('Resident') }) : t('👤 External ({{type}})', { type: p.accountType })}
                  </Text>
=======
    const getCategory = (p) => {
        const role = String(p.role || p.serviceRole || '').toLowerCase();
        const cat = String(p.category || p.rawCategory || '').toUpperCase();
        if (role === 'plumber' || cat.includes('PLUMB')) return 'PLUMBER';
        if (role === 'electrician' || cat.includes('ELECTRIC')) return 'ELECTRICIAN';
        if (role === 'security' || cat.includes('SECURITY')) return 'SECURITY';
        if (role === 'housekeeping' || cat.includes('HOUSEKEEP')) return 'HOUSEKEEPING';
        if (role === 'other' || cat === 'OTHER' || cat.includes('MAINTENANCE')) return 'OTHER';
        if (role === 'tutor_external' || cat.includes('TUTOR') || cat.includes('EDUCATION')) return 'TUTOR';
        return 'MAID';
    };

    const countByCat = (key) => providers.filter((p) => getCategory(p) === key).length;
    const maidCount = countByCat('MAID');
    const tutorCount = countByCat('TUTOR');
    const plumberCount = countByCat('PLUMBER');
    const electricianCount = countByCat('ELECTRICIAN');
    const securityCount = countByCat('SECURITY');
    const housekeepingCount = countByCat('HOUSEKEEPING');
    const otherCount = countByCat('OTHER');

    const filteredProviders = providers.filter((p) => {
        const cat = getCategory(p);
        if (activeFilter !== 'ALL' && cat !== activeFilter) return false;

        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return (
            String(p.name || '').toLowerCase().includes(q) ||
            String(p.username || '').toLowerCase().includes(q) ||
            String(p.phone || '').toLowerCase().includes(q) ||
            cat.toLowerCase().includes(q)
        );
    });

    const filterPills = [
        { key: 'ALL', label: `${t('All')} (${providers.length})` },
        { key: 'MAID', label: `${t('Maid')} (${maidCount})` },
        { key: 'TUTOR', label: `${t('Tutor')} (${tutorCount})` },
        { key: 'PLUMBER', label: `${t('Plumber')} (${plumberCount})` },
        { key: 'ELECTRICIAN', label: `${t('Electrician')} (${electricianCount})` },
        { key: 'SECURITY', label: `${t('Security')} (${securityCount})` },
        { key: 'HOUSEKEEPING', label: `${t('Housekeeping')} (${housekeepingCount})` },
        { key: 'OTHER', label: `${t('Other')} (${otherCount})` },
    ];

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={['#0284C7']} />}
        >
            <View style={styles.innerWrap}>
                <View style={[styles.heroCard, isDeleteMode && styles.heroCardDelete]}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroTextCol}>
                            <Text style={styles.heroEyebrow}>
                                {isDeleteMode ? t('SERVICEHUB • DELETE PROVIDER') : t('SERVICEHUB • VIEW PROVIDERS')}
                            </Text>
                            <Text style={styles.heroTitle}>
                                {isDeleteMode ? t('Delete Service Providers') : t('All Service Providers')}
                            </Text>
                            <Text style={styles.heroSub}>
                                {isDeleteMode
                                    ? t('Filter Maid, Tutor, Plumber, Electrician, or other accounts and delete them permanently from the database.')
                                    : t('Browse all registered Maid, Tutor, Plumber, Electrician, and maintenance providers in your society.')}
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
                            <Text style={styles.statValue}>{maidCount}</Text>
                            <Text style={styles.statLabel}>{t('Maid')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{tutorCount}</Text>
                            <Text style={styles.statLabel}>{t('Tutor')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{plumberCount}</Text>
                            <Text style={styles.statLabel}>{t('Plumber')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{electricianCount}</Text>
                            <Text style={styles.statLabel}>{t('Electrician')}</Text>
                        </View>
                    </View>
>>>>>>> Stashed changes
                </View>
                <Chip compact style={{
                    backgroundColor: p.status === 'VERIFIED' ? '#C8E6C9' : isSuspended ? '#FFCDD2' : '#FFF9C4',
                }}>
                  {t(p.status)}
                </Chip>
              </View>

              <Divider />

              <View style={styles.infoRow}>
                <Text variant="bodySmall" style={styles.label}>{t('Category:')}</Text>
                <Text variant="bodyMedium" style={{ fontWeight: '600' }}>{p.categorySlug}</Text>
              </View>

<<<<<<< Updated upstream
              <View style={styles.infoRow}>
                <Text variant="bodySmall" style={styles.label}>{t('Rating & Trust:')}</Text>
                <Text variant="bodySmall">
                  ★ {p.averageRating?.toFixed(1) || '5.0'} ({t('{{count}} reviews', { count: p.ratingCount ?? 0 })}) • {t('Trust: {{score}}%', { score: p.trustScore ?? 100 })}
                </Text>
              </View>

              {p.accessExpiresAt && (<View style={styles.infoRow}>
                  <Text variant="bodySmall" style={styles.label}>{t('Access Expiry:')}</Text>
                  <Text variant="bodySmall" style={{ color: '#E65100' }}>
                    {new Date(p.accessExpiresAt).toLocaleDateString()}
                  </Text>
                </View>)}
=======
                {isLoading ? (
                    <View style={styles.loadingBox}>
                        <ActivityIndicator size="large" color={isDeleteMode ? '#DC2626' : '#0284C7'} />
                    </View>
                ) : filteredProviders.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <View style={styles.emptyIconWrap}>
                            <MaterialCommunityIcons name="account-search-outline" size={30} color="#64748B" />
                        </View>
                        <Text style={styles.emptyTitle}>{t('No Providers Found')}</Text>
                        <Text style={styles.emptySub}>{t('Try adjusting your search or category filter.')}</Text>
                    </View>
                ) : (
                    <View style={styles.cardsGrid}>
                        {filteredProviders.map((p) => {
                            const pid = p._id || p.id;
                            const cat = getCategory(p);
                            const meta = CATEGORY_META[cat] || CATEGORY_META.OTHER;
                            const accent = meta.color;
                            const iconBg = meta.bg;
                            const isBusy = deletingId === pid && deleteMutation.isPending;

                            return (
                                <View
                                    key={pid}
                                    style={[styles.providerCard, { borderLeftColor: isDeleteMode ? '#DC2626' : accent }]}
                                >
                                    <View style={styles.cardHeader}>
                                        <View style={styles.identityRow}>
                                            <View style={[styles.avatarCircle, { backgroundColor: iconBg }]}>
                                                <MaterialCommunityIcons
                                                    name={meta.icon}
                                                    size={21}
                                                    color={accent}
                                                />
                                            </View>
                                            <View style={styles.nameCol}>
                                                <Text style={styles.providerName}>{p.name}</Text>
                                                <Text style={[styles.providerType, { color: accent }]}>
                                                    {t(meta.label)}
                                                    {p.username ? ` • @${p.username}` : ''}
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={[styles.statusBadge, { backgroundColor: iconBg }]}>
                                            <Text style={[styles.statusBadgeText, { color: accent }]}>
                                                {t(meta.badge)}
                                            </Text>
                                        </View>
                                    </View>
>>>>>>> Stashed changes

              <View style={styles.btnRow}>
                
                {isTemporary && (<Button mode="contained" buttonColor="#F57F17" compact onPress={() => handleConvert(p)}>
                    {t('Convert to Permanent')}
                  </Button>)}

                
                {!isSuspended ? (<Button mode="outlined" textColor="#D32F2F" compact onPress={() => suspendMutation.mutate({ profileId: p._id, action: 'SUSPEND' })}>
                    {t('Suspend')}
                  </Button>) : (<Button mode="contained" buttonColor="#2E7D32" compact onPress={() => suspendMutation.mutate({ profileId: p._id, action: 'ACTIVATE' })}>
                    {t('Reactivate')}
                  </Button>)}
              </View>
            </Card.Content>
          </Card>);
        })}
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f8f9fa' },
    content: { padding: 16, gap: 12 },
    header: { marginBottom: 4 },
    title: { fontWeight: '700', color: '#4A148C' },
    subtitle: { color: '#6A1B9A', marginTop: 2 },
    card: { borderRadius: 12, backgroundColor: '#ffffff', elevation: 2 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { color: '#757575' },
    btnRow: { flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' },
});
