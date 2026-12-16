import React from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl, Platform } from 'react-native';
import { Card, Text, Button, Chip, Divider, ActivityIndicator } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getProviderRequests, respondToRequest } from '../../../../src/services/service-hub-requests';
import { useTranslation } from 'react-i18next';
export default function ProviderInboxScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const { data: requests = [], isLoading, refetch } = useQuery({
        queryKey: ['provider-inbox-requests'],
        queryFn: async () => {
            const res = await getProviderRequests();
            return Array.isArray(res.data) ? res.data : [];
        },
        refetchInterval: 10000,
    });
    const acceptMutation = useMutation({
        mutationFn: async (requestId) => {
            return respondToRequest(requestId, { action: 'ACCEPT' });
        },
        onSuccess: (_, requestId) => {
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
            router.push(`/(app)/services/chat/${requestId}`);
        },
    });
    const declineMutation = useMutation({
        mutationFn: async ({ requestId, reason }) => {
            return respondToRequest(requestId, { action: 'DECLINE', declineReason: reason });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
            Alert.alert(t('Declined'), t('Request declined.'));
        },
    });
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch}/>}>
      <View style={styles.header}>
        <Text variant="headlineSmall" style={styles.title}>{t('Incoming Requests')}</Text>
        <Text variant="bodySmall" style={styles.subtitle}>
          {t('Review resident requests, accept to negotiate price, or decline with one tap.')}
        </Text>
      </View>

      {isLoading && <ActivityIndicator animating={true} style={{ marginTop: 24 }}/>}

      {!isLoading && requests.length === 0 && (<Card style={styles.emptyCard} mode="outlined">
          <Card.Content style={{ alignItems: 'center', paddingVertical: 32 }}>
            <Text variant="bodyMedium" style={{ color: '#757575' }}>{t('No service requests received yet.')}</Text>
          </Card.Content>
        </Card>)}

      {requests.map((r) => {
            const isNew = r.status === 'REQUESTED';
            const isDiscussing = r.status === 'UNDER_DISCUSSION';
            return (<Card key={r._id} style={styles.card} mode="elevated">
            <Card.Content style={{ gap: 8 }}>
              <View style={styles.cardHeader}>
                <View>
                  <Text variant="titleMedium" style={styles.flatText}>{t('Flat {{flat}}', { flat: r.flatNumber || r.seekerFlatCode })}</Text>
                  <Text variant="bodySmall" style={{ color: '#616161' }}>{t('Resident: {{name}}', { name: r.seekerName })}</Text>
                </View>
                <Chip compact style={{ backgroundColor: isNew ? '#FFF3E0' : '#E8F5E9' }}>
                  {t(r.status.replace(/_/g, ' '))}
                </Chip>
              </View>

              <Divider />

              <View style={styles.infoRow}>
                <Text variant="bodySmall" style={styles.label}>{t('Service:')}</Text>
                <Text variant="bodyMedium" style={{ fontWeight: '600' }}>{r.optionSlug}</Text>
              </View>

              <View style={styles.infoRow}>
                <Text variant="bodySmall" style={styles.label}>{t('Time Slot:')}</Text>
                <Text variant="bodyMedium">{r.dailyTimeSlot?.from} - {r.dailyTimeSlot?.to}</Text>
              </View>

              <View style={styles.infoRow}>
                <Text variant="bodySmall" style={styles.label}>{t('Duration:')}</Text>
                <Text variant="bodySmall">
                  {new Date(r.startDate).toLocaleDateString()}
                  {r.endDate ? ` ${t('to')} ${new Date(r.endDate).toLocaleDateString()}` : ` ${t('(Ongoing)')}`}
                </Text>
              </View>

              {r.proposedBudgetPaise && (<View style={styles.infoRow}>
                  <Text variant="bodySmall" style={styles.label}>{t('Proposed Budget:')}</Text>
                  <Text variant="titleSmall" style={{ color: '#2E7D32', fontWeight: '700' }}>
                    ₹{(r.proposedBudgetPaise / 100).toFixed(0)}
                  </Text>
                </View>)}

              <Text variant="bodySmall" style={{ color: '#424242', marginTop: 4 }}>
                {t('Requirements: {{req}}', { req: r.requirementsText })}
              </Text>

              <View style={styles.actions}>
                {isNew && (<>
                    <Button mode="contained" buttonColor="#2E7D32" compact loading={acceptMutation.isPending} onPress={() => acceptMutation.mutate(r._id)}>
                      {t('Accept & Chat')}
                    </Button>
                    <Button mode="outlined" textColor="#D32F2F" compact onPress={() => {
                        if (Platform.OS === 'web') {
                            declineMutation.mutate({ requestId: r._id, reason: 'Time slot unavailable' });
                            return;
                        }
                        Alert.alert(t('Decline Request'), t('Select or confirm decline reason:'), [
                            { text: t('Cancel') },
                            { text: t('Slot Unavailable'), onPress: () => declineMutation.mutate({ requestId: r._id, reason: 'Time slot unavailable' }) },
                            { text: t('Outside Scope'), onPress: () => declineMutation.mutate({ requestId: r._id, reason: 'Work outside expertise' }) },
                        ]);
                    }}>
                      {t('Decline')}
                    </Button>
                  </>)}

                {isDiscussing && (<Button mode="contained" buttonColor="#1565C0" compact onPress={() => router.push(`/(app)/services/chat/${r._id}`)}>
                    {t('Open Negotiation Chat')}
                  </Button>)}

                <Button mode="text" compact onPress={() => router.push(`/(app)/services/request/${r._id}`)}>
                  {t('View Details')}
                </Button>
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
    title: { fontWeight: '700', color: '#1A237E' },
    subtitle: { color: '#546E7A', marginTop: 2 },
    emptyCard: { borderRadius: 12, backgroundColor: '#ffffff' },
    card: { borderRadius: 12, backgroundColor: '#ffffff', elevation: 2 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    flatText: { fontWeight: '700', color: '#1565C0' },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { color: '#757575' },
    actions: { flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' },
});
