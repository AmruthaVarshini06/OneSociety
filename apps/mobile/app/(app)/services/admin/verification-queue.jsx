import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl, TouchableOpacity, TextInput as RNTextInput } from 'react-native';
import { Text, Button, TextInput, Dialog, Portal, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getVerificationQueue } from '../../../../src/services/service-hub-admin';
import { reviewProvider } from '../../../../src/services/service-hub-providers';
import { useTranslation } from 'react-i18next';

export default function ProviderApprovalsScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [rejectDialogVisible, setRejectDialogVisible] = useState(false);
    const [selectedProviderId, setSelectedProviderId] = useState(null);
    const [rejectNote, setRejectNote] = useState('');
    const [typeFilter, setTypeFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');

    const { data: queue = [], isLoading, isRefetching, refetch } = useQuery({
        queryKey: ['admin-verification-queue'],
        queryFn: async () => {
            const res = await getVerificationQueue();
            return Array.isArray(res.data) ? res.data : [];
        },
    });

    const reviewMutation = useMutation({
        mutationFn: async ({ providerId, decision, notes }) => {
            return reviewProvider(providerId, { decision, notes: notes || '' });
        },
        onSuccess: (_, vars) => {
            setRejectDialogVisible(false);
            setRejectNote('');
            setSelectedProviderId(null);
            queryClient.invalidateQueries({ queryKey: ['admin-verification-queue'] });
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            Alert.alert(
                t('Status Updated'),
                vars.decision === 'APPROVE'
                    ? t('Provider has been approved and is now active in the society directory!')
                    : t('Provider application has been rejected with feedback.')
            );
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message || err.message);
        },
    });

    const isNeighbourProvider = (p) =>
        p.providerType === 'INTERNAL' || p.account_type === 'RESIDENT' || p.account_type === 'INTERNAL';

    const neighbourCount = queue.filter(isNeighbourProvider).length;
    const externalCount = queue.filter((p) => !isNeighbourProvider(p)).length;

    const filteredQueue = queue.filter((p) => {
        const neighbour = isNeighbourProvider(p);
        if (typeFilter === 'INTERNAL' && !neighbour) return false;
        if (typeFilter === 'EXTERNAL' && neighbour) return false;
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return (
            String(p.name || '').toLowerCase().includes(q) ||
            String(p.categorySlug || p.category || '').toLowerCase().includes(q) ||
            String(p.phone || '').toLowerCase().includes(q)
        );
    });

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
                            <Text style={styles.heroEyebrow}>{t('SKILLS MARKETPLACE • PRESIDENT CONTROL')}</Text>
                            <Text style={styles.heroTitle}>{t('Provider Approvals')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Review new provider applications and approve them to appear in the society directory.')}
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
                            <Text style={styles.statValue}>{queue.length}</Text>
                            <Text style={styles.statLabel}>{t('Pending Approval')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{neighbourCount}</Text>
                            <Text style={styles.statLabel}>{t('Neighbours')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{externalCount}</Text>
                            <Text style={styles.statLabel}>{t('External Providers')}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.quickNavRow}>
                    <TouchableOpacity
                        style={styles.quickNavCard}
                        activeOpacity={0.85}
                        onPress={() => router.push('/(app)/services/admin/providers')}
                    >
                        <View style={[styles.quickNavIcon, { backgroundColor: '#E0F2FE' }]}>
                            <MaterialCommunityIcons name="account-group-outline" size={20} color="#0369A1" />
                        </View>
                        <View style={styles.quickNavTextCol}>
                            <Text style={styles.quickNavTitle}>{t('Manage All Providers')}</Text>
                            <Text style={styles.quickNavSub}>{t('View approved, active, and suspended providers')}</Text>
                        </View>
                        <MaterialCommunityIcons name="chevron-right" size={20} color="#94A3B8" />
                    </TouchableOpacity>
                </View>

                {queue.length > 0 ? (
                    <View style={styles.filterPanel}>
                        <View style={styles.searchBox}>
                            <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
                            <RNTextInput
                                style={styles.searchInput}
                                placeholder={t('Search by provider name, category, or phone...')}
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
                        <View style={styles.filterPillsRow}>
                            {[
                                { key: 'ALL', label: t('All ({{count}})', { count: queue.length }) },
                                { key: 'INTERNAL', label: t('Neighbours ({{count}})', { count: neighbourCount }) },
                                { key: 'EXTERNAL', label: t('External ({{count}})', { count: externalCount }) },
                            ].map((pill) => {
                                const active = typeFilter === pill.key;
                                return (
                                    <TouchableOpacity
                                        key={pill.key}
                                        style={[styles.filterPill, active && styles.filterPillActive]}
                                        onPress={() => setTypeFilter(pill.key)}
                                    >
                                        <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                                            {pill.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                ) : null}

                {isLoading ? (
                    <View style={styles.loadingBox}>
                        <ActivityIndicator size="large" color="#0284C7" />
                    </View>
                ) : filteredQueue.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <View style={styles.emptyIconWrap}>
                            <MaterialCommunityIcons name="check-decagram-outline" size={34} color="#15803D" />
                        </View>
                        <Text style={styles.emptyTitle}>
                            {queue.length === 0 ? t('All Providers Reviewed') : t('No Matching Providers')}
                        </Text>
                        <Text style={styles.emptySub}>
                            {queue.length === 0
                                ? t('No providers are waiting for approval right now. New provider applications will appear here.')
                                : t('Try clearing your search or switching filter tabs.')}
                        </Text>
                        <TouchableOpacity
                            style={styles.emptyActionBtn}
                            activeOpacity={0.85}
                            onPress={() => router.push('/(app)/services/admin/providers')}
                        >
                            <MaterialCommunityIcons name="account-check-outline" size={17} color="#FFFFFF" />
                            <Text style={styles.emptyActionText}>{t('Browse Approved Providers')}</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    filteredQueue.map((p) => {
                        const pid = p._id || p.id;
                        const isNeighbour = isNeighbourProvider(p);
                        const categoryLabel = p.categorySlug || p.category || t('General');
                        const expYears = p.experienceYears ?? p.experience_years ?? 0;
                        const bioText = p.bio || p.description || t('No bio provided');
                        const acctType = p.accountType || p.account_type || t('Service');
                        return (
                            <View key={pid} style={styles.providerCard}>
                                <View style={styles.providerHeader}>
                                    <View style={styles.providerIdentity}>
                                        <View style={[styles.avatarCircle, { backgroundColor: isNeighbour ? '#DBEAFE' : '#FEF3C7' }]}>
                                            <MaterialCommunityIcons
                                                name={isNeighbour ? 'home-account' : 'account-wrench-outline'}
                                                size={22}
                                                color={isNeighbour ? '#1D4ED8' : '#B45309'}
                                            />
                                        </View>
                                        <View style={styles.providerTitleCol}>
                                            <Text style={styles.providerName}>{p.name}</Text>
                                            <Text style={styles.providerTypeText}>
                                                {isNeighbour
                                                    ? t('Neighbour • Flat {{flat}}', { flat: p.flatCode || t('Resident') })
                                                    : t('External Provider • {{type}}', { type: acctType })}
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={styles.pendingBadge}>
                                        <Text style={styles.pendingBadgeText}>{t('Pending Approval')}</Text>
                                    </View>
                                </View>

                                <View style={styles.metaGrid}>
                                    <View style={styles.metaCell}>
                                        <Text style={styles.metaLabel}>{t('Category')}</Text>
                                        <Text style={styles.metaValue}>{categoryLabel}</Text>
                                    </View>
                                    <View style={styles.metaCell}>
                                        <Text style={styles.metaLabel}>{t('Phone')}</Text>
                                        <Text style={styles.metaValue}>{p.phone}</Text>
                                    </View>
                                    <View style={styles.metaCell}>
                                        <Text style={styles.metaLabel}>{t('Experience')}</Text>
                                        <Text style={styles.metaValue}>
                                            {t('{{years}} years', { years: expYears })}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.bioBox}>
                                    <Text style={styles.bioLabel}>{t('Bio & Background')}</Text>
                                    <Text style={styles.bioText}>{bioText}</Text>
                                </View>

                                {p.optionsOffered && p.optionsOffered.length > 0 ? (
                                    <View style={styles.optsWrap}>
                                        {p.optionsOffered.map((opt, i) => (
                                            <View key={i} style={styles.optPill}>
                                                <Text style={styles.optPillText}>{opt}</Text>
                                            </View>
                                        ))}
                                    </View>
                                ) : null}

                                <View style={styles.actionRow}>
                                    <TouchableOpacity
                                        style={styles.rejectBtn}
                                        activeOpacity={0.85}
                                        onPress={() => {
                                            setSelectedProviderId(pid);
                                            setRejectDialogVisible(true);
                                        }}
                                    >
                                        <MaterialCommunityIcons name="close-circle-outline" size={17} color="#DC2626" />
                                        <Text style={styles.rejectBtnText}>{t('Reject')}</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={styles.approveBtn}
                                        activeOpacity={0.85}
                                        disabled={reviewMutation.isPending && selectedProviderId === pid}
                                        onPress={() => {
                                            setSelectedProviderId(pid);
                                            reviewMutation.mutate({ providerId: pid, decision: 'APPROVE' });
                                        }}
                                    >
                                        {reviewMutation.isPending && selectedProviderId === pid ? (
                                            <ActivityIndicator size={16} color="#FFFFFF" />
                                        ) : (
                                            <MaterialCommunityIcons name="check-circle-outline" size={17} color="#FFFFFF" />
                                        )}
                                        <Text style={styles.approveBtnText}>{t('Approve Provider')}</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        );
                    })
                )}

                <Portal>
                    <Dialog visible={rejectDialogVisible} onDismiss={() => setRejectDialogVisible(false)}>
                        <Dialog.Title>{t('Reject Provider Application')}</Dialog.Title>
                        <Dialog.Content style={{ gap: 10 }}>
                            <Text variant="bodySmall">
                                {t('Provide a short reason for rejecting this provider application.')}
                            </Text>
                            <TextInput
                                label={t('Rejection Reason / Note')}
                                value={rejectNote}
                                onChangeText={setRejectNote}
                                mode="outlined"
                                multiline
                                numberOfLines={3}
                                placeholder={t('e.g. Service category already covered or incomplete profile details...')}
                            />
                        </Dialog.Content>
                        <Dialog.Actions>
                            <Button onPress={() => setRejectDialogVisible(false)}>{t('Cancel')}</Button>
                            <Button
                                mode="contained"
                                buttonColor="#DC2626"
                                loading={reviewMutation.isPending}
                                disabled={!rejectNote.trim()}
                                onPress={() => {
                                    if (selectedProviderId) {
                                        reviewMutation.mutate({
                                            providerId: selectedProviderId,
                                            decision: 'REJECT',
                                            notes: rejectNote,
                                        });
                                    }
                                }}
                            >
                                {t('Confirm Rejection')}
                            </Button>
                        </Dialog.Actions>
                    </Dialog>
                </Portal>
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
    statValue: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    statLabel: { fontSize: 11, fontWeight: '600', color: '#E0F2FE', marginTop: 2 },

    quickNavRow: { flexDirection: 'row' },
    quickNavCard: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    quickNavIcon: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    quickNavTextCol: { flex: 1 },
    quickNavTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    quickNavSub: { fontSize: 12, color: '#64748B', marginTop: 1 },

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
    filterPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    emptyIconWrap: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 2,
    },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19, maxWidth: 480 },
    emptyActionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: '#0284C7',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 11,
        marginTop: 6,
    },
    emptyActionText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

    providerCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        borderLeftColor: '#0284C7',
        gap: 12,
    },
    providerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' },
    providerIdentity: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
    avatarCircle: { width: 44, height: 44, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
    providerTitleCol: { flex: 1 },
    providerName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    providerTypeText: { fontSize: 12, color: '#64748B', marginTop: 2 },
    pendingBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    pendingBadgeText: { fontSize: 11, fontWeight: '800', color: '#B45309' },

    metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    metaCell: {
        flex: 1,
        minWidth: 140,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    metaLabel: { fontSize: 11, fontWeight: '600', color: '#64748B' },
    metaValue: { fontSize: 13, fontWeight: '700', color: '#0F172A', marginTop: 2 },

    bioBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        padding: 11,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 3,
    },
    bioLabel: { fontSize: 11, fontWeight: '700', color: '#475569' },
    bioText: { fontSize: 13, color: '#334155', lineHeight: 18 },

    optsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    optPill: { backgroundColor: '#E0F2FE', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    optPillText: { fontSize: 11, fontWeight: '700', color: '#0369A1' },

    actionRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    rejectBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    rejectBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },
    approveBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: '#15803D',
    },
    approveBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
