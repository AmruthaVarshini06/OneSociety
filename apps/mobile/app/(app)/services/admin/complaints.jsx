import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl, TouchableOpacity, TextInput as RNTextInput } from 'react-native';
import { Text, Button, TextInput, Dialog, Portal, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getAdminComplaints, resolveComplaint } from '../../../../src/services/service-hub-admin';
import { useTranslation } from 'react-i18next';

export default function AdminComplaintsScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [dialogVisible, setDialogVisible] = useState(false);
    const [selectedComplaintId, setSelectedComplaintId] = useState(null);
    const [resolutionAction, setResolutionAction] = useState('RESOLVED');
    const [notes, setNotes] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');

    const { data: complaints = [], isLoading, isRefetching, isError, refetch } = useQuery({
        queryKey: ['admin-complaints-list'],
        queryFn: async () => {
            const res = await getAdminComplaints();
            return Array.isArray(res.data) ? res.data : [];
        },
        retry: 1,
    });

    const resolveMutation = useMutation({
        mutationFn: async () => {
            if (!selectedComplaintId) return;
            return resolveComplaint(selectedComplaintId, { status: resolutionAction, notes });
        },
        onSuccess: () => {
            setDialogVisible(false);
            setNotes('');
            setSelectedComplaintId(null);
            queryClient.invalidateQueries({ queryKey: ['admin-complaints-list'] });
            queryClient.invalidateQueries({ queryKey: ['admin-complaints-count'] });
            Alert.alert(
                t('Complaint Updated'),
                t('Complaint has been marked {{status}}.', { status: resolutionAction.toLowerCase() })
            );
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message || err.message);
        },
    });

    const openCount = complaints.filter((c) => c.status !== 'RESOLVED' && c.status !== 'DISMISSED').length;
    const resolvedCount = complaints.filter((c) => c.status === 'RESOLVED' || c.status === 'DISMISSED').length;

    const filteredComplaints = complaints.filter((c) => {
        const isClosed = c.status === 'RESOLVED' || c.status === 'DISMISSED';
        if (statusFilter === 'OPEN' && isClosed) return false;
        if (statusFilter === 'RESOLVED' && c.status !== 'RESOLVED') return false;
        if (statusFilter === 'DISMISSED' && c.status !== 'DISMISSED') return false;
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return (
            String(c.category || '').toLowerCase().includes(q) ||
            String(c.description || '').toLowerCase().includes(q) ||
            String(c.againstProviderId?.name || c.providerName || '').toLowerCase().includes(q)
        );
    });

    const filterPills = [
        { key: 'ALL', label: t('All ({{count}})', { count: complaints.length }) },
        { key: 'OPEN', label: t('Open ({{count}})', { count: openCount }) },
        { key: 'RESOLVED', label: t('Resolved') },
        { key: 'DISMISSED', label: t('Dismissed') },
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
                            <Text style={styles.heroEyebrow}>{t('SKILLS MARKETPLACE • GRIEVANCE DESK')}</Text>
                            <Text style={styles.heroTitle}>{t('Complaints & Grievances')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Investigate resident complaints against service providers and issue official rulings.')}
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
                            <Text style={styles.statValue}>{complaints.length}</Text>
                            <Text style={styles.statLabel}>{t('Total Complaints')}</Text>
                        </View>
                        <View style={[styles.statTile, openCount > 0 && styles.statTileAlert]}>
                            <Text style={[styles.statValue, openCount > 0 && styles.statValueAlert]}>{openCount}</Text>
                            <Text style={[styles.statLabel, openCount > 0 && styles.statLabelAlert]}>
                                {t('Open / Active')}
                            </Text>
                        </View>
                        <View style={styles.statTile}>
                            <Text style={styles.statValue}>{resolvedCount}</Text>
                            <Text style={styles.statLabel}>{t('Resolved / Closed')}</Text>
                        </View>
                    </View>
                </View>

                {complaints.length > 0 ? (
                    <View style={styles.filterPanel}>
                        <View style={styles.searchBox}>
                            <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
                            <RNTextInput
                                style={styles.searchInput}
                                placeholder={t('Search by category, provider, or description...')}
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
                            {filterPills.map((pill) => {
                                const active = statusFilter === pill.key;
                                return (
                                    <TouchableOpacity
                                        key={pill.key}
                                        style={[styles.filterPill, active && styles.filterPillActive]}
                                        onPress={() => setStatusFilter(pill.key)}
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
                ) : isError ? (
                    <View style={styles.emptyCard}>
                        <View style={[styles.emptyIconWrap, { backgroundColor: '#FEE2E2' }]}>
                            <MaterialCommunityIcons name="alert-circle-outline" size={30} color="#DC2626" />
                        </View>
                        <Text style={styles.emptyTitle}>{t('Could Not Load Complaints')}</Text>
                        <Text style={styles.emptySub}>{t('Please check your connection or session and try again.')}</Text>
                        <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
                            <Text style={styles.retryBtnText}>{t('Retry')}</Text>
                        </TouchableOpacity>
                    </View>
                ) : filteredComplaints.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <View style={styles.emptyIconWrap}>
                            <MaterialCommunityIcons name="shield-check-outline" size={32} color="#15803D" />
                        </View>
                        <Text style={styles.emptyTitle}>
                            {complaints.length === 0 ? t('No Open Complaints') : t('No Matching Complaints')}
                        </Text>
                        <Text style={styles.emptySub}>
                            {complaints.length === 0
                                ? t('Society residents have reported no active service provider issues.')
                                : t('Try clearing your search or switching filter tabs.')}
                        </Text>
                    </View>
                ) : (
                    filteredComplaints.map((c) => {
                        const cid = c._id || c.id;
                        const isResolved = c.status === 'RESOLVED' || c.status === 'DISMISSED';
                        const badgeBg = c.status === 'RESOLVED' ? '#DCFCE7' : c.status === 'DISMISSED' ? '#F1F5F9' : '#FEE2E2';
                        const badgeColor = c.status === 'RESOLVED' ? '#15803D' : c.status === 'DISMISSED' ? '#475569' : '#B91C1C';
                        const borderAccent = c.status === 'RESOLVED' ? '#16A34A' : c.status === 'DISMISSED' ? '#64748B' : '#DC2626';

                        return (
                            <View key={cid} style={[styles.complaintCard, { borderLeftColor: borderAccent }]}>
                                <View style={styles.cardHeader}>
                                    <View style={styles.cardTitleCol}>
                                        <Text style={styles.categoryTitle}>{c.category}</Text>
                                        <View style={styles.providerRow}>
                                            <MaterialCommunityIcons name="account-wrench-outline" size={14} color="#64748B" />
                                            <Text style={styles.providerName}>
                                                {t('Provider: {{name}}', {
                                                    name: c.againstProviderId?.name || c.providerName || t('Provider'),
                                                })}
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
                                        <Text style={[styles.statusBadgeText, { color: badgeColor }]}>{t(c.status)}</Text>
                                    </View>
                                </View>

                                <View style={styles.descBox}>
                                    <Text style={styles.descLabel}>{t('Complaint Details')}</Text>
                                    <Text style={styles.descText}>{c.description}</Text>
                                </View>

                                {c.resolutionNotes ? (
                                    <View style={styles.resolutionBox}>
                                        <MaterialCommunityIcons name="gavel" size={15} color="#15803D" />
                                        <Text style={styles.resolutionText}>
                                            {t('Resolution: {{notes}}', { notes: c.resolutionNotes })}
                                        </Text>
                                    </View>
                                ) : null}

                                {!isResolved ? (
                                    <View style={styles.btnRow}>
                                        <TouchableOpacity
                                            style={styles.dismissBtn}
                                            activeOpacity={0.85}
                                            onPress={() => {
                                                setSelectedComplaintId(cid);
                                                setResolutionAction('DISMISSED');
                                                setDialogVisible(true);
                                            }}
                                        >
                                            <MaterialCommunityIcons name="close-circle-outline" size={16} color="#475569" />
                                            <Text style={styles.dismissBtnText}>{t('Dismiss')}</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.resolveBtn}
                                            activeOpacity={0.85}
                                            onPress={() => {
                                                setSelectedComplaintId(cid);
                                                setResolutionAction('RESOLVED');
                                                setDialogVisible(true);
                                            }}
                                        >
                                            <MaterialCommunityIcons name="check-circle-outline" size={16} color="#FFFFFF" />
                                            <Text style={styles.resolveBtnText}>{t('Resolve with Note')}</Text>
                                        </TouchableOpacity>
                                    </View>
                                ) : null}
                            </View>
                        );
                    })
                )}

                <Portal>
                    <Dialog visible={dialogVisible} onDismiss={() => setDialogVisible(false)}>
                        <Dialog.Title>
                            {resolutionAction === 'RESOLVED' ? t('Resolve Complaint') : t('Dismiss Complaint')}
                        </Dialog.Title>
                        <Dialog.Content style={{ gap: 10 }}>
                            <TextInput
                                label={t("President's Decision / Action Taken")}
                                value={notes}
                                onChangeText={setNotes}
                                mode="outlined"
                                multiline
                                numberOfLines={3}
                                placeholder={t('e.g. Warning issued to provider, refund processed, or no violation found.')}
                            />
                        </Dialog.Content>
                        <Dialog.Actions>
                            <Button onPress={() => setDialogVisible(false)}>{t('Cancel')}</Button>
                            <Button
                                mode="contained"
                                buttonColor={resolutionAction === 'RESOLVED' ? '#15803D' : '#475569'}
                                loading={resolveMutation.isPending}
                                disabled={!notes.trim()}
                                onPress={() => resolveMutation.mutate()}
                            >
                                {t('Submit Ruling')}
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
        gap: 8,
    },
    emptyIconWrap: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 440 },
    retryBtn: { backgroundColor: '#0284C7', paddingHorizontal: 18, paddingVertical: 9, borderRadius: 10, marginTop: 6 },
    retryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

    complaintCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        gap: 12,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    cardTitleCol: { flex: 1, gap: 3 },
    categoryTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    providerRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    providerName: { fontSize: 12, fontWeight: '600', color: '#64748B' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },

    descBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        padding: 11,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 3,
    },
    descLabel: { fontSize: 11, fontWeight: '700', color: '#475569' },
    descText: { fontSize: 13, color: '#1E293B', lineHeight: 19 },

    resolutionBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#DCFCE7',
        borderRadius: 10,
        padding: 10,
    },
    resolutionText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#15803D' },

    btnRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 10,
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    dismissBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 13,
        paddingVertical: 9,
        borderRadius: 10,
    },
    dismissBtnText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    resolveBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#15803D',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
    },
    resolveBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
});
