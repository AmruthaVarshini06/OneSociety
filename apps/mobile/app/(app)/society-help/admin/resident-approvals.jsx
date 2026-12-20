import React, { useMemo, useState } from 'react';
import {
    StyleSheet,
    ScrollView,
    View,
    Alert,
    RefreshControl,
    TouchableOpacity,
    TextInput as RNTextInput,
} from 'react-native';
import { Text, Button, TextInput, Dialog, Portal, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { authService } from '../../../../src/services/auth';
import { formatLocaleDate } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';

const STATUS_TABS = [
    { key: 'PENDING', label: 'Pending' },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
    { key: 'ALL', label: 'All' },
];

const STATUS_BADGE = {
    PENDING: { bg: '#FEF3C7', text: '#92400E', accent: '#D97706', label: 'Pending' },
    APPROVED: { bg: '#DCFCE7', text: '#166534', accent: '#16A34A', label: 'Approved' },
    REJECTED: { bg: '#FEE2E2', text: '#991B1B', accent: '#DC2626', label: 'Rejected' },
};

function getInitials(name) {
    const parts = String(name || 'R').trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return String(name || 'R').slice(0, 2).toUpperCase();
}

export default function ResidentApprovalsScreen() {
    const { t, i18n } = useTranslation();
    const queryClient = useQueryClient();
    const [statusFilter, setStatusFilter] = useState('PENDING');
    const [searchQuery, setSearchQuery] = useState('');
    const [rejectDialogVisible, setRejectDialogVisible] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    const { data, isLoading, isFetching, refetch } = useQuery({
        queryKey: ['resident-requests', statusFilter],
        queryFn: () => authService.getResidentRequests(statusFilter),
    });

    const requests = data?.requests ?? [];
    const counts = data?.counts ?? { pending: 0, approved: 0, rejected: 0 };
    const totalRequests = (counts.pending || 0) + (counts.approved || 0) + (counts.rejected || 0);

    const filteredRequests = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return requests;
        return requests.filter((r) =>
            [r.fullName, r.flatNumber, r.email, r.phone]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q))
        );
    }, [requests, searchQuery]);

    const approveMutation = useMutation({
        mutationFn: (userId) => authService.approveResidentRequest(userId),
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ['resident-requests'] });
            queryClient.invalidateQueries({ queryKey: ['resident-requests-pending-count'] });
            const msg = res?.message || t('Resident account approved and activated.');
            setFeedback({ type: 'success', text: msg });
            Alert.alert(t('Approved'), msg);
        },
        onError: (err) => {
            const msg = err.response?.data?.message || err.message;
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        },
    });

    const rejectMutation = useMutation({
        mutationFn: ({ userId, reason }) => authService.rejectResidentRequest(userId, reason),
        onSuccess: (res) => {
            setRejectDialogVisible(false);
            setRejectReason('');
            setSelectedRequest(null);
            queryClient.invalidateQueries({ queryKey: ['resident-requests'] });
            queryClient.invalidateQueries({ queryKey: ['resident-requests-pending-count'] });
            const msg = res?.message || t('Resident registration request rejected.');
            setFeedback({ type: 'success', text: msg });
            Alert.alert(t('Rejected'), msg);
        },
        onError: (err) => {
            const msg = err.response?.data?.message || err.message;
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        },
    });

    const getTabCount = (key) => {
        if (key === 'PENDING') return counts.pending || 0;
        if (key === 'APPROVED') return counts.approved || 0;
        if (key === 'REJECTED') return counts.rejected || 0;
        return totalRequests;
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.scroll}
            refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} />}
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.heroEyebrow}>
                                {t('MEMBER ACCESS • RESIDENT VERIFICATION')}
                            </Text>
                            <Text style={styles.heroTitle}>{t('Resident Account Approvals')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Review resident registration requests. Accounts remain inactive until approved.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.refreshBtn}
                            activeOpacity={0.85}
                            onPress={() => refetch()}
                        >
                            <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.kpiRow}>
                        <View style={styles.kpiTile}>
                            <Text style={styles.kpiVal}>{counts.pending || 0}</Text>
                            <Text style={styles.kpiLbl}>{t('Pending Review')}</Text>
                        </View>
                        <View style={styles.kpiTile}>
                            <Text style={styles.kpiVal}>{counts.approved || 0}</Text>
                            <Text style={styles.kpiLbl}>{t('Approved')}</Text>
                        </View>
                        <View style={styles.kpiTile}>
                            <Text style={styles.kpiVal}>{totalRequests}</Text>
                            <Text style={styles.kpiLbl}>{t('Total Requests')}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.controlsCard}>
                    <View style={styles.searchWrap}>
                        <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
                        <RNTextInput
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            placeholder={t('Search by name, flat, email, or phone...')}
                            placeholderTextColor="#94A3B8"
                            style={styles.searchInput}
                        />
                        {searchQuery ? (
                            <TouchableOpacity onPress={() => setSearchQuery('')}>
                                <MaterialCommunityIcons name="close-circle" size={17} color="#94A3B8" />
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
                        {STATUS_TABS.map((tab) => {
                            const active = statusFilter === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    style={[styles.tabPill, active && styles.tabPillActive]}
                                    activeOpacity={0.85}
                                    onPress={() => setStatusFilter(tab.key)}
                                >
                                    <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                                        {t(tab.label)} ({getTabCount(tab.key)})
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
                    <View style={styles.emptyCard}>
                        <ActivityIndicator animating color="#1E3A8A" />
                        <Text style={styles.emptySub}>{t('Loading resident requests...')}</Text>
                    </View>
                ) : filteredRequests.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <View style={styles.emptyIconCircle}>
                            <MaterialCommunityIcons name="account-check-outline" size={30} color="#1E3A8A" />
                        </View>
                        <Text style={styles.emptyTitle}>
                            {statusFilter === 'PENDING' ? t('No Pending Requests') : t('No Resident Requests')}
                        </Text>
                        <Text style={styles.emptySub}>
                            {t('Resident signup requests matching this filter will appear here.')}
                        </Text>
                    </View>
                ) : (
                    <View style={styles.cardsGrid}>
                        {filteredRequests.map((reqItem) => {
                            const badge = STATUS_BADGE[reqItem.approvalStatus] || STATUS_BADGE.PENDING;
                            const isPending = reqItem.approvalStatus === 'PENDING';
                            const isApprovingThis =
                                approveMutation.isPending && approveMutation.variables === reqItem.id;
                            return (
                                <View
                                    key={reqItem.id}
                                    style={[styles.requestCard, { borderLeftColor: badge.accent }]}
                                >
                                    <View style={styles.cardHeader}>
                                        <View style={styles.avatarCircle}>
                                            <Text style={styles.avatarText}>
                                                {getInitials(reqItem.fullName)}
                                            </Text>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            {reqItem.fullName ? (
                                                <TranslatedText style={styles.nameText} numberOfLines={1}>
                                                    {reqItem.fullName}
                                                </TranslatedText>
                                            ) : (
                                                <Text style={styles.nameText} numberOfLines={1}>
                                                    {t('Resident')}
                                                </Text>
                                            )}
                                            <View style={styles.flatBadge}>
                                                <MaterialCommunityIcons name="home-outline" size={13} color="#1E40AF" />
                                                <Text style={styles.flatSubText}>
                                                    {`${t('Flat')} ${reqItem.flatNumber || '-'}`}
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                                            <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                                                {t(badge.label)}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.infoBox}>
                                        <View style={styles.detailRow}>
                                            <MaterialCommunityIcons name="email-outline" size={15} color="#64748B" />
                                            <Text style={styles.detailLabel}>{t('Email:')}</Text>
                                            <Text style={styles.detailValue} numberOfLines={1}>
                                                {reqItem.email || '-'}
                                            </Text>
                                        </View>

                                        <View style={styles.detailRow}>
                                            <MaterialCommunityIcons name="phone-outline" size={15} color="#64748B" />
                                            <Text style={styles.detailLabel}>{t('Phone:')}</Text>
                                            <Text style={styles.detailValue}>{reqItem.phone || '-'}</Text>
                                        </View>

                                        <View style={styles.detailRow}>
                                            <MaterialCommunityIcons name="calendar-clock-outline" size={15} color="#64748B" />
                                            <Text style={styles.detailLabel}>{t('Submitted:')}</Text>
                                            <Text style={styles.detailValue}>
                                                {formatLocaleDate(
                                                    reqItem.createdAt,
                                                    { month: 'short', day: 'numeric', year: 'numeric' },
                                                    i18n.language
                                                )}
                                            </Text>
                                        </View>
                                    </View>

                                    {reqItem.rejectionReason ? (
                                        <View style={styles.reasonBox}>
                                            <MaterialCommunityIcons name="alert-circle-outline" size={15} color="#B91C1C" />
                                            <Text style={styles.reasonText}>
                                                {t('Rejection Note:')} <TranslatedText style={styles.reasonText}>{reqItem.rejectionReason}</TranslatedText>
                                            </Text>
                                        </View>
                                    ) : null}

                                    {isPending ? (
                                        <View style={styles.btnRow}>
                                            <TouchableOpacity
                                                style={styles.rejectBtn}
                                                activeOpacity={0.85}
                                                disabled={approveMutation.isPending || rejectMutation.isPending}
                                                onPress={() => {
                                                    setSelectedRequest(reqItem);
                                                    setRejectReason('');
                                                    setRejectDialogVisible(true);
                                                }}
                                            >
                                                <MaterialCommunityIcons name="close-circle-outline" size={17} color="#DC2626" />
                                                <Text style={styles.rejectBtnText}>{t('Reject')}</Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={[
                                                    styles.approveBtn,
                                                    (approveMutation.isPending || rejectMutation.isPending) && { opacity: 0.7 },
                                                ]}
                                                activeOpacity={0.85}
                                                disabled={approveMutation.isPending || rejectMutation.isPending}
                                                onPress={() => {
                                                    setFeedback({ type: '', text: '' });
                                                    approveMutation.mutate(reqItem.id);
                                                }}
                                            >
                                                {isApprovingThis ? (
                                                    <ActivityIndicator size={16} color="#FFFFFF" />
                                                ) : (
                                                    <>
                                                        <MaterialCommunityIcons name="check-circle-outline" size={17} color="#FFFFFF" />
                                                        <Text style={styles.approveBtnText}>{t('Approve')}</Text>
                                                    </>
                                                )}
                                            </TouchableOpacity>
                                        </View>
                                    ) : null}
                                </View>
                            );
                        })}
                    </View>
                )}
            </View>

            <Portal>
                <Dialog visible={rejectDialogVisible} onDismiss={() => setRejectDialogVisible(false)}>
                    <Dialog.Title>{t('Reject Resident Request')}</Dialog.Title>
                    <Dialog.Content style={{ gap: 10 }}>
                        <Text variant="bodySmall" style={{ color: '#475569' }}>
                            {`${t('Rejecting')} ${selectedRequest?.fullName || ''} (${t('Flat')} ${selectedRequest?.flatNumber || '-'}). ${t('You may include an optional reason.')}`}
                        </Text>
                        <TextInput
                            label={t('Reason (Optional)')}
                            value={rejectReason}
                            onChangeText={setRejectReason}
                            mode="outlined"
                            multiline
                            numberOfLines={3}
                            placeholder={t('e.g. Flat number not found or occupant mismatch')}
                        />
                    </Dialog.Content>
                    <Dialog.Actions>
                        <Button onPress={() => setRejectDialogVisible(false)}>{t('Cancel')}</Button>
                        <Button
                            mode="contained"
                            buttonColor="#B91C1C"
                            loading={rejectMutation.isPending}
                            onPress={() => {
                                if (selectedRequest) {
                                    setFeedback({ type: '', text: '' });
                                    rejectMutation.mutate({ userId: selectedRequest.id, reason: rejectReason });
                                }
                            }}
                        >
                            {t('Confirm Reject')}
                        </Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 920, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 16,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.1,
        color: '#BFDBFE',
        marginBottom: 4,
    },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 4, lineHeight: 19 },
    refreshBtn: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flex: 1,
        minWidth: 120,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    kpiVal: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11.5, fontWeight: '700', color: '#DBEAFE', marginTop: 2 },
    controlsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    searchInput: { flex: 1, fontSize: 13.5, color: '#0F172A' },
    tabsRow: { flexDirection: 'row', gap: 8 },
    tabPill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
    },
    tabPillActive: { backgroundColor: '#1E3A8A' },
    tabPillText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
    tabPillTextActive: { color: '#FFFFFF' },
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
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingVertical: 36,
        paddingHorizontal: 20,
        alignItems: 'center',
        gap: 8,
    },
    emptyIconCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },
    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
    requestCard: {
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
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatarCircle: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: '#1E3A8A',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
    nameText: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    flatBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
    flatSubText: { fontSize: 12.5, fontWeight: '700', color: '#1E40AF' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11.5, fontWeight: '800' },
    infoBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        gap: 6,
    },
    detailRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    detailLabel: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
    detailValue: { fontSize: 13, color: '#0F172A', flex: 1 },
    reasonBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    reasonText: { flex: 1, fontSize: 12.5, color: '#991B1B', fontWeight: '600' },
    btnRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
    rejectBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 12,
        paddingVertical: 11,
    },
    rejectBtnText: { fontSize: 13.5, fontWeight: '700', color: '#DC2626' },
    approveBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#15803D',
        borderRadius: 12,
        paddingVertical: 11,
    },
    approveBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
});
