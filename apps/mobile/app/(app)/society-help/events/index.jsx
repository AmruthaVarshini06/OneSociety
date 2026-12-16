import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Modal,
    Platform,
    Share,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { getEventsDashboard } from '../../../../src/services/society-help';
import QrCodeDisplay from '../../../../src/components/QrCodeDisplay';

const CATEGORY_META = {
    PUJA: { label: 'Puja / Religious', icon: 'candelabra-fire', bg: '#FEF3C7', color: '#B45309' },
    GATHERING: { label: 'Gathering', icon: 'account-group', bg: '#CCFBF1', color: '#0F766E' },
    PARTY: { label: 'Celebration', icon: 'party-popper', bg: '#F3E8FF', color: '#7E22CE' },
    CELEBRATION: { label: 'Celebration', icon: 'party-popper', bg: '#F3E8FF', color: '#7E22CE' },
    MEETING: { label: 'Meeting', icon: 'clipboard-text-outline', bg: '#E0E7FF', color: '#3730A3' },
    SPORTS: { label: 'Sports & Wellness', icon: 'run', bg: '#DCFCE7', color: '#15803D' },
};

function getCategoryMeta(eventType) {
    const key = String(eventType || '').toUpperCase().trim();
    if (CATEGORY_META[key]) return CATEGORY_META[key];
    const formatted = key
        ? key.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        : 'Community Event';
    return { label: formatted, icon: 'calendar-star', bg: '#DBEAFE', color: '#1D4ED8' };
}

function formatEventDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function CommunityEventsScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState('UPCOMING');
    const [events, setEvents] = useState({ today: [], upcoming: [], past: [] });
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [passModalEvent, setPassModalEvent] = useState(null);
    const [copiedBanner, setCopiedBanner] = useState(false);

    const loadData = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        try {
            const res = await getEventsDashboard();
            setEvents({
                today: res?.today || [],
                upcoming: res?.upcoming || [],
                past: res?.past || [],
            });
        } catch (err) {
            console.error('Failed to load events:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const getShareableUrl = (code) => {
        if (typeof window !== 'undefined' && window.location?.origin) {
            return `${window.location.origin}/visitor-pass/${code}`;
        }
        return `/visitor-pass/${code}`;
    };

    const handleCopyEventLink = async (ev) => {
        if (!ev?.guestPassCode) return;
        const url = getShareableUrl(ev.guestPassCode);
        try {
            if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                await navigator.clipboard.writeText(url);
                setCopiedBanner(true);
                setTimeout(() => setCopiedBanner(false), 2500);
            } else {
                await Share.share({ message: `${ev.title} - ${url}`, url });
            }
        } catch (err) {
            console.error('Share/copy failed:', err);
        }
    };

    const tabs = [
        { key: 'TODAY', label: t('Today'), count: events.today.length },
        { key: 'UPCOMING', label: t('Upcoming'), count: events.upcoming.length },
        { key: 'PAST', label: t('Past'), count: events.past.length },
    ];

    const currentList =
        activeTab === 'TODAY'
            ? events.today
            : activeTab === 'UPCOMING'
            ? events.upcoming
            : events.past;

    return (
        <View style={styles.container}>
            <Stack.Screen options={{ title: t('Community Events') }} />

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadData(true)}
                        colors={['#1E3A8A']}
                    />
                }
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroTextWrap}>
                                <Text style={styles.heroEyebrow}>
                                    {t('COMMUNITY • SOCIETY EVENTS')}
                                </Text>
                                <Text style={styles.heroTitle}>{t('Community Events')}</Text>
                                <Text style={styles.heroSubtitle}>
                                    {t('Discover resident gatherings, pujas, and shared-space events across your society.')}
                                </Text>
                            </View>
                            <View style={styles.heroActions}>
                                <TouchableOpacity
                                    style={styles.announceBtn}
                                    onPress={() => router.push('/(app)/society-help/events/new')}
                                    activeOpacity={0.85}
                                >
                                    <MaterialCommunityIcons name="calendar-plus" size={17} color="#1E3A8A" />
                                    <Text style={styles.announceBtnText}>{t('Announce Event')}</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.refreshBtn}
                                    onPress={() => loadData(true)}
                                    disabled={refreshing}
                                    activeOpacity={0.8}
                                >
                                    <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View style={styles.kpiRow}>
                            {tabs.map((tab) => {
                                const selected = activeTab === tab.key;
                                return (
                                    <TouchableOpacity
                                        key={tab.key}
                                        style={[styles.kpiTile, selected && styles.kpiTileActive]}
                                        onPress={() => setActiveTab(tab.key)}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.kpiValue}>{tab.count}</Text>
                                        <Text style={styles.kpiLabel}>{tab.label}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    <View style={styles.tabBar}>
                        {tabs.map((tab) => {
                            const active = activeTab === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    style={[styles.tabPill, active && styles.tabPillActive]}
                                    onPress={() => setActiveTab(tab.key)}
                                    activeOpacity={0.85}
                                >
                                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                                        {tab.label} ({tab.count})
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {loading && !refreshing ? (
                        <View style={styles.loadingCard}>
                            <ActivityIndicator size="large" color="#1E3A8A" />
                            <Text style={styles.loadingText}>{t('Loading community events...')}</Text>
                        </View>
                    ) : currentList.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <View style={styles.emptyIconWrap}>
                                <MaterialCommunityIcons name="calendar-blank-outline" size={32} color="#1E3A8A" />
                            </View>
                            <Text style={styles.emptyTitle}>
                                {activeTab === 'TODAY'
                                    ? t('No Events Today')
                                    : activeTab === 'UPCOMING'
                                    ? t('No Upcoming Events')
                                    : t('No Past Events')}
                            </Text>
                            <Text style={styles.emptySubtitle}>
                                {t('Host a puja, cultural gathering, or community meetup to notify neighbours and generate a guest pass.')}
                            </Text>
                            <TouchableOpacity
                                style={styles.emptyActionBtn}
                                onPress={() => router.push('/(app)/society-help/events/new')}
                                activeOpacity={0.85}
                            >
                                <MaterialCommunityIcons name="plus" size={18} color="#FFFFFF" />
                                <Text style={styles.emptyActionText}>{t('Announce an Event')}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View style={styles.cardsGrid}>
                            {currentList.map((ev) => {
                                const cat = getCategoryMeta(ev.eventType);
                                const entered = Number(ev.guestsEnteredCount || 0);
                                const estimated = Number(ev.estimatedVisitors || 0);
                                const visitorSummary = estimated > 0
                                    ? t('{{entered}} entered / ~{{est}} expected', { entered, est: estimated })
                                    : t('{{entered}} guests entered', { entered });
                                const timeWindow = ev.dailyTimeFrom && ev.dailyTimeTo
                                    ? `${ev.dailyTimeFrom} – ${ev.dailyTimeTo}`
                                    : ev.dailyTimeFrom || '';
                                const dateLabel = formatEventDate(ev.startDate);

                                return (
                                    <View key={ev._id} style={styles.eventCard}>
                                        <View style={styles.cardTopRow}>
                                            <View style={styles.cardIdentity}>
                                                <View style={[styles.catIconBox, { backgroundColor: cat.bg }]}>
                                                    <MaterialCommunityIcons name={cat.icon} size={20} color={cat.color} />
                                                </View>
                                                <View style={styles.cardTitleWrap}>
                                                    <View style={styles.badgeRow}>
                                                        {ev.hostFlatCode ? (
                                                            <View style={styles.flatPill}>
                                                                <Text style={styles.flatPillText}>{ev.hostFlatCode}</Text>
                                                            </View>
                                                        ) : null}
                                                        <View style={[styles.catBadge, { backgroundColor: cat.bg }]}>
                                                            <Text style={[styles.catBadgeText, { color: cat.color }]}>
                                                                {t(cat.label)}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                    <Text style={styles.eventTitle} numberOfLines={2}>
                                                        {ev.title}
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>

                                        <View style={styles.metaGrid}>
                                            <View style={styles.metaChip}>
                                                <MaterialCommunityIcons name="calendar-clock" size={15} color="#1E3A8A" />
                                                <Text style={styles.metaChipText}>
                                                    {dateLabel}{timeWindow ? ` • ${timeWindow}` : ''}
                                                </Text>
                                            </View>
                                            <View style={styles.metaChip}>
                                                <MaterialCommunityIcons name="account-multiple-outline" size={15} color="#0F766E" />
                                                <Text style={styles.metaChipText}>{visitorSummary}</Text>
                                            </View>
                                            {Number(ev.expectedVehicles || 0) > 0 ? (
                                                <View style={styles.metaChip}>
                                                    <MaterialCommunityIcons name="car-outline" size={15} color="#475569" />
                                                    <Text style={styles.metaChipText}>
                                                        {t('{{count}} vehicles expected', { count: ev.expectedVehicles })}
                                                    </Text>
                                                </View>
                                            ) : null}
                                            {ev.useCommonAreas && ev.commonAreaName ? (
                                                <View style={styles.metaChip}>
                                                    <MaterialCommunityIcons name="map-marker-outline" size={15} color="#7E22CE" />
                                                    <Text style={styles.metaChipText}>{ev.commonAreaName}</Text>
                                                </View>
                                            ) : null}
                                        </View>

                                        {ev.hasLoudSound ? (
                                            <View style={styles.soundBadge}>
                                                <MaterialCommunityIcons name="volume-high" size={15} color="#B45309" />
                                                <Text style={styles.soundBadgeText}>
                                                    {t('Audio / Sound: {{type}}', { type: ev.loudSoundType || t('Scheduled') })}
                                                    {ev.loudSoundEndTime ? ` • ${t('until {{time}}', { time: ev.loudSoundEndTime })}` : ''}
                                                </Text>
                                            </View>
                                        ) : null}

                                        {ev.isQuietHoursFlagged ? (
                                            <View style={styles.quietBadge}>
                                                <MaterialCommunityIcons name="alert-circle-outline" size={15} color="#B91C1C" />
                                                <Text style={styles.quietBadgeText}>
                                                    {ev.quietHoursWarning || t('Quiet hours advisory applies')}
                                                </Text>
                                            </View>
                                        ) : null}

                                        {ev.isOverEstimateAlertSent ? (
                                            <View style={styles.overEstBadge}>
                                                <MaterialCommunityIcons name="account-alert-outline" size={15} color="#C2410C" />
                                                <Text style={styles.overEstText}>
                                                    {t('Visitor turnout exceeded initial estimate')}
                                                </Text>
                                            </View>
                                        ) : null}

                                        {ev.presidentNotes ? (
                                            <View style={styles.presBox}>
                                                <Text style={styles.presTitle}>{t('President Note')}</Text>
                                                <Text style={styles.presText}>{ev.presidentNotes}</Text>
                                            </View>
                                        ) : null}

                                        {ev.guestPassCode ? (
                                            <TouchableOpacity
                                                style={styles.sharePassBtn}
                                                onPress={() => {
                                                    setCopiedBanner(false);
                                                    setPassModalEvent(ev);
                                                }}
                                                activeOpacity={0.85}
                                            >
                                                <MaterialCommunityIcons name="qrcode" size={17} color="#1E3A8A" />
                                                <Text style={styles.sharePassText}>{t('Share Event Guest Pass QR')}</Text>
                                            </TouchableOpacity>
                                        ) : null}
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </View>
            </ScrollView>

            <Modal
                visible={Boolean(passModalEvent)}
                transparent
                animationType="fade"
                onRequestClose={() => setPassModalEvent(null)}
            >
                <View style={styles.modalBg}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalTitleRow}>
                                <MaterialCommunityIcons name="qrcode-scan" size={20} color="#1E3A8A" />
                                <Text style={styles.modalTitle}>{t('Event Guest Pass')}</Text>
                            </View>
                            <TouchableOpacity
                                style={styles.modalCloseBtn}
                                onPress={() => setPassModalEvent(null)}
                            >
                                <MaterialCommunityIcons name="close" size={20} color="#64748B" />
                            </TouchableOpacity>
                        </View>

                        {passModalEvent ? (
                            <>
                                <Text style={styles.modalSub}>{passModalEvent.title}</Text>
                                <QrCodeDisplay
                                    code={passModalEvent.guestPassCode}
                                    size={180}
                                    sublabel={t('Share this single pass code with all guests for gate entry')}
                                />
                                <View style={styles.linkBox}>
                                    <Text style={styles.linkLabel}>{t('Shareable Pass Link')}</Text>
                                    <Text style={styles.linkText} numberOfLines={1}>
                                        {getShareableUrl(passModalEvent.guestPassCode)}
                                    </Text>
                                </View>
                                {copiedBanner ? (
                                    <View style={styles.copiedBanner}>
                                        <MaterialCommunityIcons name="check-circle" size={16} color="#15803D" />
                                        <Text style={styles.copiedText}>{t('Link copied to clipboard!')}</Text>
                                    </View>
                                ) : null}
                                <TouchableOpacity
                                    style={styles.copyLinkBtn}
                                    onPress={() => handleCopyEventLink(passModalEvent)}
                                    activeOpacity={0.85}
                                >
                                    <MaterialCommunityIcons name="content-copy" size={18} color="#FFFFFF" />
                                    <Text style={styles.copyLinkBtnText}>{t('Copy Pass Link')}</Text>
                                </TouchableOpacity>
                            </>
                        ) : null}
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scrollContent: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 12,
    },
    heroTextWrap: { flex: 1, minWidth: 220 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1 },
    heroTitle: { fontSize: 24, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
    heroSubtitle: { fontSize: 13, color: '#DBEAFE', marginTop: 4, lineHeight: 19 },
    heroActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    announceBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 11,
    },
    announceBtnText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
    refreshBtn: {
        width: 38,
        height: 38,
        borderRadius: 11,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    kpiRow: { flexDirection: 'row', gap: 10 },
    kpiTile: {
        flex: 1,
        backgroundColor: 'rgba(255,255,255,0.12)',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
    },
    kpiTileActive: {
        backgroundColor: 'rgba(255,255,255,0.22)',
        borderColor: 'rgba(255,255,255,0.45)',
    },
    kpiValue: { fontSize: 22, fontWeight: '900', color: '#FFFFFF' },
    kpiLabel: { fontSize: 12, fontWeight: '700', color: '#DBEAFE', marginTop: 2 },

    tabBar: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 5,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    tabPill: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabPillActive: { backgroundColor: '#1E3A8A' },
    tabText: { fontSize: 13, fontWeight: '700', color: '#64748B' },
    tabTextActive: { color: '#FFFFFF', fontWeight: '800' },

    loadingCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 40,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    loadingText: { marginTop: 12, fontSize: 13, fontWeight: '600', color: '#64748B' },

    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 36,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    emptyIconWrap: {
        width: 60,
        height: 60,
        borderRadius: 16,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    emptySubtitle: {
        fontSize: 13,
        color: '#64748B',
        textAlign: 'center',
        marginTop: 6,
        maxWidth: 420,
        lineHeight: 19,
    },
    emptyActionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#1E3A8A',
        paddingHorizontal: 18,
        paddingVertical: 11,
        borderRadius: 12,
        marginTop: 18,
    },
    emptyActionText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },

    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    eventCard: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 360,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 2,
    },
    cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    cardIdentity: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flex: 1 },
    catIconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 2,
    },
    cardTitleWrap: { flex: 1, gap: 6 },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    flatPill: {
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    flatPillText: { fontSize: 11, fontWeight: '800', color: '#1E40AF' },
    catBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    catBadgeText: { fontSize: 11, fontWeight: '800' },
    eventTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', lineHeight: 22 },

    metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    metaChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 9,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    metaChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },

    soundBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 10,
        gap: 7,
    },
    soundBadgeText: { fontSize: 12, fontWeight: '700', color: '#92400E', flex: 1 },
    quietBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF2F2',
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 10,
        gap: 7,
    },
    quietBadgeText: { fontSize: 12, fontWeight: '700', color: '#991B1B', flex: 1 },
    overEstBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFF7ED',
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 10,
        gap: 7,
    },
    overEstText: { fontSize: 12, fontWeight: '700', color: '#C2410C', flex: 1 },
    presBox: {
        backgroundColor: '#F8FAFC',
        padding: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    presTitle: { fontSize: 11, fontWeight: '800', color: '#475569' },
    presText: { fontSize: 12, color: '#1E293B', marginTop: 2, lineHeight: 17 },

    sharePassBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#EFF6FF',
        borderRadius: 11,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        marginTop: 'auto',
    },
    sharePassText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },

    modalBg: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalCard: {
        width: '100%',
        maxWidth: 440,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 22,
        alignItems: 'center',
    },
    modalHeader: {
        width: '100%',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    modalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    modalCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalSub: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1E3A8A',
        marginBottom: 10,
        textAlign: 'center',
    },
    linkBox: {
        width: '100%',
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        padding: 11,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginTop: 12,
    },
    linkLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', marginBottom: 3 },
    linkText: { fontSize: 12, color: '#1E40AF', fontWeight: '600' },
    copiedBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 10,
    },
    copiedText: { color: '#15803D', fontWeight: '700', fontSize: 13 },
    copyLinkBtn: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#16A34A',
        borderRadius: 12,
        paddingVertical: 12,
        marginTop: 12,
    },
    copyLinkBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
