import React, { useState, useCallback } from 'react';
import {
    View,
    StyleSheet,
    RefreshControl,
    ScrollView,
    TouchableOpacity,
    TextInput,
    Alert,
    Platform,
} from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { listSuppliers, deleteSupplier } from '../../../src/services/suppliers';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';

const AVATAR_TONES = [
    { bg: '#DBEAFE', text: '#1D4ED8' },
    { bg: '#DCFCE7', text: '#15803D' },
    { bg: '#F3E8FF', text: '#7E22CE' },
    { bg: '#FEF3C7', text: '#B45309' },
];

function getInitials(name) {
    const words = String(name || 'S').trim().split(/\s+/).filter(Boolean);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
}

export default function SuppliersListScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');
    const [actionError, setActionError] = useState('');

    const { data, isLoading, isError, refetch, isFetching } = useQuery({
        queryKey: ['suppliers'],
        queryFn: () => listSuppliers(),
    });

    const deleteMutation = useMutation({
        mutationFn: (id) => deleteSupplier(id),
        onSuccess: () => {
            setActionError('');
            queryClient.invalidateQueries({ queryKey: ['suppliers'] });
        },
        onError: (err) => {
            const msg =
                err?.response?.data?.message ||
                err?.response?.data?.error ||
                t('Failed to remove supplier.');
            setActionError(msg);
            if (Platform.OS !== 'web') Alert.alert(t('Error'), msg);
        },
    });

    useFocusEffect(
        useCallback(() => {
            refetch();
        }, [refetch])
    );

    const suppliers = data?.suppliers ?? [];
    const filteredSuppliers = suppliers.filter((s) => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return String(s.businessName || '').toLowerCase().includes(q);
    });

    const gstCount = suppliers.filter((s) => Boolean(s.gstNumber)).length;

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={
                <RefreshControl
                    refreshing={isFetching && !isLoading}
                    onRefresh={refetch}
                    colors={['#1D4ED8']}
                />
            }
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroTextCol}>
                            <Text style={styles.heroEyebrow}>
                                {t('BULK ORDERS • SUPPLIER DIRECTORY')}
                            </Text>
                            <Text style={styles.heroTitle}>{t('Manage Suppliers')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Onboard wholesale partners and manage bulk order suppliers for your society.')}
                            </Text>
                        </View>
                        <View style={styles.heroBtnsCol}>
                            <TouchableOpacity
                                style={styles.addHeroBtn}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/suppliers/create')}
                            >
                                <MaterialCommunityIcons name="plus" size={16} color="#1E40AF" />
                                <Text style={styles.addHeroBtnText}>{t('Add Supplier')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.refreshBtn}
                                activeOpacity={0.85}
                                onPress={() => refetch()}
                                disabled={isFetching}
                            >
                                {isFetching && !isLoading ? (
                                    <ActivityIndicator size={14} color="#DBEAFE" />
                                ) : (
                                    <MaterialCommunityIcons name="refresh" size={16} color="#DBEAFE" />
                                )}
                                <Text style={styles.refreshBtnText}>{t('Refresh')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View style={styles.statsGrid}>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{data?.total ?? suppliers.length}</Text>
                            <Text style={styles.statLabel}>{t('Total Suppliers')}</Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{gstCount}</Text>
                            <Text style={styles.statLabel}>{t('GST On File')}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.filterPanel}>
                    <View style={styles.searchBox}>
                        <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
                        <TextInput
                            style={styles.searchInput}
                            placeholder={t('Search suppliers by business name...')}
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
                </View>

                {actionError ? (
                    <View style={styles.errorBanner}>
                        <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626" />
                        <Text style={styles.errorBannerText}>{actionError}</Text>
                    </View>
                ) : null}

                {isLoading ? (
                    <View style={styles.stateCard}>
                        <ActivityIndicator size="large" color="#1D4ED8" />
                        <Text style={styles.stateSub}>{t('Loading suppliers…')}</Text>
                    </View>
                ) : isError ? (
                    <View style={styles.stateCard}>
                        <View style={[styles.stateIconWrap, { backgroundColor: '#FEE2E2' }]}>
                            <MaterialCommunityIcons name="alert-circle-outline" size={30} color="#DC2626" />
                        </View>
                        <Text style={styles.stateTitle}>{t('Failed to Load Suppliers')}</Text>
                        <Text style={styles.stateSub}>{t('Please check your connection and try again.')}</Text>
                        <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
                            <Text style={styles.retryBtnText}>{t('Retry')}</Text>
                        </TouchableOpacity>
                    </View>
                ) : filteredSuppliers.length === 0 ? (
                    <View style={styles.stateCard}>
                        <View style={[styles.stateIconWrap, { backgroundColor: '#EFF6FF' }]}>
                            <MaterialCommunityIcons name="storefront-outline" size={30} color="#1D4ED8" />
                        </View>
                        <Text style={styles.stateTitle}>{t('No Suppliers Found')}</Text>
                        <Text style={styles.stateSub}>
                            {searchQuery
                                ? t('Try clearing your search query.')
                                : t('Add a wholesale supplier to start launching bulk deals.')}
                        </Text>
                        <TouchableOpacity
                            style={styles.retryBtn}
                            onPress={() => router.push('/(app)/suppliers/create')}
                        >
                            <Text style={styles.retryBtnText}>{t('+ Add Supplier')}</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={styles.directoryCard}>
                        <View style={styles.directoryHeader}>
                            <Text style={styles.directoryTitle}>{t('Onboarded Suppliers')}</Text>
                            <View style={styles.countPill}>
                                <Text style={styles.countPillText}>
                                    {filteredSuppliers.length}{' '}
                                    {filteredSuppliers.length === 1 ? t('partner') : t('partners')}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.listStack}>
                            {filteredSuppliers.map((supplier, idx) => {
                                const sid = supplier._id || supplier.id;
                                const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
                                return (
                                    <View key={sid} style={styles.supplierRow}>
                                        <TouchableOpacity
                                            activeOpacity={0.8}
                                            style={styles.rowLeft}
                                            onPress={() => router.push(`/(app)/suppliers/${sid}`)}
                                        >
                                            <View style={[styles.avatarBox, { backgroundColor: tone.bg }]}>
                                                <Text style={[styles.avatarText, { color: tone.text }]}>
                                                    {getInitials(supplier.businessName)}
                                                </Text>
                                            </View>
                                            <View style={styles.rowTitleWrap}>
                                                <TranslatedText style={styles.businessName} numberOfLines={1}>
                                                    {supplier.businessName}
                                                </TranslatedText>
                                                <View style={styles.activeTagRow}>
                                                    <View style={styles.activeDot} />
                                                    <Text style={styles.activeSubText}>{t('Active Partner')}</Text>
                                                </View>
                                            </View>
                                        </TouchableOpacity>

                                        <View style={styles.rowActions}>
                                            <TouchableOpacity
                                                style={styles.viewBtn}
                                                activeOpacity={0.85}
                                                onPress={() => router.push(`/(app)/suppliers/${sid}`)}
                                            >
                                                <Text style={styles.viewBtnText}>{t('View Details')}</Text>
                                                <MaterialCommunityIcons name="chevron-right" size={16} color="#1D4ED8" />
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={styles.removeBtn}
                                                activeOpacity={0.85}
                                                disabled={deleteMutation.isPending}
                                                onPress={() => {
                                                    if (Platform.OS === 'web') {
                                                        deleteMutation.mutate(sid);
                                                    } else {
                                                        Alert.alert(
                                                            t('Remove Supplier'),
                                                            t('Remove "{{name}}"?', { name: supplier.businessName }),
                                                            [
                                                                { text: t('Cancel'), style: 'cancel' },
                                                                {
                                                                    text: t('Remove'),
                                                                    style: 'destructive',
                                                                    onPress: () => deleteMutation.mutate(sid),
                                                                },
                                                            ]
                                                        );
                                                    }
                                                }}
                                            >
                                                <MaterialCommunityIcons name="delete-outline" size={16} color="#DC2626" />
                                                <Text style={styles.removeBtnText}>{t('Remove')}</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    </View>
                )}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 60 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1D4ED8',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 },
    heroTextCol: { flex: 1, minWidth: 220 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1 },
    heroTitle: { fontSize: 24, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 4, lineHeight: 19 },
    heroBtnsCol: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    addHeroBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 13,
        paddingVertical: 9,
        borderRadius: 10,
    },
    addHeroBtnText: { color: '#1E40AF', fontSize: 13, fontWeight: '800' },
    refreshBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.16)',
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 10,
    },
    refreshBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    statTile: {
        flexGrow: 1,
        flexBasis: 140,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
    },
    statValue: { fontSize: 22, fontWeight: '900', color: '#FFFFFF' },
    statLabel: { fontSize: 12, color: '#DBEAFE', fontWeight: '600', marginTop: 2 },

    filterPanel: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderRadius: 11,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 12,
        height: 44,
        gap: 8,
    },
    searchInput: { flex: 1, fontSize: 14, color: '#0F172A' },

    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 12,
        padding: 12,
    },
    errorBannerText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#B91C1C' },

    stateCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    stateIconWrap: { width: 58, height: 58, borderRadius: 29, justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
    stateTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    stateSub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 340 },
    retryBtn: { backgroundColor: '#1D4ED8', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10, marginTop: 6 },
    retryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },

    directoryCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    directoryHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 2,
    },
    directoryTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    countPill: {
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    countPillText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },

    listStack: { gap: 10 },
    supplierRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
        backgroundColor: '#F8FAFC',
        borderRadius: 13,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 220 },
    avatarBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: { fontSize: 15, fontWeight: '900' },
    rowTitleWrap: { flex: 1, gap: 3 },
    businessName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    activeTagRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    activeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#16A34A' },
    activeSubText: { fontSize: 12, fontWeight: '600', color: '#15803D' },

    rowActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    viewBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    viewBtnText: { fontSize: 12, fontWeight: '800', color: '#1D4ED8' },
    removeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderRadius: 10,
    },
    removeBtnText: { fontSize: 12, fontWeight: '800', color: '#DC2626' },
});
