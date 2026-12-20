import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, RefreshControl, TouchableOpacity, TextInput, Modal } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getAllAdminProviders, removeAdminProvider } from '../../../../src/services/service-hub-admin';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../../src/components/TranslatedText';

const CATEGORY_META = {
    MAID: { label: 'Maid', badge: 'MAID', icon: 'broom', color: '#D97706', bg: '#FFFBEB' },
    TUTOR: { label: 'Tutor', badge: 'TUTOR', icon: 'school', color: '#15803D', bg: '#F0FDF4' },
    PLUMBER: { label: 'Plumber', badge: 'PLUMBER', icon: 'pipe-wrench', color: '#0284C7', bg: '#E0F2FE' },
    ELECTRICIAN: { label: 'Electrician', badge: 'ELECTRICIAN', icon: 'lightning-bolt', color: '#EA580C', bg: '#FFF7ED' },
    SECURITY: { label: 'Security', badge: 'SECURITY', icon: 'shield-account', color: '#4F46E5', bg: '#EEF2FF' },
    HOUSEKEEPING: { label: 'Housekeeping', badge: 'HOUSEKEEPING', icon: 'spray-bottle', color: '#059669', bg: '#ECFDF5' },
    OTHER: { label: 'Other', badge: 'OTHER', icon: 'wrench', color: '#475569', bg: '#F1F5F9' },
};

