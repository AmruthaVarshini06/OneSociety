import React, { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, View, Modal, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { Card, Text, Button, Chip, Avatar, Badge, Divider, TextInput, ActivityIndicator } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../../src/store/auth';
import { getMyProviderDashboard } from '../../../src/services/service-hub-providers';
import { getProviderRequests, respondToRequest } from '../../../src/services/service-hub-requests';
import { getNotifications, markNotificationRead, markAllNotificationsRead } from '../../../src/services/notifications';
import { getSocket } from '../../../src/services/socket';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
const STATUS_STYLE = {
    PENDING: { bg: '#FEF3C7', text: '#B45309' },
    NEGOTIATING: { bg: '#FFEDD5', text: '#C2410C' },
    REQUESTED: { bg: '#FEF3C7', text: '#B45309' },
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D' },
    ACTIVE: { bg: '#DCFCE7', text: '#15803D' },
    IN_PROGRESS: { bg: '#DBEAFE', text: '#1D4ED8' },
    COMPLETED: { bg: '#F1F5F9', text: '#334155' },
    REJECTED: { bg: '#FEE2E2', text: '#B91C1C' },
    DECLINED: { bg: '#FEE2E2', text: '#B91C1C' },
    CANCELLED: { bg: '#F1F5F9', text: '#64748B' },
};
export default function ProviderHomeScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const logout = useAuthStore((s) => s.logout);
    const [activeTab, setActiveTab] = useState('HOME');
    const [rejectModalId, setRejectModalId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');

    const { data: dashboard } = useQuery({
        queryKey: ['external-provider-dashboard', user?.userId],
        queryFn: async () => {
            const res = await getMyProviderDashboard();
            return res.data;
        },
    });

    const { data: requests = [], isLoading, refetch: refetchReqs } = useQuery({
        queryKey: ['provider-inbox-requests'],
        queryFn: async () => {
            const res = await getProviderRequests();
            return Array.isArray(res.data) ? res.data : [];
        },
        refetchInterval: 8000,
    });

    const { data: notifList = [], refetch: refetchNotifs } = useQuery({
        queryKey: ['provider-notifications'],
        queryFn: async () => {
            try {
                const data = await getNotifications({ limit: 40 });
                return Array.isArray(data?.notifications) ? data.notifications : (Array.isArray(data) ? data : []);
            }
            catch {
                return [];
            }
        },
        refetchInterval: 8000,
    });

    useEffect(() => {
        try {
            const s = getSocket();
            const onUpdate = () => {
                refetchReqs();
                refetchNotifs();
            };
            s.on('notification:new', onUpdate);
            s.on('service:chat:message', onUpdate);
            return () => {
                s.off('notification:new', onUpdate);
                s.off('service:chat:message', onUpdate);
            };
        }
        catch {
            return undefined;
        }
    }, [refetchReqs, refetchNotifs]);

    const acceptMutation = useMutation({
        mutationFn: async (requestId) => respondToRequest(requestId, { action: 'ACCEPT' }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
            queryClient.invalidateQueries({ queryKey: ['provider-notifications'] });
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const rejectMutation = useMutation({
        mutationFn: async ({ requestId, reason }) => respondToRequest(requestId, { action: 'REJECT', rejectionReason: reason }),
        onSuccess: () => {
            setRejectModalId(null);
            setRejectReason('');
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
            queryClient.invalidateQueries({ queryKey: ['provider-notifications'] });
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const profile = dashboard?.profile;
    const isTutor = profile?.serviceCategory === 'TUTOR';
    const displayName = profile?.name || user?.fullName || user?.username || 'Provider';
    const initials = String(displayName).trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    const unreadNotifs = notifList.filter((n) => !n.isRead).length;

    const handleLogout = async () => {
        await logout();
        router.replace('/(auth)/login');
    };

    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.topHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
            {profile?.profilePhotoUrl ? (
              <Avatar.Image size={44} source={{ uri: profile.profilePhotoUrl }}/>
            ) : (
              <Avatar.Text size={44} label={initials} style={{ backgroundColor: 'rgba(255,255,255,0.2)' }} color="#FFFFFF"/>
            )}
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={{ color: '#FFFFFF', fontWeight: '900' }} numberOfLines={1}>
                {displayName}
              </Text>
              <Text variant="labelSmall" style={{ color: '#BFDBFE' }}>
                {isTutor ? t('External Tutor Dashboard') : t('External Housemaid Dashboard')}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.tabBar}>
          {[
              { key: 'HOME', label: 'Home', icon: 'home-outline' },
              { key: 'NOTIFICATIONS', label: 'Notifications', icon: 'bell-outline', badge: unreadNotifs },
              { key: 'PROFILE', label: 'My Profile', icon: 'account-outline' },
          ].map((tab) => {
              const active = activeTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.tabItem, active && styles.tabItemActive]}
                  onPress={() => setActiveTab(tab.key)}
                  activeOpacity={0.75}
                >
                  <MaterialCommunityIcons name={tab.icon} size={20} color={active ? '#1E3A8A' : '#64748B'}/>
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{t(tab.label)}</Text>
                  {tab.badge > 0 && <Badge size={16} style={{ backgroundColor: '#EF4444' }}>{tab.badge}</Badge>}
                </TouchableOpacity>
              );
          })}
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={isLoading} onRefresh={() => { refetchReqs(); refetchNotifs(); }}/>}
        >
          <View style={styles.innerWrap}>
            {activeTab === 'HOME' && (
              <>
                <Text variant="titleMedium" style={styles.sectionTitle}>
                  {t('Resident Booking Requests')} ({requests.length})
                </Text>

                {isLoading && <ActivityIndicator animating={true} style={{ marginTop: 24 }}/>}

                {!isLoading && requests.length === 0 && (
                  <Card style={styles.card} mode="outlined">
                    <Card.Content style={{ alignItems: 'center', paddingVertical: 32 }}>
                      <MaterialCommunityIcons name="inbox-outline" size={44} color="#94A3B8"/>
                      <Text style={{ color: '#64748B', marginTop: 8 }}>
                        {t('No booking requests received yet.')}
                      </Text>
                    </Card.Content>
                  </Card>
                )}

                {requests.map((r) => {
                    const reqId = r._id || r.id;
                    const status = String(r.status || 'PENDING').toUpperCase();
                    const canDecide = ['PENDING', 'NEGOTIATING', 'REQUESTED'].includes(status);
                    const canChat = !['REJECTED', 'DECLINED', 'CANCELLED'].includes(status);
                    const st = STATUS_STYLE[status] || { bg: '#F1F5F9', text: '#334155' };
                    return (
                      <Card key={reqId} style={styles.card} mode="elevated">
                        <Card.Content style={{ gap: 8 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <View style={{ flex: 1 }}>
                              <Text variant="titleMedium" style={{ fontWeight: '800', color: '#0F172A' }}>
                                {r.seekerName || 'Resident'} • Flat {r.flatNumber || '-'}
                              </Text>
                              <Text variant="bodySmall" style={{ color: '#1D4ED8', fontWeight: '700' }}>
                                {r.optionSlug || r.category}
                              </Text>
                            </View>
                            <Chip compact style={{ backgroundColor: st.bg }} textStyle={{ color: st.text, fontWeight: '800', fontSize: 10 }}>
                              {status}
                            </Chip>
                          </View>

                          <Divider />

                          {!!(r.description || r.requirementsText) && (
                            <Text variant="bodySmall" style={{ color: '#334155' }}>
                              {t('Details')}: {r.description || r.requirementsText}
                            </Text>
                          )}
                          <Text variant="bodySmall" style={{ color: '#475569' }}>
                            {t('Preferred Date & Time')}: {r.preferredDate || '-'} • {r.preferredTime || '-'}
                          </Text>
                          {!!r.seekerPhone && (
                            <Text variant="bodySmall" style={{ color: '#475569' }}>
                              {t('Contact')}: {r.seekerPhone}
                            </Text>
                          )}
                          {!!r.rejectionReason && (
                            <Text variant="bodySmall" style={{ color: '#B91C1C', fontWeight: '600' }}>
                              {t('Rejection Reason')}: {r.rejectionReason}
                            </Text>
                          )}

                          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                            {canChat && (
                              <Button
                                mode="contained-tonal"
                                icon="chat-outline"
                                compact
                                onPress={() => router.push(`/(app)/services/chat/${reqId}`)}
                              >
                                {r.unreadChatCount > 0 ? t('Chat ({{count}})', { count: r.unreadChatCount }) : t('Chat')}
                              </Button>
                            )}
                            {canDecide && (
                              <>
                                <Button
                                  mode="contained"
                                  buttonColor="#15803D"
                                  compact
                                  loading={acceptMutation.isPending}
                                  onPress={() => acceptMutation.mutate(reqId)}
                                >
                                  {t('Accept')}
                                </Button>
                                <Button
                                  mode="outlined"
                                  textColor="#DC2626"
                                  compact
                                  onPress={() => { setRejectModalId(reqId); setRejectReason(''); }}
                                >
                                  {t('Reject')}
                                </Button>
                              </>
                            )}
                          </View>
                        </Card.Content>
                      </Card>
                    );
                })}
              </>
            )}

            {activeTab === 'NOTIFICATIONS' && (
              <>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text variant="titleMedium" style={styles.sectionTitle}>{t('Notifications')}</Text>
                  {unreadNotifs > 0 && (
                    <Button compact onPress={async () => { await markAllNotificationsRead(); refetchNotifs(); }}>
                      {t('Mark all read')}
                    </Button>
                  )}
                </View>

                {notifList.length === 0 ? (
                  <Card style={styles.card} mode="outlined">
                    <Card.Content style={{ alignItems: 'center', paddingVertical: 32 }}>
                      <Text style={{ color: '#64748B' }}>{t('No notifications yet.')}</Text>
                    </Card.Content>
                  </Card>
                ) : (
                  notifList.map((n) => (
                    <TouchableOpacity
                      key={n.id}
                      onPress={async () => {
                        if (!n.isRead) {
                          await markNotificationRead(n.id);
                          refetchNotifs();
                        }
                        if (n.type === 'SERVICE_CHAT_MESSAGE' && n.referenceId) {
                          router.push(`/(app)/services/chat/${n.referenceId}`);
                        } else {
                          setActiveTab('HOME');
                        }
                      }}
                      style={[styles.notifCard, !n.isRead && styles.notifUnread]}
                    >
                      <Text style={{ fontWeight: '700', color: '#0F172A' }}>{n.title}</Text>
                      <Text style={{ fontSize: 13, color: '#475569', marginTop: 2 }}>{n.body}</Text>
                      <Text style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>{new Date(n.createdAt).toLocaleString()}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </>
            )}

            {activeTab === 'PROFILE' && (
              <Card style={styles.card} mode="elevated">
                <Card.Title title={t('My Profile')} subtitle={isTutor ? t('External Tutor') : t('External Housemaid')}/>
                <Card.Content style={{ gap: 8 }}>
                  <Text>{t('Full Name')}: {displayName}</Text>
                  <Text>{t('Username')}: @{profile?.username || user?.username}</Text>
                  <Text>{t('Phone')}: {profile?.phone || '-'}</Text>
                  <Text>{t('Email')}: {profile?.email || '-'}</Text>
                  <Text>{t('Category')}: {profile?.serviceCategory || 'MAID'}</Text>
                  <Text>{t('Experience')}: {profile?.experienceYears || 0} yrs</Text>
                  <Text>{t('Availability')}: {profile?.availability || '-'} ({profile?.workingHours || '-'})</Text>
                  <Text>{t('Verification Status')}: {profile?.verificationStatus || 'VERIFIED'}</Text>
                  <Divider style={{ marginVertical: 8 }}/>
                  <Button mode="contained" buttonColor="#DC2626" icon="logout" onPress={handleLogout}>
                    {t('Logout')}
                  </Button>
                </Card.Content>
              </Card>
            )}
          </View>
        </ScrollView>

        <Modal visible={!!rejectModalId} transparent animationType="fade" onRequestClose={() => setRejectModalId(null)}>
          <View style={styles.modalBg}>
            <View style={styles.modalBox}>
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
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    topHeader: { backgroundColor: '#1E3A8A', paddingHorizontal: 16, paddingVertical: 14 },
    tabBar: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
    tabItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: 'transparent' },
    tabItemActive: { borderBottomColor: '#1E3A8A', backgroundColor: '#EFF6FF' },
    tabText: { fontSize: 13, fontWeight: '700', color: '#64748B' },
    tabTextActive: { color: '#1E3A8A' },
    scroll: { flexGrow: 1, padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 760, alignSelf: 'center', gap: 12 },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    card: { borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    notifCard: { padding: 14, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    notifUnread: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
    modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 20 },
    modalBox: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, maxWidth: 460, width: '100%', alignSelf: 'center' },
});
