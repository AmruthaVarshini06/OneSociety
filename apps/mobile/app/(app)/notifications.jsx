import React, { useState, useMemo } from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity, RefreshControl } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getNotifications, markNotificationRead, markAllNotificationsRead, deleteNotification, clearAllNotifications, } from '../../src/services/notifications';
import { resolveNotificationRoute } from '../../src/services/pushNotifications';
import { useAuthStore } from '../../src/store/auth';
import TranslatedText from '../../src/components/TranslatedText';
import { ModuleHeader } from '../../src/components/ModuleHeader';
import SpeakButton from '../../src/components/SpeakButton';

const CATEGORY_FILTERS = [
    { key: 'ALL', label: 'All Topics' },
    { key: 'SECURITY', label: 'Security' },
    { key: 'COMPLAINTS', label: 'Complaints' },
    { key: 'PAYMENTS', label: 'Payments' },
    { key: 'SERVICES', label: 'Services' },
    { key: 'GROUP_BUY', label: 'Group Buy' },
    { key: 'RENTALS', label: 'Rentals' },
];

function formatRelativeTime(dateStr, t) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60_000);
    if (mins < 1)
        return t('Just now');
    if (mins < 60)
        return t('{{count}}m ago', { count: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24)
        return t('{{count}}h ago', { count: hours });
    const days = Math.floor(hours / 24);
    return t('{{count}}d ago', { count: days });
}

function getDateGroupLabel(dateStr) {
    const d = new Date(dateStr);
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startYesterday = startToday - 86_400_000;
    const t = d.getTime();
    if (t >= startToday)
        return 'Today';
    if (t >= startYesterday)
        return 'Yesterday';
    return 'Earlier';
}

function getNotifMeta(notif) {
    const type = (notif.type || '').toUpperCase();
    const title = (notif.title || '').toLowerCase();
    const body = (notif.body || '').toLowerCase();
    const text = `${type} ${title} ${body}`;

    if (type.includes('RESIDENT_REGISTRATION_REQUEST')) {
        return { category: 'SERVICES', icon: 'account-plus-outline', color: '#15803D', bg: '#DCFCE7', cta: 'Review Request' };
    }
    if (type.includes('RESIDENT_REGISTRATION_')) {
        return { category: 'SERVICES', icon: 'account-check-outline', color: '#1E40AF', bg: '#DBEAFE', cta: 'View Status' };
    }
    if (text.includes('complaint') || text.includes('leak') || text.includes('cluster') || type.includes('ISSUE')) {
        return { category: 'COMPLAINTS', icon: 'alert-circle-outline', color: '#D97706', bg: '#FEF3C7', cta: 'View Complaint' };
    }
    if (text.includes('maintenance') || text.includes('due') || type.includes('PAYMENT') || type.includes('ESCROW')) {
        return { category: 'PAYMENTS', icon: 'credit-card-outline', color: '#15803D', bg: '#DCFCE7', cta: 'View Payment' };
    }
    if (text.includes('provider') || text.includes('maid') || text.includes('service') || type.includes('SERVICE')) {
        return { category: 'SERVICES', icon: 'account-wrench-outline', color: '#0284C7', bg: '#E0F2FE', cta: 'View Service' };
    }
    if (type.includes('RENTAL') || type.includes('BOOKING') || type.includes('EXTENSION') || text.includes('rental')) {
        return { category: 'RENTALS', icon: 'swap-horizontal-circle-outline', color: '#16A34A', bg: '#DCFCE7', cta: 'View Rental' };
    }
    if (type.includes('VISITOR_')) {
        return { category: 'SECURITY', icon: 'shield-account-outline', color: '#0F766E', bg: '#CCFBF1', cta: 'Open Visitor Module' };
    }
    if (type.includes('SHIFT_HANDOVER') || type.includes('HANDOVER') || type.includes('EMERGENCY') || title.includes('shift handover')) {
        return { category: 'SECURITY', icon: 'shield-account-outline', color: '#1E3A8A', bg: '#DBEAFE', cta: 'View Handover' };
    }
    if (type.includes('DELIVERY') || type.includes('PASS') || type.includes('GATE') || text.includes('group') || text.includes('mango') || text.includes('qr pass')) {
        return { category: 'GROUP_BUY', icon: 'package-variant-closed', color: '#1D4ED8', bg: '#DBEAFE', cta: 'View Group Order' };
    }
    return { category: 'OTHER', icon: 'bell-ring-outline', color: '#1E40AF', bg: '#EFF6FF', cta: 'View Details' };
}

