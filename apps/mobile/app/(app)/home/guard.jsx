import React, { useState, useEffect, useCallback } from 'react';
import { StyleSheet, ScrollView, View, Pressable, RefreshControl } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/store/auth';
import { getLiveGateDashboard, getHandovers, markHandoverRead, listVisitorRequests } from '../../../src/services/society-help';
import { getSocket } from '../../../src/services/socket';
import { formatLocaleNumber, formatLocaleDate, formatLocaleTime } from '../../../src/i18n/index';
import TranslatedText from '../../../src/components/TranslatedText';

export default function GuardHomeScreen() {
    const { t, i18n } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const [headcount, setHeadcount] = useState(0);
    const [breakdown, setBreakdown] = useState(null);
    const [handoverInbox, setHandoverInbox] = useState([]);
    const [unreadHandoverCount, setUnreadHandoverCount] = useState(0);
    const [markingHandoverId, setMarkingHandoverId] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const [hoveredId, setHoveredId] = useState(null);
    const [visitorStats, setVisitorStats] = useState({ pending: 0, approved: 0, rejected: 0, inside: 0 });

    const loadGateSummary = useCallback(async () => {
        try {
            const [gateRes, handoverRes, vrRes] = await Promise.allSettled([
                getLiveGateDashboard(),
                getHandovers(),
                listVisitorRequests({ status: 'ALL', limit: 100 }),
            ]);
            if (gateRes.status === 'fulfilled') {
                const res = gateRes.value;
                if (res.data?.totalInside !== undefined) {
                    setHeadcount(res.data.totalInside);
                }
                if (res.data?.breakdown) {
                    setBreakdown(res.data.breakdown);
                }
            }
            if (handoverRes.status === 'fulfilled') {
                const hData = handoverRes.value?.data || {};
                const list = Array.isArray(hData.inbox) ? hData.inbox : [];
                setHandoverInbox(list);
                setUnreadHandoverCount(typeof hData.unreadCount === 'number' ? hData.unreadCount : list.filter((i) => !i.isRead).length);
            }
            if (vrRes.status === 'fulfilled') {
                const vList = vrRes.value?.data?.requests || [];
                setVisitorStats({
                    pending: vList.filter((v) => v.status === 'PENDING_APPROVAL' || v.status === 'ESCALATED').length,
                    approved: vList.filter((v) => v.status === 'APPROVED').length,
                    rejected: vList.filter((v) => v.status === 'REJECTED').length,
                    inside: vList.filter((v) => v.status === 'CURRENTLY_INSIDE').length,
                });
            }
        }
        catch {
            setHeadcount((prev) => prev);
        }
        finally {
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadGateSummary();
    }, [loadGateSummary]);

    useFocusEffect(useCallback(() => {
        loadGateSummary();
    }, [loadGateSummary]));

    useEffect(() => {
        let socket;
        const onUpdate = () => {
            loadGateSummary();
        };
        try {
            socket = getSocket();
            socket.on('guard:handover:new', onUpdate);
            socket.on('notification:new', onUpdate);
            socket.on('visitor:request:new', onUpdate);
            socket.on('visitor:request:updated', onUpdate);
        }
        catch {
        }
        return () => {
            if (socket) {
                socket.off('guard:handover:new', onUpdate);
                socket.off('notification:new', onUpdate);
                socket.off('visitor:request:new', onUpdate);
                socket.off('visitor:request:updated', onUpdate);
            }
        };
    }, [loadGateSummary]);

    const handleAcknowledgeHandover = async (handoverId) => {
        try {
            setMarkingHandoverId(handoverId);
            await markHandoverRead(handoverId);
            setHandoverInbox((prev) => {
                const next = prev.map((item) => (item.id === handoverId ? { ...item, isRead: true } : item));
                setUnreadHandoverCount(next.filter((i) => !i.isRead).length);
                return next;
            });
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
        }
        catch {
        }
        finally {
            setMarkingHandoverId(null);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        loadGateSummary();
    };
    const openGuardRoute = (pathname) => router.push({ pathname, params: { from: '/(app)/home/guard' } });
    const latestHandover = handoverInbox[0] || null;

    const secondaryQuickActions = [
        {
            id: 'notepad',
            label: t('Visitor Notepad'),
            icon: 'camera-account',
            route: '/(app)/guard/manual-log',
            iconColor: '#0369A1',
            iconBg: '#E0F2FE',
            hoverBg: '#F0F9FF',
            hoverBorder: '#7DD3FC',
        },
        {
            id: 'requests',
            label: visitorStats.pending > 0 || visitorStats.approved > 0
                ? `${t('Approvals & History')} (${visitorStats.pending + visitorStats.approved})`
                : t('Approvals & History'),
            icon: 'clipboard-check-outline',
            route: '/(app)/guard/visitor-requests',
            iconColor: '#1D4ED8',
            iconBg: '#EFF6FF',
            hoverBg: '#DBEAFE',
            hoverBorder: '#93C5FD',
        },
        {
            id: 'inside',
            label: t('Inside (1-Tap Exit)'),
            icon: 'account-group-outline',
            route: '/(app)/guard/currently-inside',
            iconColor: '#0F766E',
            iconBg: '#CCFBF1',
            hoverBg: '#F0FDFA',
            hoverBorder: '#5EEAD4',
        },
    ];

    const breakdownStats = breakdown
        ? [
            { label: t('Residents'), val: breakdown.residents ?? breakdown.residentsInside ?? 0, accent: '#1E3A8A' },
            { label: t('Visitors'), val: breakdown.visitors ?? breakdown.visitorsInside ?? 0, accent: '#B45309' },
            { label: t('Providers'), val: breakdown.providers ?? breakdown.providersInside ?? 0, accent: '#0F766E' },
            { label: t('Delivery'), val: breakdown.delivery ?? breakdown.deliveryInside ?? 0, accent: '#0369A1' },
        ]
        : [];

    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#1E3A8A" colors={['#1E3A8A']}/>}
        >
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroBadgeBox}>
                  <MaterialCommunityIcons name="shield-account" size={28} color="#FFFFFF"/>
                </View>
                <View style={styles.heroTextCol}>
                  <Text style={styles.badgeText}>{t('GATE SECURITY COMMAND')}</Text>
                  <Text variant="headlineSmall" style={styles.guardName} numberOfLines={2}>
                    {user?.fullName || t('Ramu Guard (Gate 1)')}
                  </Text>
                  <Text style={styles.subText} numberOfLines={2}>
                    {t('Gate 1 • Green Valley Main Security Desk')}
                  </Text>
                </View>
              </View>

              <View style={styles.headcountCard}>
                <View style={styles.headcountHeaderRow}>
                  <View style={styles.headcountLeft}>
                    <View style={styles.liveDot}/>
                    <Text style={styles.headcountLabel}>{t('SOCIETY HEADCOUNT NOW:')}</Text>
                  </View>
                  <View style={styles.headcountRight}>
                    <View style={styles.headcountPill}>
                      <Text style={styles.headcountValue}>
                        {t('{{count}} People Inside', { count: formatLocaleNumber(headcount, i18n.language) })}
                      </Text>
                    </View>
                    <Pressable
                      onPress={onRefresh}
                      onHoverIn={() => setHoveredId('refresh')}
                      onHoverOut={() => setHoveredId((c) => (c === 'refresh' ? null : c))}
                      style={({ pressed }) => [
                          styles.refreshIconBtn,
                          hoveredId === 'refresh' && styles.refreshIconBtnHover,
                          pressed && styles.pressedState,
                      ]}
                    >
                      <MaterialCommunityIcons name="refresh" size={18} color="#1E3A8A"/>
                    </Pressable>
                  </View>
                </View>

                {breakdownStats.length > 0 ? (
                  <View style={styles.breakdownRow}>
                    {breakdownStats.map((stat) => (
                      <View key={stat.label} style={styles.breakdownItem}>
                        <View style={[styles.breakdownDot, { backgroundColor: stat.accent }]}/>
                        <Text style={styles.breakdownVal}>{formatLocaleNumber(stat.val, i18n.language)}</Text>
                        <Text style={styles.breakdownLabel} numberOfLines={1}>{stat.label}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            </View>

            {latestHandover ? (
              <View style={[styles.handoverInboxCard, !latestHandover.isRead && styles.handoverInboxCardUnread]}>
                <View style={styles.handoverInboxTop}>
                  <View style={styles.handoverInboxTitleRow}>
                    <MaterialCommunityIcons name="message-alert-outline" size={20} color="#1E3A8A"/>
                    <Text style={styles.handoverInboxTitle}>
                      {t('Incoming Shift Handover')}
                    </Text>
                  </View>
                  {unreadHandoverCount > 0 ? (
                    <View style={styles.unreadPill}>
                      <Text style={styles.unreadPillText}>
                        {t('{{count}} New', { count: formatLocaleNumber(unreadHandoverCount, i18n.language) })}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.readPill}>
                      <Text style={styles.readPillText}>{t('Read')}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.handoverInboxMeta}>
                  {t('From')}{' '}
                  <TranslatedText style={styles.handoverInboxMeta}>{latestHandover.fromGuardName}</TranslatedText> •{' '}
                  {formatLocaleDate(latestHandover.createdAt || latestHandover.handoverTime, { month: 'short', day: 'numeric' }, i18n.language)}{' '}
                  {formatLocaleTime(latestHandover.createdAt || latestHandover.handoverTime, { hour: '2-digit', minute: '2-digit' }, i18n.language)} •{' '}
                  {t('{{count}} inside', { count: formatLocaleNumber(latestHandover.activeInsideCount || 0, i18n.language) })}
                </Text>
                <TranslatedText style={styles.handoverInboxNotes} numberOfLines={3}>
                  {latestHandover.notes}
                </TranslatedText>
                <View style={styles.handoverInboxActions}>
                  {!latestHandover.isRead ? (
                    <Pressable
                      onPress={() => handleAcknowledgeHandover(latestHandover.id)}
                      disabled={markingHandoverId === latestHandover.id}
                      style={({ pressed }) => [styles.handoverAckBtn, pressed && styles.pressedState]}
                    >
                      <MaterialCommunityIcons name="check-circle-outline" size={16} color="#1E3A8A"/>
                      <Text style={styles.handoverAckBtnText}>
                        {markingHandoverId === latestHandover.id ? t('Updating...') : t('Mark as Read')}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => openGuardRoute('/(app)/guard/handover')}
                    style={({ pressed }) => [styles.handoverOpenBtn, pressed && styles.pressedState]}
                  >
                    <Text style={styles.handoverOpenBtnText}>{t('View All Handovers')}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={16} color="#FFFFFF"/>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>{t('QUICK SECURITY ACTIONS')}</Text>

              <Pressable
                onPress={() => openGuardRoute('/(app)/guard/scan')}
                onHoverIn={() => setHoveredId('scan')}
                onHoverOut={() => setHoveredId((c) => (c === 'scan' ? null : c))}
                style={({ pressed }) => [
                    styles.scanBannerTile,
                    hoveredId === 'scan' && styles.scanBannerTileHover,
                    pressed && styles.pressedState,
                ]}
              >
                <View style={styles.scanBannerIconBox}>
                  <MaterialCommunityIcons name="qrcode-scan" size={24} color="#FFFFFF"/>
                </View>
                <View style={styles.scanBannerTextCol}>
                  <Text style={styles.scanBannerTitle}>{t('Scan Pass')}</Text>
                  <Text style={styles.scanBannerSub}>{t('Verify QR / Code')}</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color="#1E3A8A"/>
              </Pressable>

              <View style={styles.twoColRow}>
                {secondaryQuickActions.map((item) => {
                    const hovered = hoveredId === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => openGuardRoute(item.route)}
                        onHoverIn={() => setHoveredId(item.id)}
                        onHoverOut={() => setHoveredId((c) => (c === item.id ? null : c))}
                        style={({ pressed }) => [
                            styles.halfTile,
                            hovered && { backgroundColor: item.hoverBg, borderColor: item.hoverBorder },
                            pressed && styles.pressedState,
                        ]}
                      >
                        <View style={[styles.quickIconCircle, { backgroundColor: item.iconBg }]}>
                          <MaterialCommunityIcons name={item.icon} size={22} color={item.iconColor}/>
                        </View>
                        <Text style={styles.halfTileText} numberOfLines={2}>
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                })}
              </View>
            </View>

            <View style={[styles.card, { borderLeftColor: '#0D9488' }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.iconBox, { backgroundColor: '#CCFBF1' }]}>
                  <MaterialCommunityIcons name="account-check-outline" size={24} color="#0F766E"/>
                </View>
                <View style={styles.cardTitleCol}>
                  <Text variant="titleMedium" style={styles.cardTitle}>
                    {t('Visitor Approval Queue & History')}
                  </Text>
                  <Text variant="bodySmall" style={styles.cardSubtitle}>
                    {t('Pending: {{p}} • Approved: {{a}} • Rejected: {{r}} • Inside: {{i}}', {
                        p: visitorStats.pending,
                        a: visitorStats.approved,
                        r: visitorStats.rejected,
                        i: visitorStats.inside,
                    })}
                  </Text>
                </View>
              </View>
              <Text style={styles.cardDesc}>
                {t('Capture visitor photos in Visitor Notepad, track real-time resident decisions, confirm entries, and record exits.')}
              </Text>
              <Pressable
                onPress={() => openGuardRoute('/(app)/guard/visitor-requests')}
                onHoverIn={() => setHoveredId('visitor-req')}
                onHoverOut={() => setHoveredId((c) => (c === 'visitor-req' ? null : c))}
                style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: '#0F766E' },
                    hoveredId === 'visitor-req' && { backgroundColor: '#115E59' },
                    pressed && styles.pressedState,
                ]}
              >
                <MaterialCommunityIcons name="clipboard-account-outline" size={20} color="#FFFFFF"/>
                <Text style={styles.primaryBtnText}>{t('Open Visitor Requests & History')}</Text>
              </Pressable>
            </View>

            <View style={[styles.card, { borderLeftColor: '#1E3A8A' }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.iconBox, { backgroundColor: '#EEF2FF' }]}>
                  <MaterialCommunityIcons name="shield-lock-outline" size={24} color="#1E3A8A"/>
                </View>
                <View style={styles.cardTitleCol}>
                  <Text variant="titleMedium" style={styles.cardTitle}>
                    {t('Live Gate Security Stream')}
                  </Text>
                  <Text variant="bodySmall" style={styles.cardSubtitle}>
                    {t('Real-time entry/exit logs & active pass scanner')}
                  </Text>
                </View>
              </View>
              <Text style={styles.cardDesc}>
                {t('View continuous gate events, smart direction suggestion, and live society headcount statistics.')}
              </Text>
              <Pressable
                onPress={() => openGuardRoute('/(app)/guard/gate-dashboard')}
                onHoverIn={() => setHoveredId('gate-dash')}
                onHoverOut={() => setHoveredId((c) => (c === 'gate-dash' ? null : c))}
                style={({ pressed }) => [
                    styles.primaryBtn,
                    hoveredId === 'gate-dash' && styles.primaryBtnHover,
                    pressed && styles.pressedState,
                ]}
              >
                <MaterialCommunityIcons name="view-dashboard-outline" size={20} color="#FFFFFF"/>
                <Text style={styles.primaryBtnText}>{t('Open Gate Dashboard')}</Text>
              </Pressable>
            </View>

            <View style={[styles.card, { borderLeftColor: '#D97706' }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.iconBox, { backgroundColor: '#FEF3C7' }]}>
                  <MaterialCommunityIcons name="calendar-clock-outline" size={24} color="#B45309"/>
                </View>
                <View style={styles.cardTitleCol}>
                  <Text variant="titleMedium" style={styles.cardTitle}>
                    {t("Today's Society Events & Notes")}
                  </Text>
                  <Text variant="bodySmall" style={styles.cardSubtitle}>
                    {t('Check flat guest numbers, sound limits & handover')}
                  </Text>
                </View>
              </View>
              <Text style={styles.cardDesc}>
                {t('Review gatherings past 22:00, monitor expected vehicle arrivals, and manage shift handovers.')}
              </Text>

              <View style={styles.twoColRow}>
                <Pressable
                  onPress={() => openGuardRoute('/(app)/guard/events')}
                  onHoverIn={() => setHoveredId('events')}
                  onHoverOut={() => setHoveredId((c) => (c === 'events' ? null : c))}
                  style={({ pressed }) => [
                      styles.shiftHalfBtn,
                      hoveredId === 'events' && styles.eventsBtnHover,
                      pressed && styles.pressedState,
                  ]}
                >
                  <MaterialCommunityIcons name="calendar-outline" size={18} color="#B45309"/>
                  <Text style={styles.shiftHalfBtnText} numberOfLines={1}>{t('Events')}</Text>
                </Pressable>

                <Pressable
                  onPress={() => openGuardRoute('/(app)/guard/handover')}
                  onHoverIn={() => setHoveredId('handover')}
                  onHoverOut={() => setHoveredId((c) => (c === 'handover' ? null : c))}
                  style={({ pressed }) => [
                      styles.shiftHalfBtn,
                      hoveredId === 'handover' && styles.handoverBtnHover,
                      pressed && styles.pressedState,
                  ]}
                >
                  <MaterialCommunityIcons name="swap-horizontal" size={18} color="#0369A1"/>
                  <Text style={styles.shiftHalfBtnText} numberOfLines={1}>{t('Handover')}</Text>
                </Pressable>
              </View>
            </View>

            <View style={[styles.card, { borderLeftColor: '#059669' }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.iconBox, { backgroundColor: '#ECFDF5' }]}>
                  <MaterialCommunityIcons name="cash-check" size={24} color="#065F46"/>
                </View>
                <View style={styles.cardTitleCol}>
                  <Text variant="titleMedium" style={styles.cardTitle}>
                    {t('Guard Salary')}
                  </Text>
                  <Text variant="bodySmall" style={styles.cardSubtitle}>
                    {t('Official salary disbursements & payment receipts')}
                  </Text>
                </View>
              </View>
              <Text style={styles.cardDesc}>
                {t('View monthly watchman salary disbursements recorded from Society Maintenance Funds.')}
              </Text>
              <Pressable
                onPress={() => openGuardRoute('/(app)/salary')}
                onHoverIn={() => setHoveredId('salary')}
                onHoverOut={() => setHoveredId((c) => (c === 'salary' ? null : c))}
                style={({ pressed }) => [
                    styles.salaryBtn,
                    hoveredId === 'salary' && styles.salaryBtnHover,
                    pressed && styles.pressedState,
                ]}
              >
                <MaterialCommunityIcons name="cash-check" size={19} color="#065F46"/>
                <Text style={styles.salaryBtnText}>{t('My Salary')}</Text>
              </Pressable>
            </View>

            <View style={[styles.card, { borderLeftColor: '#0F766E' }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.iconBox, { backgroundColor: '#F0FDFA' }]}>
                  <MaterialCommunityIcons name="truck-delivery-outline" size={24} color="#0F766E"/>
                </View>
                <View style={styles.cardTitleCol}>
                  <Text variant="titleMedium" style={styles.cardTitle}>
                    {t('Group Buying Gate Consignments')}
                  </Text>
                  <Text variant="bodySmall" style={styles.cardSubtitle}>
                    {t('Accept supplier consignments & verify resident pickups')}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => openGuardRoute('/(app)/guard/deliveries')}
                onHoverIn={() => setHoveredId('deliveries')}
                onHoverOut={() => setHoveredId((c) => (c === 'deliveries' ? null : c))}
                style={({ pressed }) => [
                    styles.tonalTealBtn,
                    hoveredId === 'deliveries' && styles.tonalTealBtnHover,
                    pressed && styles.pressedState,
                ]}
              >
                <MaterialCommunityIcons name="clipboard-check-outline" size={20} color="#0F766E"/>
                <Text style={styles.tonalTealBtnText}>{t('Open Gate Deliveries & Pickups')}</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { flexGrow: 1, padding: 16, paddingBottom: 32 },
    innerWrap: { width: '100%', maxWidth: 680, alignSelf: 'center' },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 18,
        marginBottom: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.14,
        shadowRadius: 8,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
    heroBadgeBox: {
        width: 52,
        height: 52,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.22)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    heroTextCol: { flex: 1 },
    badgeText: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 0.9 },
    guardName: { fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    subText: { fontSize: 12.5, fontWeight: '500', color: '#DBEAFE', marginTop: 2 },
    headcountCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 12,
    },
    headcountHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headcountLeft: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 8,
    },
    liveDot: {
        width: 9,
        height: 9,
        borderRadius: 5,
        backgroundColor: '#16A34A',
        marginRight: 7,
    },
    headcountLabel: {
        flexShrink: 1,
        fontSize: 11,
        fontWeight: '800',
        color: '#334155',
        letterSpacing: 0.4,
    },
    headcountRight: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 0,
    },
    headcountPill: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        marginRight: 8,
    },
    headcountValue: { fontSize: 12.5, fontWeight: '800', color: '#166534' },
    refreshIconBtn: {
        width: 32,
        height: 32,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#EFF6FF',
    },
    refreshIconBtnHover: { backgroundColor: '#DBEAFE' },
    breakdownRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 10,
    },
    breakdownItem: {
        flex: 1,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 4,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    breakdownDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        marginBottom: 4,
    },
    breakdownVal: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
    breakdownLabel: { fontSize: 10.5, fontWeight: '600', color: '#475569', marginTop: 2 },
    sectionBlock: { marginBottom: 16 },
    sectionTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: '#64748B',
        letterSpacing: 0.8,
        marginBottom: 10,
    },
    scanBannerTile: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#EFF6FF',
        borderWidth: 1.5,
        borderColor: '#93C5FD',
        borderRadius: 16,
        paddingVertical: 14,
        paddingHorizontal: 16,
        marginBottom: 10,
    },
    scanBannerTileHover: {
        backgroundColor: '#DBEAFE',
        borderColor: '#1E3A8A',
    },
    scanBannerIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#1E3A8A',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    scanBannerTextCol: { flex: 1 },
    scanBannerTitle: { fontSize: 16, fontWeight: '800', color: '#1E3A8A' },
    scanBannerSub: { fontSize: 12.5, fontWeight: '600', color: '#1E40AF', marginTop: 2 },
    twoColRow: {
        flexDirection: 'row',
        gap: 10,
    },
    halfTile: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        paddingVertical: 14,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    quickIconCircle: {
        width: 40,
        height: 40,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 10,
    },
    halfTileText: { fontSize: 14, fontWeight: '800', color: '#0F172A', lineHeight: 19 },
    card: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        padding: 18,
        marginBottom: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 2,
    },
    cardHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    iconBox: {
        width: 46,
        height: 46,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    cardTitleCol: { flex: 1 },
    cardTitle: { fontWeight: '800', color: '#0F172A' },
    cardSubtitle: { color: '#475569', fontSize: 13, marginTop: 2 },
    cardDesc: { fontSize: 13, color: '#475569', lineHeight: 20, marginBottom: 14 },
    primaryBtn: {
        minHeight: 48,
        borderRadius: 12,
        backgroundColor: '#1E3A8A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingHorizontal: 18,
    },
    primaryBtnHover: { backgroundColor: '#172554' },
    primaryBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
    shiftHalfBtn: {
        flex: 1,
        minHeight: 44,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 12,
    },
    shiftHalfBtnText: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    eventsBtnHover: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' },
    handoverBtnHover: { backgroundColor: '#F0F9FF', borderColor: '#7DD3FC' },
    salaryBtn: {
        marginTop: 10,
        minHeight: 44,
        borderRadius: 12,
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 14,
    },
    salaryBtnHover: { backgroundColor: '#D1FAE5', borderColor: '#34D399' },
    salaryBtnText: { fontSize: 13.5, fontWeight: '800', color: '#065F46' },
    tonalTealBtn: {
        marginTop: 4,
        minHeight: 48,
        borderRadius: 12,
        backgroundColor: '#F0FDFA',
        borderWidth: 1,
        borderColor: '#99F6E4',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingHorizontal: 18,
    },
    tonalTealBtnHover: { backgroundColor: '#CCFBF1', borderColor: '#2DD4BF' },
    tonalTealBtnText: { fontSize: 14, fontWeight: '800', color: '#115E59' },
    pressedState: { opacity: 0.9, transform: [{ scale: 0.99 }] },
    handoverInboxCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        padding: 16,
        marginBottom: 16,
    },
    handoverInboxCardUnread: {
        backgroundColor: '#EFF6FF',
        borderColor: '#3B82F6',
        borderWidth: 1.5,
    },
    handoverInboxTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    handoverInboxTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    handoverInboxTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#1E3A8A',
    },
    unreadPill: {
        backgroundColor: '#1D4ED8',
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 999,
    },
    unreadPillText: {
        color: '#FFFFFF',
        fontSize: 11,
        fontWeight: '800',
    },
    readPill: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 999,
    },
    readPillText: {
        color: '#166534',
        fontSize: 11,
        fontWeight: '800',
    },
    handoverInboxMeta: {
        fontSize: 12,
        color: '#475569',
        marginTop: 6,
        fontWeight: '600',
    },
    handoverInboxNotes: {
        fontSize: 14,
        color: '#0F172A',
        marginTop: 8,
        lineHeight: 20,
    },
    handoverInboxActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
    },
    handoverAckBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#93C5FD',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    handoverAckBtnText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#1E3A8A',
    },
    handoverOpenBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#1E3A8A',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    handoverOpenBtnText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#FFFFFF',
    },
});
