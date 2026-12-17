import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl, TouchableOpacity } from 'react-native';
import { Card, Text, Button, Chip, Divider, TextInput, Dialog, Portal, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { authService } from '../../../../src/services/auth';
import { formatLocaleDate } from '../../../../src/i18n';

const STATUS_TABS = [
    { key: 'PENDING', label: 'Pending' },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
    { key: 'ALL', label: 'All' },
];

const STATUS_BADGE = {
    PENDING: { bg: '#FEF3C7', text: '#92400E', label: 'Pending' },
    APPROVED: { bg: '#DCFCE7', text: '#166534', label: 'Approved' },
    REJECTED: { bg: '#FEE2E2', text: '#991B1B', label: 'Rejected' },
};

export default function ResidentApprovalsScreen() {
    const { t, i18n } = useTranslation();
    const queryClient = useQueryClient();
    const [statusFilter, setStatusFilter] = useState('PENDING');
    const [rejectDialogVisible, setRejectDialogVisible] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState(null);
    const [rejectReason, setRejectReason] = useState('');

    const { data, isLoading, isFetching, refetch } = useQuery({
        queryKey: ['resident-requests', statusFilter],
        queryFn: () => authService.getResidentRequests(statusFilter),
    });

    const requests = data?.requests ?? [];
    const counts = data?.counts ?? { pending: 0, approved: 0, rejected: 0 };

    const approveMutation = useMutation({
        mutationFn: (userId) => authService.approveResidentRequest(userId),
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ['resident-requests'] });
            queryClient.invalidateQueries({ queryKey: ['resident-requests-pending-count'] });
            Alert.alert(t('Approved'), res?.message || t('Resident account approved and activated.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message || err.message);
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
            Alert.alert(t('Rejected'), res?.message || t('Resident registration request rejected.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message || err.message);
        },
    });

    const getTabCount = (key) => {
        if (key === 'PENDING') return counts.pending || 0;
        if (key === 'APPROVED') return counts.approved || 0;
        if (key === 'REJECTED') return counts.rejected || 0;
        return (counts.pending || 0) + (counts.approved || 0) + (counts.rejected || 0);
    };

    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch}/>}
      >
        <View style={styles.header}>
          <Text variant="headlineSmall" style={styles.title}>{t('Resident Account Approvals')}</Text>
          <Text variant="bodySmall" style={styles.subtitle}>
            {t('Review resident registration requests. Accounts remain inactive until approved.')}
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                  onPress={() => setStatusFilter(tab.key)}
                >
                  <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                    {t(tab.label)} ({getTabCount(tab.key)})
                  </Text>
                </TouchableOpacity>
              );
          })}
        </ScrollView>

        {isLoading ? (
          <ActivityIndicator animating color="#1E3A8A" style={{ marginTop: 28 }}/>
        ) : requests.length === 0 ? (
          <Card style={styles.card} mode="outlined">
            <Card.Content style={{ alignItems: 'center', paddingVertical: 32 }}>
              <MaterialCommunityIcons name="account-check-outline" size={36} color="#64748B"/>
              <Text variant="titleMedium" style={{ fontWeight: '700', color: '#475569', marginTop: 8 }}>
                {statusFilter === 'PENDING' ? t('No Pending Requests') : t('No Resident Requests')}
              </Text>
              <Text variant="bodySmall" style={{ color: '#64748B', marginTop: 4, textAlign: 'center' }}>
                {t('Resident signup requests matching this filter will appear here.')}
              </Text>
            </Card.Content>
          </Card>
        ) : (
          requests.map((reqItem) => {
              const badge = STATUS_BADGE[reqItem.approvalStatus] || STATUS_BADGE.PENDING;
              const isPending = reqItem.approvalStatus === 'PENDING';
              return (
                <Card key={reqItem.id} style={styles.card} mode="elevated">
                  <Card.Content style={{ gap: 10 }}>
                    <View style={styles.cardHeader}>
                      <View style={{ flex: 1 }}>
                        <Text variant="titleMedium" style={styles.nameText}>{reqItem.fullName || t('Resident')}</Text>
                        <Text style={styles.flatSubText}>
                          {t('Flat {{flat}}', { flat: reqItem.flatNumber || '-' })}
                        </Text>
                      </View>
                      <Chip compact style={{ backgroundColor: badge.bg }} textStyle={{ color: badge.text, fontWeight: '800', fontSize: 11 }}>
                        {t(badge.label)}
                      </Chip>
                    </View>

                    <Divider />

                    <View style={styles.detailRow}>
                      <MaterialCommunityIcons name="email-outline" size={16} color="#475569"/>
                      <Text style={styles.detailLabel}>{t('Email:')}</Text>
                      <Text style={styles.detailValue}>{reqItem.email || '-'}</Text>
                    </View>

                    <View style={styles.detailRow}>
                      <MaterialCommunityIcons name="phone-outline" size={16} color="#475569"/>
                      <Text style={styles.detailLabel}>{t('Phone:')}</Text>
                      <Text style={styles.detailValue}>{reqItem.phone || '-'}</Text>
                    </View>

                    <View style={styles.detailRow}>
                      <MaterialCommunityIcons name="calendar-clock-outline" size={16} color="#475569"/>
                      <Text style={styles.detailLabel}>{t('Submitted:')}</Text>
                      <Text style={styles.detailValue}>
                        {formatLocaleDate(reqItem.createdAt, { month: 'short', day: 'numeric', year: 'numeric' }, i18n.language)}
                      </Text>
                    </View>

                    {reqItem.rejectionReason ? (
                      <View style={styles.reasonBox}>
                        <Text style={styles.reasonText}>
                          {t('Rejection Note: {{reason}}', { reason: reqItem.rejectionReason })}
                        </Text>
                      </View>
                    ) : null}

                    {isPending ? (
                      <View style={styles.btnRow}>
                        <Button
                          mode="contained"
                          buttonColor="#15803D"
                          compact
                          loading={approveMutation.isPending && approveMutation.variables === reqItem.id}
                          disabled={approveMutation.isPending || rejectMutation.isPending}
                          onPress={() => approveMutation.mutate(reqItem.id)}
                        >
                          {t('Approve')}
                        </Button>
                        <Button
                          mode="outlined"
                          textColor="#B91C1C"
                          compact
                          disabled={approveMutation.isPending || rejectMutation.isPending}
                          onPress={() => {
                              setSelectedRequest(reqItem);
                              setRejectReason('');
                              setRejectDialogVisible(true);
                          }}
                        >
                          {t('Reject')}
                        </Button>
                      </View>
                    ) : null}
                  </Card.Content>
                </Card>
              );
          })
        )}

        <Portal>
          <Dialog visible={rejectDialogVisible} onDismiss={() => setRejectDialogVisible(false)}>
            <Dialog.Title>{t('Reject Resident Request')}</Dialog.Title>
            <Dialog.Content style={{ gap: 10 }}>
              <Text variant="bodySmall">
                {t('Rejecting {{name}} (Flat {{flat}}). You may include an optional reason.', {
                    name: selectedRequest?.fullName || '',
                    flat: selectedRequest?.flatNumber || '',
                })}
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
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 32, gap: 12 },
    header: { gap: 4 },
    title: { fontWeight: '800', color: '#0F172A' },
    subtitle: { color: '#475569' },
    tabsRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
    tabPill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#E2E8F0',
    },
    tabPillActive: {
        backgroundColor: '#1E3A8A',
    },
    tabPillText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#334155',
    },
    tabPillTextActive: {
        color: '#FFFFFF',
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    nameText: { fontWeight: '800', color: '#0F172A' },
    flatSubText: { fontSize: 13, fontWeight: '700', color: '#1E40AF', marginTop: 2 },
    detailRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    detailLabel: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
    detailValue: { fontSize: 13, color: '#0F172A', flex: 1 },
    reasonBox: {
        backgroundColor: '#FEF2F2',
        borderRadius: 8,
        padding: 10,
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    reasonText: { fontSize: 12.5, color: '#991B1B', fontWeight: '600' },
    btnRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
});