export default function NotificationsScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const isSecondaryMember = user?.role === 'secondary_member';
    const availableCategories = useMemo(
        () => (isSecondaryMember
            ? [
                { key: 'ALL', label: 'All Topics' },
                { key: 'SECURITY', label: 'Visitor & Gate' },
            ]
            : CATEGORY_FILTERS),
        [isSecondaryMember]
    );
    const [filterUnreadOnly, setFilterUnreadOnly] = useState(false);
    const [activeCategory, setActiveCategory] = useState('ALL');

    const { data, isLoading, isError, refetch, isFetching } = useQuery({
        queryKey: ['notifications', user?.userId, filterUnreadOnly],
        queryFn: () => getNotifications({ isRead: filterUnreadOnly ? false : undefined }),
    });

    const notifications = data?.notifications ?? [];
    const unreadCount = data?.unreadCount ?? 0;
    const totalCount = data?.total ?? notifications.length;

    const groupedSections = useMemo(() => {
        const filtered = activeCategory === 'ALL'
            ? notifications
            : notifications.filter((n) => getNotifMeta(n).category === activeCategory);

        const buckets = { Today: [], Yesterday: [], Earlier: [] };
        for (const n of filtered) {
            const label = getDateGroupLabel(n.createdAt);
            buckets[label].push(n);
        }
        return ['Today', 'Yesterday', 'Earlier']
            .filter((k) => buckets[k].length > 0)
            .map((k) => ({ title: k, items: buckets[k] }));
    }, [notifications, activeCategory]);

    const invalidateAll = () => {
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
        queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
    };

    const markReadMutation = useMutation({
        mutationFn: (id) => markNotificationRead(id),
        onSuccess: invalidateAll,
    });

    const markAllReadMutation = useMutation({
        mutationFn: () => markAllNotificationsRead(),
        onSuccess: invalidateAll,
    });

    const deleteNotifMutation = useMutation({
        mutationFn: (id) => deleteNotification(id),
        onSuccess: invalidateAll,
    });

    const clearAllMutation = useMutation({
        mutationFn: () => clearAllNotifications(),
        onSuccess: invalidateAll,
    });

    const handleNotificationPress = (notif) => {
        const notifId = notif.id || notif._id;
        if (!notif.isRead && notifId) {
            markReadMutation.mutate(notifId);
        }
        const route = resolveNotificationRoute(notif, user?.role);
        if (route) {
            router.push(route);
        }
    };

    if (isLoading) {
        return (
          <SafeAreaView style={styles.center}>
            <ActivityIndicator size="large" color="#1E40AF"/>
            <Text style={styles.subtext}>{t('Loading notifications...')}</Text>
          </SafeAreaView>
        );
    }

    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <ModuleHeader title={t('Notifications')} subtitle={t('Society Alerts & Updates')} showBack={true}/>
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch}/>}
        >
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1 }}>
                  <Text variant="headlineSmall" style={styles.heroTitle}>{t('Notifications')}</Text>
                  <Text style={styles.heroSub}>
                    {isSecondaryMember
                        ? t('Real-time updates on family visitor requests and approvals')
                        : t('Updates on maintenance dues, complaints, rentals, and group orders')}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {unreadCount > 0 && (
                    <TouchableOpacity
                      style={styles.markAllBtn}
                      disabled={markAllReadMutation.isPending}
                      onPress={() => markAllReadMutation.mutate()}
                    >
                      <MaterialCommunityIcons name="check-all" size={16} color="#1E3A8A"/>
                      <Text style={styles.markAllText}>{t('notifications.markAllRead')}</Text>
                    </TouchableOpacity>
                  )}
                  {notifications.length > 0 && (
                    <TouchableOpacity
                      style={[styles.markAllBtn, { backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }]}
                      disabled={clearAllMutation.isPending}
                      onPress={() => clearAllMutation.mutate()}
                    >
                      <MaterialCommunityIcons name="trash-can-outline" size={15} color="#FFFFFF"/>
                      <Text style={[styles.markAllText, { color: '#FFFFFF' }]}>{t('Clear All')}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>

            <View style={styles.controlsCard}>
              {notifications.length > 0 ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                  <SpeakButton
                    text={`${notifications[0].title || ''}. ${notifications[0].body || ''}`}
                    label={t('Read Latest Alert')}
                    compact
                  />
                </View>
              ) : null}
              <View style={styles.tabsRow}>
                <TouchableOpacity
                  style={[styles.tabPill, !filterUnreadOnly && styles.tabPillActive]}
                  onPress={() => setFilterUnreadOnly(false)}
                >
                  <Text style={[styles.tabText, !filterUnreadOnly && styles.tabTextActive]}>
                    {t('All')} ({totalCount})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.tabPill, filterUnreadOnly && styles.tabPillActive]}
                  onPress={() => setFilterUnreadOnly(true)}
                >
                  <Text style={[styles.tabText, filterUnreadOnly && styles.tabTextActive]}>
                    {t('Unread')} ({unreadCount})
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.catRow}
              >
                {availableCategories.map((cat) => {
                    const active = activeCategory === cat.key;
                    return (
                      <TouchableOpacity
                        key={cat.key}
                        style={[styles.catPill, active && styles.catPillActive]}
                        onPress={() => setActiveCategory(cat.key)}
                      >
                        <Text style={[styles.catPillText, active && styles.catPillTextActive]}>
                          {t(cat.label)}
                        </Text>
                      </TouchableOpacity>
                    );
                })}
              </ScrollView>
            </View>

            {isError && (
              <View style={styles.stateCard}>
                <MaterialCommunityIcons name="wifi-alert" size={34} color="#DC2626"/>
                <Text style={styles.errorText}>{t('Failed to load notifications.')}</Text>
                <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
                  <Text style={styles.retryBtnText}>{t('Retry')}</Text>
                </TouchableOpacity>
              </View>
            )}
            {!isError && groupedSections.length === 0 ? (
              <View style={styles.stateCard}>
                <View style={styles.emptyIconCircle}>
                  <MaterialCommunityIcons name="bell-check-outline" size={34} color="#1E40AF"/>
                </View>
                <Text variant="titleMedium" style={styles.emptyTitle}>
                  {t('No Notifications')}
                </Text>
                <Text style={[styles.subtext, { textAlign: 'center', maxWidth: 380 }]}>
                  {filterUnreadOnly || activeCategory !== 'ALL'
                    ? t('No notifications match your current filter.')
                    : t('Group buying updates, delivery alerts, and society broadcasts will appear here.')}
                </Text>
              </View>
            ) : (
              groupedSections.map((section) => (
                <View key={section.title} style={styles.sectionBlock}>
                  <Text style={styles.sectionHeading}>{t(section.title)}</Text>
                  <View style={styles.sectionList}>
                    {section.items.map((notif, idx) => {
                        const meta = getNotifMeta(notif);
                        const notifId = notif.id || notif._id;
                        const notifKey = notifId || idx;
                        const targetRoute = resolveNotificationRoute(notif);
                        return (
                          <TouchableOpacity
                            key={notifKey}
                            activeOpacity={0.88}
                            style={[styles.notifCard, !notif.isRead && styles.unreadCard]}
                            onPress={() => handleNotificationPress(notif)}
                          >
                            <View style={[styles.iconBox, { backgroundColor: meta.bg }]}>
                              <MaterialCommunityIcons name={meta.icon} size={22} color={meta.color}/>
                            </View>

                            <View style={styles.notifContent}>
                              <View style={styles.titleRow}>
                                <TranslatedText
                                  variant="titleSmall"
                                  style={[styles.title, !notif.isRead && styles.unreadTitle]}
                                  numberOfLines={2}
                                >
                                  {notif.title}
                                </TranslatedText>
                                <View style={styles.timeRow}>
                                  {!notif.isRead && <View style={styles.unreadDot}/>}
                                  <Text style={styles.timeText}>{formatRelativeTime(notif.createdAt, t)}</Text>
                                </View>
                              </View>

                              <TranslatedText style={[styles.bodyText, !notif.isRead && styles.unreadBody]}>
                                {notif.body}
                              </TranslatedText>

                              <View style={styles.footerRow}>
                                {targetRoute ? (
                                  <View style={styles.ctaRow}>
                                    <Text style={[styles.tapNotice, { color: meta.color }]}>
                                      {t(meta.cta)}
                                    </Text>
                                    <MaterialCommunityIcons name="arrow-right" size={14} color={meta.color}/>
                                  </View>
                                ) : <View />}

                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                  {!notif.isRead && notifId && (
                                    <TouchableOpacity
                                      style={styles.inlineReadBtn}
                                      onPress={(e) => {
                                          e?.stopPropagation?.();
                                          markReadMutation.mutate(notifId);
                                      }}
                                    >
                                      <MaterialCommunityIcons name="check" size={14} color="#1E40AF"/>
                                      <Text style={styles.inlineReadText}>{t('Mark read')}</Text>
                                    </TouchableOpacity>
                                  )}
                                  {notifId && (
                                    <TouchableOpacity
                                      style={[styles.inlineReadBtn, { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1 }]}
                                      onPress={(e) => {
                                          e?.stopPropagation?.();
                                          deleteNotifMutation.mutate(notifId);
                                      }}
                                    >
                                      <MaterialCommunityIcons name="close" size={14} color="#DC2626"/>
                                      <Text style={[styles.inlineReadText, { color: '#DC2626' }]}>{t('Clear')}</Text>
                                    </TouchableOpacity>
                                  )}
                                </View>
                              </View>
                            </View>
                          </TouchableOpacity>
                        );
                    })}
                  </View>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F1F5F9', gap: 10 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 18,
        shadowColor: '#1E3A8A',
        shadowOpacity: 0.16,
        shadowRadius: 10,
        elevation: 3,
    },
    heroTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    heroSub: { color: '#DBEAFE', fontSize: 13, marginTop: 4 },
    markAllBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    markAllText: { color: '#1E3A8A', fontWeight: '700', fontSize: 12 },
    controlsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    tabsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, backgroundColor: '#F1F5F9', padding: 4, borderRadius: 12 },
    tabPill: {
        flex: 1,
        minWidth: 110,
        paddingVertical: 9,
        paddingHorizontal: 8,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabPillActive: { backgroundColor: '#1E40AF' },
    tabText: { fontSize: 13, fontWeight: '700', color: '#475569', textAlign: 'center' },
    tabTextActive: { color: '#FFFFFF' },
    catRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    catPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    catPillActive: { backgroundColor: '#EFF6FF', borderColor: '#1E40AF' },
    catPillText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    catPillTextActive: { color: '#1E40AF', fontWeight: '700' },
    sectionBlock: { gap: 8 },
    sectionHeading: { fontSize: 12, fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: 0.5, paddingHorizontal: 4 },
    sectionList: { gap: 10 },
    notifCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    unreadCard: {
        backgroundColor: '#F8FAFF',
        borderColor: '#93C5FD',
        borderLeftWidth: 4,
        borderLeftColor: '#1D4ED8',
    },
    iconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    notifContent: { flex: 1, gap: 4 },
    titleRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
    title: { fontWeight: '700', color: '#1E293B', flex: 1, minWidth: 140 },
    unreadTitle: { fontWeight: '800', color: '#0F172A' },
    timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#1D4ED8' },
    timeText: { fontSize: 11, color: '#64748B', fontWeight: '600' },
    bodyText: { color: '#475569', fontSize: 13, lineHeight: 19 },
    unreadBody: { color: '#1E293B' },
    footerRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 4 },
    ctaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    tapNotice: { fontSize: 12, fontWeight: '700' },
    inlineReadBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    inlineReadText: { fontSize: 11, fontWeight: '700', color: '#1E40AF' },
    stateCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyIconCircle: {
        width: 68,
        height: 68,
        borderRadius: 34,
        backgroundColor: '#EFF6FF',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontWeight: '800', color: '#0F172A' },
    subtext: { color: '#64748B', fontSize: 13 },
    errorText: { color: '#DC2626', fontSize: 14, fontWeight: '700' },
    retryBtn: { backgroundColor: '#1E40AF', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, marginTop: 4 },
    retryBtnText: { color: '#FFFFFF', fontWeight: '700' },
});
