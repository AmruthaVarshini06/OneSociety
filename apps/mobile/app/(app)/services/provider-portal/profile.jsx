import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity, Alert, Modal } from 'react-native';
import { Card, Text, Button, TextInput, Chip, Divider } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getMyOfferings,
    createOffering,
    updateOffering,
    toggleOfferingActive,
    deleteOffering,
    uploadDocument,
    getDocuments,
} from '../../../../src/services/service-hub-providers';
import { getProviderRequests, respondToRequest } from '../../../../src/services/service-hub-requests';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { translateServiceCategory } from '../../../../src/i18n';

const RESIDENT_CATEGORIES = [
    'Domestic Help',
    'Education & Tutoring',
    'Music & Dance',
    'Beauty & Personal Care',
    'Fitness & Wellness',
];

export default function ProviderProfileEditScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const isExternal = user?.role === 'provider_external';

    const [editingId, setEditingId] = useState(null);
    const [category, setCategory] = useState('Domestic Help');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [experienceYears, setExperienceYears] = useState('2');
    const [availability, setAvailability] = useState('Weekdays & Weekends');
    const [workingHours, setWorkingHours] = useState('09:00 - 19:00');
    const [contactPreferences, setContactPreferences] = useState('In-App Chat & Call');
    const [priceRs, setPriceRs] = useState('');
    const [statusBanner, setStatusBanner] = useState({ type: '', text: '' });

    const [docType, setDocType] = useState('GOVERNMENT_ID');
    const [docTitle, setDocTitle] = useState('Aadhaar / National ID');
    const [docFileUrl] = useState('https://storage.onesociety.in/docs/sample_gov_id.pdf');
    const [docExpiryDate, setDocExpiryDate] = useState('2028-12-31');
    const [rejectModalId, setRejectModalId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [activeSection, setActiveSection] = useState('REQUESTS');
    const [showCreateForm, setShowCreateForm] = useState(false);

    const { data: incomingRequests = [], refetch: refetchIncoming } = useQuery({
        queryKey: ['provider-inbox-requests'],
        queryFn: async () => {
            try {
                const res = await getProviderRequests();
                return Array.isArray(res.data) ? res.data : [];
            }
            catch {
                return [];
            }
        },
        enabled: !!user?.userId,
        refetchInterval: 8000,
    });

    const acceptMutation = useMutation({
        mutationFn: async (requestId) => respondToRequest(requestId, { action: 'ACCEPT' }),
        onSuccess: () => {
            refetchIncoming();
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const rejectMutation = useMutation({
        mutationFn: async ({ requestId, reason }) => respondToRequest(requestId, { action: 'REJECT', rejectionReason: reason }),
        onSuccess: () => {
            setRejectModalId(null);
            setRejectReason('');
            refetchIncoming();
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const { data: myOfferings = [], refetch: refetchOfferings } = useQuery({
        queryKey: ['my-service-offerings'],
        queryFn: async () => {
            try {
                const res = await getMyOfferings();
                return Array.isArray(res.data) ? res.data : [];
            }
            catch {
                return [];
            }
        },
        enabled: !!user?.userId,
    });

    const { data: documents = [], refetch: refetchDocs } = useQuery({
        queryKey: ['provider-documents', user?.userId],
        queryFn: async () => {
            if (!user)
                return [];
            try {
                const res = await getDocuments(user.userId);
                return Array.isArray(res.data) ? res.data : [];
            }
            catch {
                return [];
            }
        },
        enabled: !!user?.userId && isExternal,
    });

    const resetForm = () => {
        setEditingId(null);
        setCategory('Electrician');
        setTitle('');
        setDescription('');
        setExperienceYears('2');
        setAvailability('Weekdays & Weekends');
        setWorkingHours('09:00 - 19:00');
        setContactPreferences('In-App Chat & Call');
        setPriceRs('');
    };

    const saveOfferingMutation = useMutation({
        mutationFn: async () => {
            setStatusBanner({ type: '', text: '' });
            if (!title.trim()) {
                throw new Error(t('Please enter a service title (e.g. Home Electrical Repair).'));
            }
            const pricePaise = priceRs ? Math.round((parseFloat(priceRs) || 0) * 100) : 0;
            const payload = {
                category,
                title: title.trim(),
                description: description.trim(),
                experienceYears: parseInt(experienceYears, 10) || 0,
                availability: availability.trim() || 'Weekdays & Weekends',
                workingHours: workingHours.trim() || '09:00 - 19:00',
                contactPreferences: contactPreferences.trim() || 'In-App Chat',
                pricePaise,
            };
            if (editingId) {
                return updateOffering(editingId, payload);
            }
            return createOffering(payload);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['my-service-offerings'] });
            queryClient.invalidateQueries({ queryKey: ['category-providers'] });
            setStatusBanner({
                type: 'success',
                text: editingId
                    ? t('Service offering updated successfully!')
                    : t('Your service offering is now live in Get a Service!'),
            });
            setShowCreateForm(false);
            resetForm();
        },
        onError: (err) => {
            const raw = err.response?.data?.message || err.message || t('Failed to save offering');
            const friendly = String(raw).includes('ENOTFOUND') || String(raw).includes('ECONNREFUSED')
                ? t('Unable to connect to the server/database. Please check your internet connection and try again.')
                : raw;
            setStatusBanner({
                type: 'error',
                text: friendly,
            });
        },
    });

    const toggleMutation = useMutation({
        mutationFn: async ({ id, isActive }) => toggleOfferingActive(id, !isActive),
        onSuccess: () => {
            refetchOfferings();
            queryClient.invalidateQueries({ queryKey: ['category-providers'] });
        },
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => deleteOffering(id),
        onSuccess: () => {
            refetchOfferings();
            queryClient.invalidateQueries({ queryKey: ['category-providers'] });
            setStatusBanner({ type: 'success', text: t('Service offering removed.') });
        },
    });

    const uploadDocMutation = useMutation({
        mutationFn: async () => {
            if (!user)
                return;
            setStatusBanner({ type: '', text: '' });
            return uploadDocument(myOfferings[0]?.id || user.userId, {
                docType,
                title: docTitle,
                fileUrl: docFileUrl,
                expiryDate: docExpiryDate ? new Date(docExpiryDate) : undefined,
            });
        },
        onSuccess: () => {
            refetchDocs();
            setStatusBanner({ type: 'success', text: t('Document submitted for President verification.') });
        },
        onError: (err) => {
            setStatusBanner({ type: 'error', text: err.response?.data?.message || err.message });
        },
    });

    const startEdit = (off) => {
        setEditingId(off.id || off._id);
        setCategory(off.category || 'Domestic Help');
        setTitle(off.title || '');
        setDescription(off.description || '');
        setExperienceYears(String(off.experienceYears ?? 0));
        setAvailability(off.availability || 'Weekdays & Weekends');
        setWorkingHours(off.workingHours || '09:00 - 19:00');
        setContactPreferences(off.contactPreferences || 'In-App Chat');
        setPriceRs(off.hourlyRatePaise ? String(Math.round(off.hourlyRatePaise / 100)) : '');
        setShowCreateForm(true);
    };

    const hasOfferings = myOfferings.length > 0;
    const isFormVisible = !isExternal && (!hasOfferings || showCreateForm || !!editingId);

    return (
      <>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.innerWrap}>
          <Card style={styles.headerBanner} mode="contained">
            <Card.Content style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text variant="titleLarge" style={{ color: '#FFFFFF', fontWeight: '800' }}>
                  {myOfferings.length > 0 ? t('My Service') : t('Offer a Service')}
                </Text>
                <Text variant="bodySmall" style={{ color: '#BFDBFE', marginTop: 2 }}>
                  {t('Manage your offered services and resident booking requests.')}
                </Text>
              </View>
            </Card.Content>
          </Card>

          {!isExternal && hasOfferings && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                mode={activeSection === 'REQUESTS' ? 'contained' : 'outlined'}
                buttonColor={activeSection === 'REQUESTS' ? '#1E3A8A' : undefined}
                style={{ flex: 1, borderRadius: 12 }}
                onPress={() => { setActiveSection('REQUESTS'); setShowCreateForm(false); }}
              >
                {t('Incoming Requests ({{count}})', { count: incomingRequests.length })}
              </Button>
              <Button
                mode={activeSection === 'OFFERINGS' ? 'contained' : 'outlined'}
                buttonColor={activeSection === 'OFFERINGS' ? '#1E3A8A' : undefined}
                style={{ flex: 1, borderRadius: 12 }}
                onPress={() => setActiveSection('OFFERINGS')}
              >
                {t('My Offerings ({{count}})', { count: myOfferings.length })}
              </Button>
            </View>
          )}

          {!isExternal && hasOfferings && activeSection === 'REQUESTS' && (
            <Card style={styles.card} mode="elevated">
              <Card.Title
                title={t('Incoming Booking Requests')}
                subtitle={t('Residents who booked your service')}
              />
              <Card.Content style={{ gap: 10 }}>
                {incomingRequests.length === 0 ? (
                  <View style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
                    <MaterialCommunityIcons name="inbox-outline" size={38} color="#94A3B8"/>
                    <Text style={{ color: '#64748B', fontWeight: '600' }}>
                      {t('No one has requested your service yet.')}
                    </Text>
                  </View>
                ) : (
                  incomingRequests.map((r) => {
                      const reqId = r._id || r.id;
                      const status = String(r.status || 'PENDING').toUpperCase();
                      const canDecide = ['PENDING', 'NEGOTIATING', 'REQUESTED'].includes(status);
                      const canChat = !['REJECTED', 'DECLINED', 'CANCELLED'].includes(status);
                      return (
                        <View key={reqId} style={styles.offeringCard}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <View style={{ flex: 1 }}>
                              <Text variant="titleSmall" style={{ fontWeight: '800', color: '#0F172A' }}>
                                {r.seekerName || 'Resident'} • Flat {r.flatNumber || '-'}
                              </Text>
                              <Text variant="labelSmall" style={{ color: '#1D4ED8', fontWeight: '700' }}>
                                {r.optionSlug || r.category}
                              </Text>
                            </View>
                            <Chip compact textStyle={{ fontSize: 10, fontWeight: '800' }}>{status}</Chip>
                          </View>
                          {!!(r.description || r.requirementsText) && (
                            <Text variant="bodySmall" style={{ color: '#475569' }}>{r.description || r.requirementsText}</Text>
                          )}
                          <Text variant="labelSmall" style={{ color: '#64748B' }}>
                            {r.preferredDate || '-'} • {r.preferredTime || '-'}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                            {canChat && (
                              <Button mode="contained-tonal" compact icon="chat-outline" onPress={() => router.push(`/(app)/services/chat/${reqId}`)}>
                                {r.unreadChatCount > 0 ? t('Chat ({{count}})', { count: r.unreadChatCount }) : t('Chat')}
                              </Button>
                            )}
                            {canDecide && (
                              <>
                                <Button mode="contained" buttonColor="#15803D" compact loading={acceptMutation.isPending} onPress={() => acceptMutation.mutate(reqId)}>
                                  {t('Accept')}
                                </Button>
                                <Button mode="outlined" textColor="#DC2626" compact onPress={() => { setRejectModalId(reqId); setRejectReason(''); }}>
                                  {t('Reject')}
                                </Button>
                              </>
                            )}
                          </View>
                        </View>
                      );
                  })
                )}
              </Card.Content>
            </Card>
          )}

          {statusBanner.text ? (
            <View style={[styles.banner, statusBanner.type === 'success' ? styles.bannerSuccess : styles.bannerError]}>
              <MaterialCommunityIcons name={statusBanner.type === 'success' ? 'check-circle' : 'alert-circle'} size={18} color={statusBanner.type === 'success' ? '#15803D' : '#DC2626'}/>
              <Text style={[styles.bannerText, { color: statusBanner.type === 'success' ? '#15803D' : '#991B1B' }]}>
                {statusBanner.text}
              </Text>
            </View>
          ) : null}

          {isFormVisible && (
            <Card style={styles.card} mode="elevated">
              <Card.Title
                title={editingId ? t('Edit Service Offering') : t('Create a Service Offering')}
                subtitle={t('Visible to other residents in Get a Service')}
                right={() => hasOfferings ? (
                  <Button compact onPress={() => { setShowCreateForm(false); resetForm(); }}>{t('Close')}</Button>
                ) : null}
              />
              <Card.Content style={{ gap: 12 }}>
                <Text style={styles.fieldLabel}>{t('Service Category')}</Text>
                <View style={styles.pillRow}>
                  {RESIDENT_CATEGORIES.map((cat) => (
                    <TouchableOpacity key={cat} style={[styles.catPill, category === cat && styles.catPillActive]} onPress={() => setCategory(cat)}>
                      <Text style={[styles.catPillText, category === cat && styles.catPillTextActive]}>{translateServiceCategory(cat)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TextInput
                  label={t('Service Title')}
                  value={title}
                  onChangeText={setTitle}
                  mode="outlined"
                  placeholder={t('e.g. Home Electrical & Switchboard Repair')}
                  style={{ backgroundColor: '#FFFFFF' }}
                />

                <TextInput
                  label={t('Description of the Service')}
                  value={description}
                  onChangeText={setDescription}
                  mode="outlined"
                  multiline
                  numberOfLines={3}
                  placeholder={t('Describe what you offer, tools/skills, and specialties...')}
                  style={{ backgroundColor: '#FFFFFF' }}
                />

                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <TextInput
                    label={t('Experience (Years)')}
                    value={experienceYears}
                    onChangeText={setExperienceYears}
                    keyboardType="numeric"
                    mode="outlined"
                    style={{ flex: 1, minWidth: 140, backgroundColor: '#FFFFFF' }}
                  />
                  <TextInput
                    label={t('Optional Charges (₹)')}
                    value={priceRs}
                    onChangeText={setPriceRs}
                    keyboardType="numeric"
                    mode="outlined"
                    placeholder={t('e.g. 300')}
                    left={<TextInput.Affix text="₹ "/>}
                    style={{ flex: 1, minWidth: 160, backgroundColor: '#FFFFFF' }}
                  />
                </View>

                <TextInput
                  label={t('Availability')}
                  value={availability}
                  onChangeText={setAvailability}
                  mode="outlined"
                  placeholder={t('e.g. Weekdays & Weekends')}
                  style={{ backgroundColor: '#FFFFFF' }}
                />

                <TextInput
                  label={t('Working Hours')}
                  value={workingHours}
                  onChangeText={setWorkingHours}
                  mode="outlined"
                  placeholder={t('e.g. 09:00 - 19:00')}
                  style={{ backgroundColor: '#FFFFFF' }}
                />

                <TextInput
                  label={t('Contact Preferences')}
                  value={contactPreferences}
                  onChangeText={setContactPreferences}
                  mode="outlined"
                  placeholder={t('e.g. In-App Chat / WhatsApp / Phone')}
                  style={{ backgroundColor: '#FFFFFF' }}
                />

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button
                    mode="contained"
                    buttonColor="#1E3A8A"
                    style={{ flex: 1 }}
                    loading={saveOfferingMutation.isPending}
                    onPress={() => saveOfferingMutation.mutate()}
                  >
                    {editingId ? t('Update Offering') : t('Publish Service Offering')}
                  </Button>
                  {editingId && (
                    <Button mode="outlined" onPress={resetForm}>
                      {t('Cancel')}
                    </Button>
                  )}
                </View>
              </Card.Content>
            </Card>
          )}

          {(isExternal || (hasOfferings && activeSection === 'OFFERINGS')) && (
            <Card style={styles.card} mode="elevated">
              <Card.Title
                title={t('My Offered Services')}
                subtitle={t('Manage, deactivate, or remove your offerings')}
                right={() => !isExternal && !showCreateForm ? (
                  <Button compact icon="plus" onPress={() => { resetForm(); setShowCreateForm(true); }}>{t('Add New')}</Button>
                ) : null}
              />
            <Card.Content style={{ gap: 12 }}>
              {myOfferings.length === 0 ? (
                <Text style={{ color: '#64748B', textAlign: 'center', paddingVertical: 16 }}>
                  {t('You have not published any service offerings yet.')}
                </Text>
              ) : (
                myOfferings.map((off) => {
                  const id = off.id || off._id;
                  const active = off.isActive !== false;
                  return (
                    <View key={id} style={styles.offeringCard}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          <Text variant="titleMedium" style={{ fontWeight: '700', color: '#0F172A' }}>
                            {off.title || off.category}
                          </Text>
                          <Text variant="labelSmall" style={{ color: '#1D4ED8', fontWeight: '700' }}>
                            {off.category} • {off.experienceYears || 0} yrs exp
                          </Text>
                        </View>
                        <Chip compact style={{ backgroundColor: active ? '#DCFCE7' : '#F1F5F9' }} textStyle={{ color: active ? '#15803D' : '#64748B', fontWeight: '700', fontSize: 11 }}>
                          {active ? t('ACTIVE') : t('INACTIVE')}
                        </Chip>
                      </View>
                      {!!off.description && <Text variant="bodySmall" style={{ color: '#475569' }}>{off.description}</Text>}
                      <Text variant="labelSmall" style={{ color: '#64748B' }}>
                        {t('Availability')}: {off.availability} • {off.workingHours}
                        {off.hourlyRatePaise > 0 ? ` • ₹${Math.round(off.hourlyRatePaise / 100)}` : ''}
                      </Text>
                      {!isExternal && (
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                          <Button mode="outlined" compact icon="pencil" onPress={() => startEdit(off)}>
                            {t('Edit')}
                          </Button>
                          <Button mode="outlined" compact icon={active ? 'pause-circle' : 'play-circle'} onPress={() => toggleMutation.mutate({ id, isActive: active })}>
                            {active ? t('Deactivate') : t('Activate')}
                          </Button>
                          <Button
                            mode="text"
                            compact
                            textColor="#DC2626"
                            icon="delete"
                            onPress={() => {
                              Alert.alert(t('Remove Offering'), t('Are you sure you want to remove this service offering?'), [
                                { text: t('Cancel') },
                                { text: t('Remove'), style: 'destructive', onPress: () => deleteMutation.mutate(id) },
                              ]);
                            }}
                          >
                            {t('Remove')}
                          </Button>
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </Card.Content>
          </Card>
          )}

          {isExternal && (
            <Card style={styles.card} mode="elevated">
              <Card.Title title={t('Verification Documents')} subtitle={t('Visible ONLY to you and the Society President')}/>
              <Card.Content style={{ gap: 12 }}>
                {documents.map((d, idx) => (
                  <View key={d.id || d._id || idx} style={styles.docItem}>
                    <View style={{ flex: 1 }}>
                      <Text variant="titleSmall" style={{ fontWeight: '600' }}>{d.title}</Text>
                      <Text variant="bodySmall" style={{ color: '#757575' }}>{d.docType}</Text>
                    </View>
                    <Chip compact style={{ backgroundColor: d.status === 'APPROVED' ? '#C8E6C9' : '#FFF9C4' }}>
                      {t(d.status)}
                    </Chip>
                  </View>
                ))}
                <Divider />
                <TextInput label={t('Document Title')} value={docTitle} onChangeText={setDocTitle} mode="outlined" style={{ backgroundColor: '#FFFFFF' }}/>
                <TextInput label={t('Document Type')} value={docType} onChangeText={setDocType} mode="outlined" style={{ backgroundColor: '#FFFFFF' }}/>
                <TextInput label={t('Document Expiry Date (YYYY-MM-DD)')} value={docExpiryDate} onChangeText={setDocExpiryDate} mode="outlined" style={{ backgroundColor: '#FFFFFF' }}/>
                <Button mode="contained" buttonColor="#15803D" icon="file-upload" loading={uploadDocMutation.isPending} onPress={() => uploadDocMutation.mutate()}>
                  {t('Submit Document for Verification')}
                </Button>
              </Card.Content>
            </Card>
          )}
        </View>
      </ScrollView>

      <Modal visible={!!rejectModalId} transparent animationType="fade" onRequestClose={() => setRejectModalId(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 20 }}>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, maxWidth: 460, width: '100%', alignSelf: 'center' }}>
            <Text variant="titleMedium" style={{ fontWeight: '800', color: '#0F172A' }}>{t('Reject Booking Request')}</Text>
            <TextInput
              label={t('Reason (Optional)')}
              value={rejectReason}
              onChangeText={setRejectReason}
              mode="outlined"
              multiline
              numberOfLines={3}
              style={{ marginTop: 10, backgroundColor: '#FFFFFF' }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
              <Button onPress={() => setRejectModalId(null)}>{t('Cancel')}</Button>
              <Button
                mode="contained"
                buttonColor="#DC2626"
                loading={rejectMutation.isPending}
                onPress={() => rejectMutation.mutate({ requestId: rejectModalId, reason: rejectReason.trim() || 'Unavailable' })}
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
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 780, alignSelf: 'center', gap: 14 },
    headerBanner: { backgroundColor: '#1E3A8A', borderRadius: 16 },
    banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1 },
    bannerSuccess: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
    bannerError: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
    bannerText: { fontSize: 13, fontWeight: '700', flex: 1 },
    card: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    catPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1' },
    catPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    catPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    catPillTextActive: { color: '#FFFFFF' },
    offeringCard: { padding: 12, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', gap: 6 },
    docItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#EEEEEE' },
});