export default function AdminAllProvidersScreen({ defaultTitle } = {}) {
    const { t } = useTranslation();
    const params = useLocalSearchParams();
    const navigation = useNavigation();
    const queryClient = useQueryClient();
    const isDeleteMode = params?.mode === 'delete';

    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('ALL');
    const [deletingId, setDeletingId] = useState(null);
    const [confirmTarget, setConfirmTarget] = useState(null);
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    React.useLayoutEffect(() => {
        navigation.setOptions({
            title: isDeleteMode ? t('Delete Provider') : t(defaultTitle || 'View Providers'),
        });
    }, [defaultTitle, isDeleteMode, navigation, t]);

    const { data: providers = [], isLoading, isRefetching, refetch } = useQuery({
        queryKey: ['admin-all-providers'],
        queryFn: async () => {
            const res = await getAllAdminProviders();
            return Array.isArray(res.data) ? res.data : [];
        },
    });

    const deleteMutation = useMutation({
        mutationFn: async (providerId) => {
            setDeletingId(providerId);
            return removeAdminProvider(providerId);
        },
        onSuccess: () => {
            const removedName = confirmTarget?.name || t('Provider');
            setDeletingId(null);
            setConfirmTarget(null);
            setFeedback({
                type: 'success',
                text: `${removedName} ${t('has been permanently deleted from the database.')}`,
            });
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
        },
        onError: (err) => {
            setDeletingId(null);
            setConfirmTarget(null);
            setFeedback({
                type: 'error',
                text: err.response?.data?.message || err.response?.data?.error || err.message || t('Failed to delete provider.'),
            });
        },
    });

    const handleDelete = (p) => {
        setFeedback({ type: '', text: '' });
        setConfirmTarget(p);
    };

    const confirmDeleteNow = () => {
        if (!confirmTarget) return;
        const pid = confirmTarget._id || confirmTarget.id;
        deleteMutation.mutate(pid);
    };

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
                                {isDeleteMode ? t('SERVICEHUB • DELETE PROVIDER') : t('SERVICEHUB • MANAGE PROVIDERS')}
                            </Text>
                            <Text style={styles.heroTitle}>
                                {isDeleteMode ? t('Delete Service Providers') : t(defaultTitle || 'All Service Providers')}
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
                </View>

                <View style={styles.filterPanel}>
                    <View style={styles.searchBox}>
                        <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
                        <TextInput
                            style={styles.searchInput}
                            placeholder={t('Search by name, username, or phone...')}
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
                                    style={[
                                        styles.filterPill,
                                        active && (isDeleteMode ? styles.filterPillDeleteActive : styles.filterPillActive),
                                    ]}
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

                {feedback.text ? (
                    <View
                        style={[
                            styles.feedbackBanner,
                            feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
                        ]}
                    >
                        <MaterialCommunityIcons
                            name={feedback.type === 'error' ? 'alert-circle-outline' : 'check-circle-outline'}
                            size={18}
                            color={feedback.type === 'error' ? '#B91C1C' : '#15803D'}
                        />
                        <Text
                            style={[
                                styles.feedbackText,
                                { color: feedback.type === 'error' ? '#B91C1C' : '#15803D' },
                            ]}
                        >
                            {feedback.text}
                        </Text>
                    </View>
                ) : null}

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
                                                <TranslatedText style={styles.providerName}>{p.name}</TranslatedText>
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

                                    <View style={styles.infoGrid}>
                                        <View style={styles.infoTile}>
                                            <Text style={styles.infoLabel}>{t('Phone')}</Text>
                                            <Text style={styles.infoVal} numberOfLines={1}>
                                                {p.phone || '-'}
                                            </Text>
                                        </View>
                                        <View style={styles.infoTile}>
                                            <Text style={styles.infoLabel}>{t('Experience')}</Text>
                                            <Text style={styles.infoVal}>
                                                {p.experienceYears || 0} {t('yrs')}
                                            </Text>
                                        </View>
                                        <View style={styles.infoTile}>
                                            <Text style={styles.infoLabel}>{t('Hours')}</Text>
                                            <Text style={styles.infoVal} numberOfLines={1}>
                                                {p.workingHours || '08:00 - 18:00'}
                                            </Text>
                                        </View>
                                    </View>

                                    {isDeleteMode ? (
                                        <View style={styles.btnRow}>
                                            <TouchableOpacity
                                                style={[styles.deleteBtn, isBusy && styles.deleteBtnDisabled]}
                                                activeOpacity={0.85}
                                                disabled={isBusy}
                                                onPress={() => handleDelete(p)}
                                            >
                                                {isBusy ? (
                                                    <ActivityIndicator size={15} color="#FFFFFF" />
                                                ) : (
                                                    <MaterialCommunityIcons name="trash-can-outline" size={16} color="#FFFFFF" />
                                                )}
                                                <Text style={styles.deleteBtnText}>
                                                    {isBusy ? t('Deleting...') : t('Delete Provider')}
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    ) : null}
                                </View>
                            );
                        })}
                    </View>
                )}
            </View>

            <Modal
                visible={!!confirmTarget}
                transparent
                animationType="fade"
                onRequestClose={() => !deleteMutation.isPending && setConfirmTarget(null)}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalTopRow}>
                            <View style={styles.modalWarnCircle}>
                                <MaterialCommunityIcons name="alert-outline" size={26} color="#DC2626" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.modalEyebrow}>{t('CONFIRM ACCOUNT REMOVAL')}</Text>
                                <Text style={styles.modalTitle}>{t('Delete Service Provider?')}</Text>
                            </View>
                        </View>

                        {confirmTarget ? (() => {
                            const catKey = getCategory(confirmTarget);
                            const catMeta = CATEGORY_META[catKey] || CATEGORY_META.OTHER;
                            return (
                                <View style={styles.modalSummaryBox}>
                                    <View style={styles.modalSummaryRow}>
                                        <TranslatedText style={styles.modalProviderName}>{confirmTarget.name}</TranslatedText>
                                        <View style={[styles.modalCatBadge, { backgroundColor: catMeta.bg }]}>
                                            <Text style={[styles.modalCatText, { color: catMeta.color }]}>
                                                {t(catMeta.label)}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={styles.modalProviderMeta}>
                                        {confirmTarget.username ? `@${confirmTarget.username}` : ''}
                                        {confirmTarget.username && confirmTarget.phone ? ' • ' : ''}
                                        {confirmTarget.phone || ''}
                                    </Text>
                                </View>
                            );
                        })() : null}

                        <Text style={styles.modalBodyText}>
                            {t('This will permanently delete the provider profile and revoke their login account from the database. This action cannot be undone.')}
                        </Text>

                        <View style={styles.modalActionsRow}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                activeOpacity={0.85}
                                disabled={deleteMutation.isPending}
                                onPress={() => setConfirmTarget(null)}
                            >
                                <Text style={styles.modalCancelText}>{t('Cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalDeleteBtn, deleteMutation.isPending && styles.deleteBtnDisabled]}
                                activeOpacity={0.85}
                                disabled={deleteMutation.isPending}
                                onPress={confirmDeleteNow}
                            >
                                {deleteMutation.isPending ? (
                                    <ActivityIndicator size={16} color="#FFFFFF" />
                                ) : (
                                    <MaterialCommunityIcons name="trash-can-outline" size={17} color="#FFFFFF" />
                                )}
                                <Text style={styles.modalDeleteText}>
                                    {deleteMutation.isPending ? t('Deleting...') : t('Yes, Delete Account')}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 940, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#0C4A6E',
        borderRadius: 20,
        padding: 18,
        gap: 14,
    },
    heroCardDelete: {
        backgroundColor: '#7F1D1D',
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroTextCol: { flex: 1, gap: 4 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1, color: '#BAE6FD' },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#E0F2FE', lineHeight: 19 },
    refreshBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    refreshBtnText: { fontSize: 12.5, fontWeight: '700', color: '#F0F9FF' },
    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    statTile: {
        flex: 1,
        minWidth: 100,
        backgroundColor: 'rgba(255,255,255,0.12)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    statValue: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
    statLabel: { fontSize: 11, fontWeight: '600', color: '#BAE6FD', marginTop: 2 },
    filterPanel: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        padding: 12,
        gap: 10,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingHorizontal: 12,
        minHeight: 42,
    },
    searchInput: { flex: 1, fontSize: 13.5, color: '#0F172A', paddingVertical: 6 },
    filterPillsRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
    filterPill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterPillActive: { backgroundColor: '#0284C7', borderColor: '#0284C7' },
    filterPillDeleteActive: { backgroundColor: '#DC2626', borderColor: '#DC2626' },
    filterPillText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF' },
    loadingBox: { paddingVertical: 48, alignItems: 'center' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        padding: 28,
        alignItems: 'center',
        gap: 8,
    },
    emptyIconWrap: {
        width: 56,
        height: 56,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },
    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    providerCard: {
        flex: 1,
        minWidth: 250,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        padding: 16,
        gap: 12,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    identityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    avatarCircle: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    nameCol: { flex: 1 },
    providerName: { fontSize: 15.5, fontWeight: '800', color: '#0F172A' },
    providerType: { fontSize: 12, fontWeight: '700', marginTop: 2 },
    statusBadge: { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    infoTile: {
        flex: 1,
        minWidth: 92,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        padding: 9,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    infoLabel: { fontSize: 10.5, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
    infoVal: { fontSize: 12.5, fontWeight: '700', color: '#0F172A', marginTop: 2 },
    btnRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
    deleteBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#DC2626',
        borderRadius: 10,
        paddingVertical: 11,
    },
    deleteBtnDisabled: { opacity: 0.7 },
    deleteBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
    feedbackBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
    },
    feedbackSuccess: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    feedbackError: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    feedbackText: { flex: 1, fontSize: 13, fontWeight: '700' },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.58)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 18,
    },
    modalCard: {
        width: '100%',
        maxWidth: 440,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
        shadowColor: '#0F172A',
        shadowOpacity: 0.22,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
        elevation: 6,
    },
    modalTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    modalWarnCircle: {
        width: 46,
        height: 46,
        borderRadius: 14,
        backgroundColor: '#FEE2E2',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalEyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8, color: '#DC2626' },
    modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A', marginTop: 1 },
    modalSummaryBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
        gap: 4,
    },
    modalSummaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    modalProviderName: { fontSize: 15, fontWeight: '800', color: '#0F172A', flex: 1 },
    modalCatBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    modalCatText: { fontSize: 11, fontWeight: '800' },
    modalProviderMeta: { fontSize: 12.5, color: '#64748B', fontWeight: '600' },
    modalBodyText: { fontSize: 13, color: '#475569', lineHeight: 19 },
    modalActionsRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
    modalCancelBtn: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    modalCancelText: { fontSize: 13.5, fontWeight: '800', color: '#475569' },
    modalDeleteBtn: {
        flex: 1.4,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: '#DC2626',
    },
    modalDeleteText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
});
