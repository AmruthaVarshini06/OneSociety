import React from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl } from 'react-native';
import { Card, Text, Button, Chip, Divider, ActivityIndicator } from 'react-native-paper';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getAllAdminProviders, convertExternalToPermanent } from '../../../../src/services/service-hub-admin';
import { reviewProvider } from '../../../../src/services/service-hub-providers';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, translateServiceCategory, translateServiceOption } from '../../../../src/i18n';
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
                    {isNeighbour ? t('🏡 Neighbour (Flat {{flat}})', { flat: p.flatCode || t('Resident') }) : t('👤 External ({{type}})', { type: translateServiceOption(p.accountType) })}
                  </Text>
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
                <Text variant="bodyMedium" style={{ fontWeight: '600' }}>{translateServiceCategory(p.categorySlug)}</Text>
              </View>

              <View style={styles.infoRow}>
                <Text variant="bodySmall" style={styles.label}>{t('Rating & Trust:')}</Text>
                <Text variant="bodySmall">
                  ★ {p.averageRating?.toFixed(1) || '5.0'} ({t('{{count}} reviews', { count: p.ratingCount ?? 0 })}) • {t('Trust: {{score}}%', { score: p.trustScore ?? 100 })}
                </Text>
              </View>

              {p.accessExpiresAt && (<View style={styles.infoRow}>
                  <Text variant="bodySmall" style={styles.label}>{t('Access Expiry:')}</Text>
                  <Text variant="bodySmall" style={{ color: '#E65100' }}>
                    {formatLocaleDate(p.accessExpiresAt)}
                  </Text>
                </View>)}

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
