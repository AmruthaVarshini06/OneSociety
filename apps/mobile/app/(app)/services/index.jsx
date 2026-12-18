import React, { useState, useRef } from 'react';
import {
    StyleSheet,
    ScrollView,
    View,
    RefreshControl,
    Modal,
    TouchableOpacity,
    TextInput,
} from 'react-native';
import { Text, Badge } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getProviderRequests } from '../../../src/services/service-hub-requests';
import { getMyOfferings } from '../../../src/services/service-hub-providers';
import { getNotifications, markNotificationRead, markAllNotificationsRead } from '../../../src/services/notifications';
import { useAuthStore } from '../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { translateIfKnown, translateServiceOption } from '../../../src/i18n';

const CATEGORY_ICONS = {
    'domestic-help': 'broom',
    'education-tutoring': 'school',
    'music-dance': 'music-clef-treble',
    'home-repair': 'wrench',
    'electrician': 'flash',
    'plumber': 'pipe-wrench',
    'fitness-wellness': 'dumbbell',
    'beauty-care': 'content-cut',
    'carpenter': 'hammer-screwdriver',
    'ac-technician': 'air-conditioner',
    'painter': 'format-paint',
    'computer-repair': 'laptop',
    'other': 'dots-horizontal-circle-outline',
};

const CATEGORY_COLORS = {
    'domestic-help': { bg: '#E0F2FE', fg: '#0284C7' },
    'education-tutoring': { bg: '#EDE9FE', fg: '#6D28D9' },
    'music-dance': { bg: '#FCE7F3', fg: '#DB2777' },
    'home-repair': { bg: '#FEF3C7', fg: '#D97706' },
    'electrician': { bg: '#FEF3C7', fg: '#B45309' },
    'plumber': { bg: '#DBEAFE', fg: '#1D4ED8' },
    'fitness-wellness': { bg: '#DCFCE7', fg: '#15803D' },
    'beauty-care': { bg: '#FFE4E6', fg: '#E11D48' },
    'carpenter': { bg: '#FFEDD5', fg: '#C2410C' },
    'ac-technician': { bg: '#E0F2FE', fg: '#0369A1' },
    'painter': { bg: '#FCE7F3', fg: '#BE185D' },
    'computer-repair': { bg: '#EEF2FF', fg: '#4338CA' },
    'other': { bg: '#F1F5F9', fg: '#475569' },
};

const DEFAULT_CATEGORIES = [
    {
        _id: '1',
        name: 'Domestic Help (Maids & Cooks)',
        slug: 'domestic-help',
        description: 'Cleaning, utensils washing, daily cooking by external pros & neighbours.',
        supportsExternal: true,
        options: [{ name: 'Cleaning + Washing Utensils' }, { name: 'Cleaning + Washing + Cooking' }],
    },
    {
        _id: '2',
        name: 'Education & Tutoring',
        slug: 'education-tutoring',
        description: 'School tuition, classes 1-12, coding & languages by external tutors & neighbours.',
        supportsExternal: true,
        options: [
            { name: 'School Tuition (1-10)' },
            { name: 'High Secondary (11-12)' },
            { name: 'Coding' },
            { name: 'Languages' },
        ],
    },
    {
        _id: '3',
        name: 'Music & Dance',
        slug: 'music-dance',
        description: 'Singing, guitar, keyboard, classical and western dance by society residents.',
        supportsExternal: false,
        options: [
            { name: 'Singing' },
            { name: 'Musical Instruments' },
            { name: 'Classical Dance' },
            { name: 'Western Dance' },
        ],
    },
    {
        _id: '5',
        name: 'Fitness & Wellness',
        slug: 'fitness-wellness',
        description: 'Yoga instructor, personal gym trainer, zumba by society residents.',
        supportsExternal: false,
        options: [{ name: 'Yoga Instructor' }, { name: 'Fitness Trainer' }, { name: 'Zumba Instructor' }],
    },
    {
        _id: '6',
        name: 'Beauty & Personal Care',
        slug: 'beauty-care',
        description: 'Salon at home: beautician, makeup artist, mehendi, hair styling by residents.',
        supportsExternal: false,
        options: [
            { name: 'Beautician' },
            { name: 'Makeup Artist' },
            { name: 'Mehendi Artist' },
            { name: 'Hair Stylist' },
        ],
    },
];

