import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert, RefreshControl, Modal, TouchableOpacity } from 'react-native';
import { Card, Text, Button, Chip, Divider, ActivityIndicator, Avatar, Searchbar, TextInput, SegmentedButtons } from 'react-native-paper';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getAllAdminProviders,
    updateAdminProvider,
    verifyAdminProvider,
    setAdminProviderActive,
    removeAdminProvider,
} from '../../../../src/services/service-hub-admin';
import { getDocuments } from '../../../../src/services/service-hub-providers';
import { useTranslation } from 'react-i18next';

export default function AdminAllProvidersScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const [categoryTab, setCategoryTab] = useState('MAID');
    const [verifyFilter, setVerifyFilter] = useState('ALL');
    const [search, setSearch] = useState('');

    const [detailProvider, setDetailProvider] = useState(null);
    const [detailDocs, setDetailDocs] = useState([]);
    const [rejectReason, setRejectReason] = useState('');

    const [editProvider, setEditProvider] = useState(null);
    const [editName, setEditName] = useState('');
    const [editPhone, setEditPhone] = useState('');
    const [editAddress, setEditAddress] = useState('');
    const [editExp, setEditExp] = useState('');
    const [editAvail, setEditAvail] = useState('');
    const [editHours, setEditHours] = useState('');

    const { data: providers = [], isLoading, refetch } = useQuery({
        queryKey: ['admin-all-providers'],
        queryFn: async () => {
            const res = await getAllAdminProviders();
            return Array.isArray(res.data) ? res.data : [];
        },
    });

    const toggleActiveMutation = useMutation({
        mutationFn: async ({ id, isActive }) => setAdminProviderActive(id, isActive),
        onSuccess: (_, vars) => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            Alert.alert(t('Updated'), vars.isActive ? t('Provider activated.') : t('Provider deactivated and login disabled.'));
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const removeMutation = useMutation({
        mutationFn: async (id) => removeAdminProvider(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            Alert.alert(t('Removed'), t('Provider removed from listings and login revoked. Historical records preserved.'));
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const verifyMutation = useMutation({
        mutationFn: async ({ id, status, reason }) => verifyAdminProvider(id, status, reason),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            setDetailProvider(null);
            setRejectReason('');
            Alert.alert(t('Verification Updated'), t('Provider verification status updated.'));
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const editMutation = useMutation({
        mutationFn: async () => updateAdminProvider(editProvider.id, {
            name: editName.trim(),
            phone: editPhone.trim(),
            address: editAddress.trim(),
            experienceYears: parseInt(editExp, 10) || 0,
            availability: editAvail.trim(),
            workingHours: editHours.trim(),
        }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            setEditProvider(null);
            Alert.alert(t('Saved'), t('Provider details updated.'));
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const openDetails = async (p) => {
        setDetailProvider(p);
        setRejectReason('');
        try {
            const res = await getDocuments(p.id);
            setDetailDocs(Array.isArray(res.data) ? res.data : []);
        }
        catch {
            setDetailDocs([]);
        }
    };

    const openEdit = (p) => {
        setEditProvider(p);
        setEditName(p.name || '');
        setEditPhone(p.phone || '');
        setEditAddress(p.address || '');
        setEditExp(String(p.experienceYears ?? 0));
        setEditAvail(p.availability || 'Mon - Sat');
        setEditHours(p.workingHours || '08:00 - 18:00');
    };

    const totalMaids = providers.filter((p) => p.category === 'MAID').length;
    const totalTutors = providers.filter((p) => p.category === 'TUTOR').length;
    const verifiedCount = providers.filter((p) => p.verificationStatus === 'VERIFIED').length;
    const pendingCount = providers.filter((p) => p.verificationStatus === 'PENDING').length;
    const activeCount = providers.filter((p) => p.isActive).length;

    const filtered = providers.filter((p) => {
        if (p.category !== categoryTab)
            return false;
        if (verifyFilter !== 'ALL' && p.verificationStatus !== verifyFilter)
            return false;
        if (search.trim()) {
            const q = search.toLowerCase();
            return (p.name?.toLowerCase().includes(q) || p.username?.toLowerCase().includes(q) || p.phone?.includes(q));
        }
        return true;
    });

    return (
      <>
        <ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch}/>}>
          <View style={styles.innerWrap}>
            <View style={styles.header}>
              <Text variant="headlineSmall" style={styles.title}>{t('Manage Service Providers')}</Text>
              <Text variant="bodySmall" style={styles.subtitle}>
                {t('External Maids and Tutors registered for your society')}
              </Text>
            </View>

            <View style={styles.metricsRow}>
              <View style={styles.metricBox}><Text style={styles.metricVal}>{totalMaids}</Text><Text style={styles.metricLbl}>{t('Maids')}</Text></View>
              <View style={styles.metricBox}><Text style={styles.metricVal}>{totalTutors}</Text><Text style={styles.metricLbl}>{t('Tutors')}</Text></View>
              <View style={styles.metricBox}><Text style={[styles.metricVal, { color: '#15803D' }]}>{verifiedCount}</Text><Text style={styles.metricLbl}>{t('Verified')}</Text></View>
              <View style={styles.metricBox}><Text style={[styles.metricVal, { color: '#B45309' }]}>{pendingCount}</Text><Text style={styles.metricLbl}>{t('Pending')}</Text></View>
              <View style={styles.metricBox}><Text style={[styles.metricVal, { color: '#1D4ED8' }]}>{activeCount}</Text><Text style={styles.metricLbl}>{t('Active')}</Text></View>
            </View>

            <SegmentedButtons
              value={categoryTab}
              onValueChange={(v) => setCategoryTab(v)}
              buttons={[
                { value: 'MAID', label: `${t('Maids')} (${totalMaids})`, icon: 'broom' },
                { value: 'TUTOR', label: `${t('Tutors')} (${totalTutors})`, icon: 'school' },
              ]}
            />

            <Searchbar placeholder={t('Search name, username or phone...')} value={search} onChangeText={setSearch} style={styles.searchbar}/>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {['ALL', 'VERIFIED', 'PENDING', 'REJECTED'].map((st) => (
                <Chip key={st} selected={verifyFilter === st} onPress={() => setVerifyFilter(st)} style={{ backgroundColor: verifyFilter === st ? '#1E3A8A' : '#FFFFFF' }} textStyle={{ color: verifyFilter === st ? '#FFFFFF' : '#334155', fontWeight: '700' }}>
                  {st}
                </Chip>
              ))}
            </ScrollView>

            {isLoading && <ActivityIndicator animating={true} style={{ marginTop: 24 }}/>}

            {!isLoading && filtered.length === 0 && (
              <Card style={styles.card} mode="outlined">
                <Card.Content style={{ alignItems: 'center', paddingVertical: 28 }}>
                  <Text style={{ color: '#64748B' }}>{t('No providers match the selected filters.')}</Text>
                </Card.Content>
              </Card>
            )}

            {filtered.map((p) => {
                const initials = String(p.name || 'SP').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
                const vBg = p.verificationStatus === 'VERIFIED' ? '#DCFCE7' : p.verificationStatus === 'REJECTED' ? '#FEE2E2' : '#FEF3C7';
                const vTxt = p.verificationStatus === 'VERIFIED' ? '#15803D' : p.verificationStatus === 'REJECTED' ? '#B91C1C' : '#B45309';
                return (
                  <Card key={p.id} style={styles.card} mode="elevated">
                    <Card.Content style={{ gap: 10 }}>
                      <View style={styles.cardHeader}>
                        {p.profilePhotoUrl ? (
                          <Avatar.Image size={46} source={{ uri: p.profilePhotoUrl }}/>
                        ) : (
                          <Avatar.Text size={46} label={initials} style={{ backgroundColor: p.category === 'TUTOR' ? '#6D28D9' : '#1E3A8A' }} color="#FFFFFF"/>
                        )}
                        <View style={{ flex: 1 }}>
                          <Text variant="titleMedium" style={{ fontWeight: '800', color: '#0F172A' }}>{p.name}</Text>
                          <Text variant="bodySmall" style={{ color: '#475569' }}>@{p.username} • {p.phone}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', gap: 4 }}>
                          <Chip compact style={{ backgroundColor: vBg }} textStyle={{ color: vTxt, fontSize: 10, fontWeight: '800' }}>{p.verificationStatus}</Chip>
                          <Chip compact style={{ backgroundColor: p.isActive ? '#DBEAFE' : '#F1F5F9' }} textStyle={{ color: p.isActive ? '#1D4ED8' : '#64748B', fontSize: 10, fontWeight: '800' }}>
                            {p.isActive ? t('ACTIVE') : t('INACTIVE')}
                          </Chip>
                        </View>
                      </View>

                      <Divider />

                      <Text variant="bodySmall" style={{ color: '#334155' }}>
                        {t('Category')}: <Text style={{ fontWeight: '700' }}>{p.category}</Text> • {t('Experience')}: <Text style={{ fontWeight: '700' }}>{p.experienceYears} yrs</Text>
                      </Text>

                      <View style={styles.btnRow}>
                        <Button mode="outlined" compact icon="eye" onPress={() => openDetails(p)}>{t('View Details')}</Button>
                        <Button mode="outlined" compact icon="pencil" onPress={() => openEdit(p)}>{t('Edit')}</Button>
                        <Button
                          mode="contained-tonal"
                          compact
                          icon={p.isActive ? 'pause-circle' : 'play-circle'}
                          onPress={() => toggleActiveMutation.mutate({ id: p.id, isActive: !p.isActive })}
                        >
                          {p.isActive ? t('Deactivate') : t('Activate')}
                        </Button>
                        <Button
                          mode="text"
                          compact
                          textColor="#DC2626"
                          icon="delete"
                          onPress={() => {
                            Alert.alert(t('Remove Provider'), t('Are you sure you want to remove this service provider?'), [
                              { text: t('Cancel'), style: 'cancel' },
                              { text: t('Remove'), style: 'destructive', onPress: () => removeMutation.mutate(p.id) },
                            ]);
                          }}
                        >
                          {t('Remove')}
                        </Button>
                      </View>
                    </Card.Content>
                  </Card>
                );
            })}
          </View>
        </ScrollView>

        <Modal visible={!!detailProvider} transparent animationType="slide" onRequestClose={() => setDetailProvider(null)}>
          <View style={styles.modalBackdrop}>
            <ScrollView style={styles.modalCard} contentContainerStyle={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text variant="titleLarge" style={{ fontWeight: '800' }}>{detailProvider?.name}</Text>
                <Button onPress={() => setDetailProvider(null)}>{t('Close')}</Button>
              </View>
              <Divider />
              <Text variant="bodySmall">{t('Username')}: @{detailProvider?.username}</Text>
              <Text variant="bodySmall">{t('Phone')}: {detailProvider?.phone}</Text>
              {!!detailProvider?.email && <Text variant="bodySmall">{t('Email')}: {detailProvider.email}</Text>}
              {!!detailProvider?.address && <Text variant="bodySmall">{t('Address')}: {detailProvider.address}</Text>}
              <Text variant="bodySmall">{t('Category')}: {detailProvider?.category} • {detailProvider?.experienceYears} yrs</Text>
              <Text variant="bodySmall">{t('Availability')}: {detailProvider?.availability} ({detailProvider?.workingHours})</Text>

              <Divider />
              <Text variant="titleSmall" style={{ fontWeight: '800' }}>{t('Identity Documents (Admin Only)')}</Text>
              {detailDocs.length === 0 ? (
                <Text variant="bodySmall" style={{ color: '#64748B' }}>{t('No documents uploaded.')}</Text>
              ) : (
                detailDocs.map((d) => (
                  <View key={d.id} style={{ backgroundColor: '#F8FAFC', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#E2E8F0' }}>
                    <Text style={{ fontWeight: '700' }}>{d.title} ({d.doc_type})</Text>
                    <Text style={{ fontSize: 12, color: '#64748B' }}>{t('Status')}: {d.status}</Text>
                  </View>
                ))
              )}

              <Divider />
              <Text variant="titleSmall" style={{ fontWeight: '800' }}>{t('Verification Decision')}</Text>
              <TextInput label={t('Rejection Reason (if rejecting)')} value={rejectReason} onChangeText={setRejectReason} mode="outlined"/>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button mode="contained" buttonColor="#15803D" style={{ flex: 1 }} onPress={() => verifyMutation.mutate({ id: detailProvider.id, status: 'VERIFIED' })}>
                  {t('Verify')}
                </Button>
                <Button mode="contained" buttonColor="#DC2626" style={{ flex: 1 }} onPress={() => verifyMutation.mutate({ id: detailProvider.id, status: 'REJECTED', reason: rejectReason.trim() || 'Documents incomplete' })}>
                  {t('Reject')}
                </Button>
              </View>
            </ScrollView>
          </View>
        </Modal>

        <Modal visible={!!editProvider} transparent animationType="fade" onRequestClose={() => setEditProvider(null)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text variant="titleLarge" style={{ fontWeight: '800', marginBottom: 10 }}>{t('Edit Provider Details')}</Text>
              <View style={{ gap: 10 }}>
                <TextInput label={t('Full Name')} value={editName} onChangeText={setEditName} mode="outlined"/>
                <TextInput label={t('Phone')} value={editPhone} onChangeText={setEditPhone} mode="outlined"/>
                <TextInput label={t('Address')} value={editAddress} onChangeText={setEditAddress} mode="outlined"/>
                <TextInput label={t('Experience (Years)')} value={editExp} onChangeText={setEditExp} keyboardType="numeric" mode="outlined"/>
                <TextInput label={t('Availability')} value={editAvail} onChangeText={setEditAvail} mode="outlined"/>
                <TextInput label={t('Working Hours')} value={editHours} onChangeText={setEditHours} mode="outlined"/>
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                  <Button onPress={() => setEditProvider(null)}>{t('Cancel')}</Button>
                  <Button mode="contained" buttonColor="#1E3A8A" loading={editMutation.isPending} onPress={() => editMutation.mutate()}>
                    {t('Save Changes')}
                  </Button>
                </View>
              </View>
            </View>
          </View>
        </Modal>
      </>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 820, alignSelf: 'center', gap: 12 },
    header: { marginBottom: 2 },
    title: { fontWeight: '800', color: '#0F172A' },
    subtitle: { color: '#475569', marginTop: 2 },
    metricsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    metricBox: { flex: 1, minWidth: 100, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 10, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
    metricVal: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
    metricLbl: { fontSize: 11, fontWeight: '600', color: '#64748B' },
    searchbar: { backgroundColor: '#FFFFFF', elevation: 0, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' },
    card: { borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 18 },
    modalCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, maxHeight: '85%' },
});
