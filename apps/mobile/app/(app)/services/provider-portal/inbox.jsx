import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl, Modal, TouchableOpacity } from 'react-native';
import { Card, Text, Button, Chip, Divider, ActivityIndicator, TextInput } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getProviderRequests, respondToRequest, updateRequestStatus } from '../../../../src/services/service-hub-requests';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, translateServiceOption } from '../../../../src/i18n';

const TABS = [
    { key: 'ALL', label: 'All' },
    { key: 'PENDING', label: 'Pending' },
    { key: 'ACCEPTED', label: 'Accepted' },
    { key: 'IN_PROGRESS', label: 'In Progress' },
    { key: 'COMPLETED', label: 'Completed' },
    { key: 'REJECTED', label: 'Rejected' },
];

const STATUS_STYLE = {
    PENDING: { bg: '#FEF3C7', text: '#B45309' },
    REQUESTED: { bg: '#FEF3C7', text: '#B45309' },
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D' },
    ACTIVE: { bg: '#DCFCE7', text: '#15803D' },
    IN_PROGRESS: { bg: '#E0F2FE', text: '#0369A1' },
    COMPLETED: { bg: '#F1F5F9', text: '#334155' },
    REJECTED: { bg: '#FEE2E2', text: '#B91C1C' },
    DECLINED: { bg: '#FEE2E2', text: '#B91C1C' },
    CANCELLED: { bg: '#F1F5F9', text: '#64748B' },
};

