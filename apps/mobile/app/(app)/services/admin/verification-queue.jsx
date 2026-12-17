import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl } from 'react-native';
import { Card, Text, Button, Chip, Divider, TextInput, Dialog, Portal, ActivityIndicator } from 'react-native-paper';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getVerificationQueue } from '../../../../src/services/service-hub-admin';
import { reviewProvider } from '../../../../src/services/service-hub-providers';
import { useTranslation } from 'react-i18next';
import { translateServiceCategory, translateServiceOption } from '../../../../src/i18n';
export default function VerificationQueueScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [rejectDialogVisible, setRejectDialogVisible] = useState(false);
    const [selectedProviderId, setSelectedProviderId] = useState(null);
    const [rejectNote, setRejectNote] = useState('');
    const { data: queue = [], isLoading, refetch } = useQuery({
        queryKey: ['admin-verification-queue'],
        queryFn: async () => {
            const res = await getVerificationQueue();
            return Array.isArray(res.data) ? res.data : [];
        },
    });
    const reviewMutation = useMutation({
        mutationFn: async ({ providerId, decision, notes, }) => {
            return reviewProvider(providerId, { decision, notes: notes || '' });
        },
        onSuccess: (_, vars) => {
            setRejectDialogVisible(false);
            setRejectNote('');
            setSelectedProviderId(null);
            queryClient.invalidateQueries({ queryKey: ['admin-verification-queue'] });
            Alert.alert(t('Status Updated'), vars.decision === 'APPROVE'
                ? t('Provider has been approved and awarded the "Verified by President" badge!')
                : t('Provider application has been rejected with feedback.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message || err.message);
        },
    });
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch}/>}>
      <View style={styles.header}>
        <Text variant="headlineSmall" style={styles.title}>{t('Provider Verification Queue')}</Text>
        <Text variant="bodySmall" style={styles.subtitle}>
          {t('Review documents and issue verified credentials. Seekers only see verified providers.')}
        </Text>
      </View>

      {isLoading && <ActivityIndicator animating={true} style={{ marginTop: 24 }}/>}

      {!isLoading && queue.length === 0 && (<Card style={styles.card} mode="outlined">
          <Card.Content style={{ alignItems: 'center', paddingVertical: 32 }}>
            <Text variant="titleMedium" style={{ fontWeight: '600', color: '#757575' }}>
              {t('✓ Verification Queue is Clear')}
            </Text>
            <Text variant="bodySmall" style={{ color: '#9E9E9E', marginTop: 4 }}>
              {t('No providers waiting for verification approval.')}
            </Text>
          </Card.Content>
        </Card>)}

      {queue.map((p) => {
            const isNeighbour = p.providerType === 'INTERNAL';
            return (<Card key={p._id} style={styles.card} mode="elevated">
            <Card.Content style={{ gap: 8 }}>
              <View style={styles.cardHeader}>
                <View>
                  <Text variant="titleMedium" style={{ fontWeight: '700' }}>{p.name}</Text>
                  <Text variant="bodySmall" style={{ color: '#616161' }}>
                    {isNeighbour ? t('🏡 Neighbour (Flat {{flat}})', { flat: p.flatCode || t('Resident') }) : t('👤 External Outsider ({{type}})', { type: translateServiceOption(p.accountType) })}
                  </Text>
                </View>
                <Chip compact style={{ backgroundColor: '#FFF9C4' }}>
                  {t('Pending Verification')}
                </Chip>
              </View>

              <Divider />

              <View style={styles.infoRow}>
                <Text variant="bodySmall" style={styles.label}>{t('Category:')}</Text>
                <Text variant="bodyMedium" style={{ fontWeight: '600' }}>{translateServiceCategory(p.categorySlug)}</Text>
              </View>

              <View style={styles.infoRow}>
                <Text variant="bodySmall" style={styles.label}>{t('Phone:')}</Text>
                <Text variant="bodyMedium">{p.phone}</Text>
              </View>

              <View style={styles.infoRow}>
                <Text variant="bodySmall" style={styles.label}>{t('Experience:')}</Text>
                <Text variant="bodyMedium">{t('{{years}} years', { years: p.experienceYears || 0 })}</Text>
              </View>

              <Text variant="bodySmall" style={{ color: '#424242' }}>
                {t('Bio: {{bio}}', { bio: p.bio || t('No bio provided') })}
              </Text>

              {p.optionsOffered && p.optionsOffered.length > 0 && (<View style={styles.optsWrap}>
                  {p.optionsOffered.map((opt, i) => (<Chip key={i} compact style={{ backgroundColor: '#ECEFF1' }}>{translateServiceOption(opt)}</Chip>))}
                </View>)}

              <View style={styles.btnRow}>
                <Button mode="contained" buttonColor="#2E7D32" compact loading={reviewMutation.isPending && selectedProviderId === p._id} onPress={() => {
                    setSelectedProviderId(p._id);
                    reviewMutation.mutate({ providerId: p._id, decision: 'APPROVE' });
                }}>
                  {t('Approve (Verify)')}
                </Button>

                <Button mode="outlined" textColor="#D32F2F" compact onPress={() => {
                    setSelectedProviderId(p._id);
                    setRejectDialogVisible(true);
                }}>
                  {t('Reject with Note')}
                </Button>
              </View>
            </Card.Content>
          </Card>);
        })}

      
      <Portal>
        <Dialog visible={rejectDialogVisible} onDismiss={() => setRejectDialogVisible(false)}>
          <Dialog.Title>{t('Reject Provider Application')}</Dialog.Title>
          <Dialog.Content style={{ gap: 10 }}>
            <Text variant="bodySmall">
              {t('Explain what documents or corrections are required. The provider can re-upload.')}
            </Text>
            <TextInput label={t('Rejection Reason / Note')} value={rejectNote} onChangeText={setRejectNote} mode="outlined" multiline numberOfLines={3} placeholder={t('e.g. Please provide clear address proof or police clearance letter...')}/>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setRejectDialogVisible(false)}>{t('Cancel')}</Button>
            <Button mode="contained" buttonColor="#D32F2F" loading={reviewMutation.isPending} disabled={!rejectNote.trim()} onPress={() => {
            if (selectedProviderId) {
                reviewMutation.mutate({
                    providerId: selectedProviderId,
                    decision: 'REJECT',
                    notes: rejectNote,
                });
            }
        }}>
              {t('Confirm Rejection')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, gap: 12 },
    header: { marginBottom: 4 },
    title: { fontWeight: '700', color: '#4A148C' },
    subtitle: { color: '#6A1B9A', marginTop: 2 },
    card: { borderRadius: 12, backgroundColor: '#ffffff', elevation: 2 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { color: '#757575' },
    optsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
    btnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
});