export default function ServiceHubHomeScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const [search, setSearch] = useState('');
    const [providerFilter, setProviderFilter] = useState('ALL');
    const [notifModalVisible, setNotifModalVisible] = useState(false);
    const [categoriesOffsetY, setCategoriesOffsetY] = useState(240);
    const scrollRef = useRef(null);

    const { data: categories = DEFAULT_CATEGORIES, isLoading, refetch } = useQuery({
        queryKey: ['service-categories'],
        queryFn: async () => DEFAULT_CATEGORIES,
    });

    const { data: incomingRequests = [] } = useQuery({
        queryKey: ['provider-inbox-requests'],
        queryFn: async () => {
            try {
                const res = await getProviderRequests();
                return Array.isArray(res.data) ? res.data : [];
            } catch {
                return [];
            }
        },
        refetchInterval: 10000,
    });

    const { data: myOfferings = [] } = useQuery({
        queryKey: ['my-service-offerings'],
        queryFn: async () => {
            try {
                const res = await getMyOfferings();
                return Array.isArray(res.data) ? res.data : [];
            } catch {
                return [];
            }
        },
    });

    const { data: notifData, refetch: refetchNotifs } = useQuery({
        queryKey: ['service-notifications'],
        queryFn: async () => {
            try {
                const data = await getNotifications({ limit: 30 });
                return Array.isArray(data?.notifications) ? data.notifications : Array.isArray(data) ? data : [];
            } catch {
                return [];
            }
        },
        refetchInterval: 10000,
    });

    const notifications = (notifData || []).filter((n) => String(n.type || '').startsWith('SERVICE_'));
    const unreadNotifCount = notifications.filter((n) => !n.isRead).length;
    const pendingIncomingCount = incomingRequests.filter((r) => ['PENDING', 'REQUESTED'].includes(r.status)).length;
    const normalizedSearch = search.trim().toLowerCase();

    const filtered = categories.filter((c) => {
        if (providerFilter === 'EXTERNAL' && !c.supportsExternal) return false;
        if (providerFilter === 'RESIDENT' && c.supportsExternal) return false;
        if (!normalizedSearch) return true;
        const localizedName = translateIfKnown(`services_hub.cat_${c.slug}_name`, c.name);
        const localizedDesc = translateIfKnown(`services_hub.cat_${c.slug}_desc`, c.description || '');
        const optionMatch =
            Array.isArray(c.options) &&
            c.options.some((opt) => {
                const rawOpt = String(opt?.name || '');
                const localizedOpt = translateServiceOption(rawOpt);
                return (
                    rawOpt.toLowerCase().includes(normalizedSearch) ||
                    localizedOpt.toLowerCase().includes(normalizedSearch)
                );
            });
        return (
            String(c.name || '').toLowerCase().includes(normalizedSearch) ||
            String(c.description || '').toLowerCase().includes(normalizedSearch) ||
            String(localizedName || '').toLowerCase().includes(normalizedSearch) ||
            String(localizedDesc || '').toLowerCase().includes(normalizedSearch) ||
            optionMatch
        );
    });

    const isProvider = ['provider_internal', 'provider_external', 'maid_external', 'tutor_external'].includes(user?.role);
    const isPresident = user?.role === 'president';
    const hasResidentOfferings = myOfferings.length > 0 || incomingRequests.length > 0;

    return (
        <>
            <ScrollView
                ref={scrollRef}
                style={styles.container}
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={isLoading}
                        onRefresh={() => {
                            refetch();
                            refetchNotifs();
                        }}
                        colors={['#1E3A8A']}
                    />
                }
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroTitleBlock}>
                                <Text style={styles.heroEyebrow}>
                                    {t('SKILLS MARKETPLACE • VERIFIED LOCAL HELP')}
                                </Text>
                                <Text style={styles.title}>{t('services_hub.title', 'ServiceHub')}</Text>
                                <Text style={styles.subtitle}>
                                    {t(
                                        'services_hub.subtitle',
                                        'Skills Marketplace: Verified neighbours & trusted service professionals'
                                    )}
                                </Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setNotifModalVisible(true)}
                                activeOpacity={0.85}
                                style={styles.alertPill}
                            >
                                <MaterialCommunityIcons name="bell-outline" size={17} color="#FFFFFF" />
                                <Text style={styles.alertPillText}>{t('Alerts')}</Text>
                                {unreadNotifCount > 0 ? (
                                    <Badge size={18} style={styles.alertBadge}>
                                        {unreadNotifCount}
                                    </Badge>
                                ) : null}
                            </TouchableOpacity>
                        </View>

                        <View style={styles.quickActionGrid}>
                            <TouchableOpacity
                                style={[styles.quickBtn, styles.quickBtnPrimary]}
                                activeOpacity={0.85}
                                onPress={() => scrollRef.current?.scrollTo({ y: categoriesOffsetY, animated: true })}
                            >
                                <MaterialCommunityIcons name="magnify" size={18} color="#FFFFFF" />
                                <Text style={styles.quickBtnPrimaryText}>{t('Get a Service')}</Text>
                            </TouchableOpacity>

                            {!isProvider ? (
                                <TouchableOpacity
                                    style={[
                                        styles.quickBtn,
                                        hasResidentOfferings ? styles.quickBtnGreen : styles.quickBtnGlass,
                                    ]}
                                    activeOpacity={0.85}
                                    onPress={() => router.push('/(app)/services/provider-portal/profile')}
                                >
                                    <MaterialCommunityIcons
                                        name={hasResidentOfferings ? 'briefcase-check-outline' : 'account-plus-outline'}
                                        size={18}
                                        color="#FFFFFF"
                                    />
                                    <Text style={styles.quickBtnPrimaryText}>
                                        {hasResidentOfferings
                                            ? pendingIncomingCount > 0
                                                ? t('My Service ({{count}})', { count: pendingIncomingCount })
                                                : t('My Service')
                                            : t('Offer a Service')}
                                    </Text>
                                </TouchableOpacity>
                            ) : null}

                            <TouchableOpacity
                                style={[styles.quickBtn, styles.quickBtnLight]}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/services/my-services')}
                            >
                                <MaterialCommunityIcons name="calendar-check-outline" size={18} color="#1E3A8A" />
                                <Text style={styles.quickBtnLightText}>{t('My Requests')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {isPresident ? (
                        <View style={styles.adminCard}>
                            <View style={styles.adminLeft}>
                                <View style={styles.adminBadge}>
                                    <MaterialCommunityIcons name="shield-crown-outline" size={14} color="#1E3A8A" />
                                    <Text style={styles.adminBadgeText}>
                                        {t('services_hub.president_tools', 'President Tools')}
                                    </Text>
                                </View>
                                <Text style={styles.adminTitle}>
                                    {t('services_hub.manage_title', 'Manage Society ServiceHub')}
                                </Text>
                                <Text style={styles.adminSubtitle}>
                                    {t(
                                        'services_hub.manage_desc',
                                        'Verify documents, issue temporary credentials, handle complaints & audit reports.'
                                    )}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.adminBtn}
                                activeOpacity={0.85}
                                onPress={() => router.push('/(app)/services/admin')}
                            >
                                <Text style={styles.adminBtnText}>
                                    {t('services_hub.open_dashboard', 'Open President Dashboard')}
                                </Text>
                                <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    <View style={styles.controlsCard}>
                        <View style={styles.searchWrap}>
                            <MaterialCommunityIcons name="magnify" size={20} color="#64748B" />
                            <TextInput
                                style={styles.searchInput}
                                placeholder={t('services_hub.search_placeholder', 'Search maids, tutors, repairs...')}
                                placeholderTextColor="#94A3B8"
                                value={search}
                                onChangeText={setSearch}
                            />
                            {search ? (
                                <TouchableOpacity onPress={() => setSearch('')} hitSlop={8}>
                                    <MaterialCommunityIcons name="close-circle" size={18} color="#94A3B8" />
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        <View style={styles.filterPillsRow}>
                            {[
                                { key: 'ALL', label: t('All Categories') },
                                { key: 'EXTERNAL', label: t('External & Resident') },
                                { key: 'RESIDENT', label: t('Resident Only') },
                            ].map((tab) => {
                                const active = providerFilter === tab.key;
                                return (
                                    <TouchableOpacity
                                        key={tab.key}
                                        style={[styles.filterPill, active && styles.filterPillActive]}
                                        activeOpacity={0.85}
                                        onPress={() => setProviderFilter(tab.key)}
                                    >
                                        <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                                            {tab.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    <View
                        style={styles.sectionHeaderRow}
                        onLayout={(e) => setCategoriesOffsetY(e.nativeEvent.layout.y)}
                    >
                        <Text style={styles.sectionTitle}>
                            {t('services_hub.browse_categories', 'Browse Categories')}
                        </Text>
                        <View style={styles.countPill}>
                            <Text style={styles.countPillText}>{filtered.length}</Text>
                        </View>
                    </View>

                    {filtered.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <MaterialCommunityIcons name="text-search" size={34} color="#94A3B8" />
                            <Text style={styles.emptyTitle}>{t('No matching categories')}</Text>
                            <Text style={styles.emptySub}>
                                {t('Try clearing your search or switching the provider filter.')}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.gridWrap}>
                            {filtered.map((cat) => {
                                const iconName = CATEGORY_ICONS[cat.slug] ?? 'briefcase-outline';
                                const palette = CATEGORY_COLORS[cat.slug] ?? { bg: '#E0E7FF', fg: '#1E3A8A' };
                                return (
                                    <TouchableOpacity
                                        key={cat._id || cat.slug}
                                        style={styles.catCard}
                                        activeOpacity={0.85}
                                        onPress={() => router.push(`/(app)/services/category/${cat.slug}`)}
                                    >
                                        <View style={styles.catTop}>
                                            <View style={styles.catHeader}>
                                                <View style={[styles.iconCircle, { backgroundColor: palette.bg }]}>
                                                    <MaterialCommunityIcons name={iconName} size={24} color={palette.fg} />
                                                </View>
                                                <View style={styles.catTextWrap}>
                                                    <Text style={styles.catName}>
                                                        {translateIfKnown(`services_hub.cat_${cat.slug}_name`, cat.name)}
                                                    </Text>
                                                    <View
                                                        style={[
                                                            styles.typePill,
                                                            cat.supportsExternal
                                                                ? styles.typePillExternal
                                                                : styles.typePillResident,
                                                        ]}
                                                    >
                                                        <MaterialCommunityIcons
                                                            name={cat.supportsExternal ? 'account-group-outline' : 'home-heart'}
                                                            size={12}
                                                            color={cat.supportsExternal ? '#1D4ED8' : '#15803D'}
                                                        />
                                                        <Text
                                                            style={[
                                                                styles.typePillText,
                                                                { color: cat.supportsExternal ? '#1D4ED8' : '#15803D' },
                                                            ]}
                                                        >
                                                            {cat.supportsExternal
                                                                ? t('External & Resident Providers')
                                                                : t('Resident Only')}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <View style={styles.chevronCircle}>
                                                    <MaterialCommunityIcons name="chevron-right" size={18} color="#475569" />
                                                </View>
                                            </View>

                                            <Text style={styles.catDesc} numberOfLines={2}>
                                                {translateIfKnown(`services_hub.cat_${cat.slug}_desc`, cat.description)}
                                            </Text>
                                        </View>

                                        {cat.options ? (
                                            <View style={styles.optionsWrap}>
                                                {cat.options.slice(0, 3).map((opt, idx) => (
                                                    <View key={idx} style={styles.optPill}>
                                                        <Text style={styles.optPillText}>
                                                            {translateServiceOption(opt.name)}
                                                        </Text>
                                                    </View>
                                                ))}
                                                {cat.options.length > 3 ? (
                                                    <Text style={styles.moreText}>
                                                        +{cat.options.length - 3} {t('services_hub.more', 'more')}
                                                    </Text>
                                                ) : null}
                                            </View>
                                        ) : null}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}
                </View>
            </ScrollView>

            <Modal
                visible={notifModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setNotifModalVisible(false)}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalTitleRow}>
                                <MaterialCommunityIcons name="bell-ring-outline" size={20} color="#1E3A8A" />
                                <Text style={styles.modalTitle}>{t('Service Notifications')}</Text>
                            </View>
                            <View style={styles.modalHeaderActions}>
                                {unreadNotifCount > 0 ? (
                                    <TouchableOpacity
                                        style={styles.markReadBtn}
                                        onPress={async () => {
                                            await markAllNotificationsRead();
                                            refetchNotifs();
                                        }}
                                    >
                                        <Text style={styles.markReadText}>{t('Mark all read')}</Text>
                                    </TouchableOpacity>
                                ) : null}
                                <TouchableOpacity
                                    style={styles.modalCloseBtn}
                                    onPress={() => setNotifModalVisible(false)}
                                >
                                    <MaterialCommunityIcons name="close" size={18} color="#475569" />
                                </TouchableOpacity>
                            </View>
                        </View>

                        <ScrollView style={styles.modalList} contentContainerStyle={{ gap: 8 }}>
                            {notifications.length === 0 ? (
                                <View style={styles.notifEmpty}>
                                    <MaterialCommunityIcons name="bell-sleep-outline" size={30} color="#94A3B8" />
                                    <Text style={styles.notifEmptyText}>{t('No service notifications yet.')}</Text>
                                </View>
                            ) : (
                                notifications.map((n) => (
                                    <TouchableOpacity
                                        key={n.id}
                                        onPress={async () => {
                                            if (!n.isRead) {
                                                await markNotificationRead(n.id);
                                                refetchNotifs();
                                            }
                                            setNotifModalVisible(false);
                                            if (n.type === 'SERVICE_REQUEST_NEW' || n.type === 'SERVICE_REQUEST_CANCELLED') {
                                                router.push('/(app)/services/provider-portal/inbox');
                                            } else if (n.type === 'SERVICE_CHAT_MESSAGE' && n.referenceId) {
                                                router.push(`/(app)/services/chat/${n.referenceId}`);
                                            } else if (n.referenceId) {
                                                router.push(`/(app)/services/request/${n.referenceId}`);
                                            }
                                        }}
                                        style={[
                                            styles.notifItem,
                                            n.isRead ? styles.notifItemRead : styles.notifItemUnread,
                                        ]}
                                    >
                                        <Text style={styles.notifTitle}>{n.title}</Text>
                                        <Text style={styles.notifBody}>{n.body}</Text>
                                        <Text style={styles.notifDate}>
                                            {new Date(n.createdAt).toLocaleString()}
                                        </Text>
                                    </TouchableOpacity>
                                ))
                            )}
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 940, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 14,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroTitleBlock: { flex: 1 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 1 },
    title: { fontSize: 26, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    subtitle: { fontSize: 13, color: '#DBEAFE', lineHeight: 19, marginTop: 4 },
    alertPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.25)',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        gap: 6,
    },
    alertPillText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
    alertBadge: { backgroundColor: '#EF4444' },

    quickActionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    quickBtn: {
        flex: 1,
        minWidth: 155,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        paddingVertical: 11,
        paddingHorizontal: 14,
        borderRadius: 12,
    },
    quickBtnPrimary: { backgroundColor: '#2563EB' },
    quickBtnGreen: { backgroundColor: '#15803D' },
    quickBtnGlass: {
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.35)',
    },
    quickBtnLight: { backgroundColor: '#FFFFFF' },
    quickBtnPrimaryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    quickBtnLightText: { color: '#1E3A8A', fontWeight: '800', fontSize: 13 },

    adminCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    adminLeft: { flex: 1, minWidth: 230, gap: 4 },
    adminBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        alignSelf: 'flex-start',
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    adminBadgeText: { fontSize: 11, fontWeight: '800', color: '#1E3A8A' },
    adminTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginTop: 2 },
    adminSubtitle: { fontSize: 12, color: '#475569', lineHeight: 17 },
    adminBtn: {
        backgroundColor: '#1E3A8A',
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 11,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    adminBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },

    controlsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 12,
        gap: 8,
        height: 44,
    },
    searchInput: { flex: 1, fontSize: 14, color: '#0F172A', fontWeight: '500' },
    filterPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    filterPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF' },

    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
    sectionTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    countPill: {
        backgroundColor: '#E2E8F0',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 2,
    },
    countPillText: { fontSize: 12, fontWeight: '800', color: '#334155' },

    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    emptyTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },

    gridWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    catCard: {
        flexGrow: 1,
        flexBasis: '48%',
        minWidth: 280,
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        padding: 16,
        justifyContent: 'space-between',
        gap: 12,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 1,
    },
    catTop: { gap: 10 },
    catHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconCircle: { width: 48, height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
    catTextWrap: { flex: 1, gap: 4 },
    catName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    typePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    typePillExternal: { backgroundColor: '#EFF6FF' },
    typePillResident: { backgroundColor: '#ECFDF5' },
    typePillText: { fontSize: 11, fontWeight: '700' },
    chevronCircle: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    catDesc: { fontSize: 13, color: '#475569', lineHeight: 18 },
    optionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
    optPill: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 8,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    optPillText: { fontSize: 11, fontWeight: '600', color: '#334155' },
    moreText: { fontSize: 11, color: '#64748B', fontWeight: '700', marginLeft: 2 },

    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.55)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    modalCard: {
        width: '100%',
        maxWidth: 560,
        maxHeight: '80%',
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 18,
        gap: 12,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
        paddingBottom: 12,
    },
    modalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    modalHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    markReadBtn: {
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    markReadText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
    modalCloseBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalList: { maxHeight: 420 },
    notifEmpty: { alignItems: 'center', paddingVertical: 28, gap: 8 },
    notifEmptyText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
    notifItem: { padding: 12, borderRadius: 12, borderWidth: 1, gap: 3 },
    notifItemRead: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
    notifItemUnread: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
    notifTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    notifBody: { fontSize: 13, color: '#475569' },
    notifDate: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
});