function matchesTab(status, tabKey) {
    const s = String(status || '').toUpperCase();
    if (tabKey === 'ALL')
        return true;
    if (tabKey === 'PENDING')
        return s === 'PENDING' || s === 'REQUESTED';
    if (tabKey === 'ACCEPTED')
        return s === 'ACCEPTED' || s === 'ACTIVE';
    if (tabKey === 'REJECTED')
        return s === 'REJECTED' || s === 'DECLINED';
    return s === tabKey;
}
export default function ProviderInboxScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [activeTab, setActiveTab] = useState('ALL');
    const [rejectModalId, setRejectModalId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');

    const { data: requests = [], isLoading, refetch } = useQuery({
        queryKey: ['provider-inbox-requests'],
        queryFn: async () => {
            const res = await getProviderRequests();
            return Array.isArray(res.data) ? res.data : [];
        },
        refetchInterval: 10000,
    });

    const acceptMutation = useMutation({
        mutationFn: async (requestId) => respondToRequest(requestId, { action: 'ACCEPT' }),
        onSuccess: (_, requestId) => {
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
            queryClient.invalidateQueries({ queryKey: ['provider-requests-count'] });
            Alert.alert(t('Accepted'), t('Request accepted! Chat is now enabled with the resident.'), [
                { text: t('Stay Here') },
                { text: t('Open Chat'), onPress: () => router.push(`/(app)/services/chat/${requestId}`) },
            ]);
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const rejectMutation = useMutation({
        mutationFn: async ({ requestId, reason }) => respondToRequest(requestId, { action: 'REJECT', rejectionReason: reason }),
        onSuccess: () => {
            setRejectModalId(null);
            setRejectReason('');
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
            queryClient.invalidateQueries({ queryKey: ['provider-requests-count'] });
            Alert.alert(t('Rejected'), t('Request rejected and resident notified.'));
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const statusMutation = useMutation({
        mutationFn: async ({ requestId, status }) => updateRequestStatus(requestId, status),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
            queryClient.invalidateQueries({ queryKey: ['provider-requests-count'] });
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const filteredRequests = requests.filter((r) => matchesTab(r.status, activeTab));

    return (
      <>
        <ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch}/>}>
          <View style={styles.header}>
            <Text variant="headlineSmall" style={styles.title}>{t('Incoming Service Requests')}</Text>
            <Text variant="bodySmall" style={styles.subtitle}>
              {t('Accept, reject, update work progress, or chat with requesting residents.')}
            </Text>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
            {TABS.map((tab) => {
                const count = requests.filter((r) => matchesTab(r.status, tab.key)).length;
                const active = activeTab === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    onPress={() => setActiveTab(tab.key)}
                    style={[styles.tabPill, active && styles.tabPillActive]}
                  >
                    <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                      {t(tab.label)} ({count})
                    </Text>
                  </TouchableOpacity>
                );
            })}
          </ScrollView>

          {isLoading && <ActivityIndicator animating={true} style={{ marginTop: 24 }}/>}

          {!isLoading && filteredRequests.length === 0 && (
            <Card style={styles.emptyCard} mode="outlined">
              <Card.Content style={{ alignItems: 'center', paddingVertical: 32 }}>
                <Text variant="bodyMedium" style={{ color: '#757575' }}>{t('No requests in this category yet.')}</Text>
              </Card.Content>
            </Card>
          )}

          {filteredRequests.map((r) => {
              const reqId = r._id || r.id;
              const status = String(r.status || 'PENDING').toUpperCase();
              const isNew = status === 'PENDING' || status === 'NEGOTIATING' || status === 'REQUESTED';
              const isAccepted = status === 'ACCEPTED' || status === 'ACTIVE';
              const isInProgress = status === 'IN_PROGRESS';
              const canChat = !['REJECTED', 'DECLINED', 'CANCELLED'].includes(status);
              const badge = STATUS_STYLE[status] || { bg: '#F1F5F9', text: '#334155' };
              return (
                <Card key={reqId} style={styles.card} mode="elevated">
                  <Card.Content style={{ gap: 8 }}>
                    <View style={styles.cardHeader}>
                      <View style={{ flex: 1 }}>
                        <Text variant="titleMedium" style={styles.flatText}>
                          {t('Flat {{flat}}', { flat: r.flatNumber || r.seekerFlatCode || '-' })}
                        </Text>
                        <Text variant="bodySmall" style={{ color: '#616161' }}>
                          {t('Resident: {{name}}', { name: r.seekerName || 'Resident' })}
                        </Text>
                      </View>
                      <Chip compact style={{ backgroundColor: badge.bg }} textStyle={{ color: badge.text, fontWeight: '700', fontSize: 11 }}>
                        {status.replace(/_/g, ' ')}
                      </Chip>
                    </View>

                    <Divider />

                    <View style={styles.infoRow}>
                      <Text variant="bodySmall" style={styles.label}>{t('Service:')}</Text>
                      <Text variant="bodyMedium" style={{ fontWeight: '600' }}>{translateServiceOption(r.optionSlug || r.category)}</Text>
                    </View>

                    <View style={styles.infoRow}>
                      <Text variant="bodySmall" style={styles.label}>{t('Preferred Date & Time:')}</Text>
                      <Text variant="bodySmall" style={{ fontWeight: '600' }}>
                        {r.preferredDate || '-'} • {r.preferredTime || `${r.dailyTimeSlot?.from || '10:00'} - ${r.dailyTimeSlot?.to || '12:00'}`}
                      </Text>
                    </View>

                    <View style={styles.infoRow}>
                      <Text variant="bodySmall" style={styles.label}>{t('Requested On:')}</Text>
                      <Text variant="bodySmall">
                        {r.createdAt ? formatLocaleDate(r.createdAt) : '-'}
                      </Text>
                    </View>

                    {!!(r.description || r.requirementsText) && (
                      <Text variant="bodySmall" style={{ color: '#334155', marginTop: 2 }}>
                        {t('Details: {{req}}', { req: r.description || r.requirementsText })}
                      </Text>
                    )}

                    {!!r.rejectionReason && (
                      <Text variant="bodySmall" style={{ color: '#B91C1C', fontWeight: '600' }}>
                        {t('Rejection Reason: {{reason}}', { reason: r.rejectionReason })}
                      </Text>
                    )}

                    <View style={styles.actions}>
                      {isNew && (
                        <>
                          <Button mode="contained" buttonColor="#15803D" compact loading={acceptMutation.isPending} onPress={() => acceptMutation.mutate(reqId)}>
                            {t('Accept')}
                          </Button>
                          <Button mode="outlined" textColor="#DC2626" compact onPress={() => { setRejectModalId(reqId); setRejectReason(''); }}>
                            {t('Reject')}
                          </Button>
                        </>
                      )}

                      {isAccepted && (
                        <Button mode="contained" buttonColor="#0369A1" compact loading={statusMutation.isPending} onPress={() => statusMutation.mutate({ requestId: reqId, status: 'IN_PROGRESS' })}>
                          {t('Start Service')}
                        </Button>
                      )}

                      {(isAccepted || isInProgress) && (
                        <Button mode="contained" buttonColor="#15803D" compact loading={statusMutation.isPending} onPress={() => statusMutation.mutate({ requestId: reqId, status: 'COMPLETED' })}>
                          {t('Complete')}
                        </Button>
                      )}

                      {canChat && (
                        <Button mode="contained-tonal" icon="chat-outline" compact onPress={() => router.push(`/(app)/services/chat/${reqId}`)}>
                          {r.unreadChatCount > 0 ? t('Chat ({{count}})', { count: r.unreadChatCount }) : t('Chat')}
                        </Button>
                      )}

                      <Button mode="text" compact onPress={() => router.push(`/(app)/services/request/${reqId}`)}>
                        {t('Details')}
                      </Button>
                    </View>
                  </Card.Content>
                </Card>
              );
          })}
        </ScrollView>

        <Modal visible={!!rejectModalId} transparent animationType="fade" onRequestClose={() => setRejectModalId(null)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text variant="titleMedium" style={{ fontWeight: '800', color: '#0F172A' }}>{t('Reject Service Request')}</Text>
              <Text variant="bodySmall" style={{ color: '#64748B', marginTop: 4 }}>
                {t('Optional: provide a reason so the resident knows why.')}
              </Text>
              <TextInput
                label={t('Rejection Reason (Optional)')}
                value={rejectReason}
                onChangeText={setRejectReason}
                mode="outlined"
                multiline
                numberOfLines={3}
                style={{ marginTop: 12, backgroundColor: '#FFFFFF' }}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
                <Button onPress={() => setRejectModalId(null)}>{t('Cancel')}</Button>
                <Button
                  mode="contained"
                  buttonColor="#DC2626"
                  loading={rejectMutation.isPending}
                  onPress={() => rejectMutation.mutate({ requestId: rejectModalId, reason: rejectReason.trim() || 'Time slot unavailable' })}
                >
                  {t('Confirm Reject')}
                </Button>
              </View>
            </View>
          </View>
        </Modal>
      </>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, gap: 12, paddingBottom: 32 },
    header: { marginBottom: 4 },
    title: { fontWeight: '800', color: '#0F172A' },
    subtitle: { color: '#475569', marginTop: 2 },
    tabsRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
    tabPill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1' },
    tabPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    tabPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    tabPillTextActive: { color: '#FFFFFF' },
    emptyCard: { borderRadius: 12, backgroundColor: '#FFFFFF' },
    card: { borderRadius: 14, backgroundColor: '#FFFFFF', elevation: 2 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    flatText: { fontWeight: '800', color: '#1E3A8A' },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    label: { color: '#64748B' },
    actions: { flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' },
    modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 20 },
    modalCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18 },
});
