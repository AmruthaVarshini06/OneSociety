import React, { useState, useRef } from 'react';
import { StyleSheet, ScrollView, View, RefreshControl, Modal, TouchableOpacity } from 'react-native';
import { Card, Text, Button, Chip, Searchbar, Badge, Divider } from 'react-native-paper';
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
        options: [{ name: 'School Tuition (1-10)' }, { name: 'High Secondary (11-12)' }, { name: 'Coding' }, { name: 'Languages' }],
    },
    {
        _id: '3',
        name: 'Music & Dance',
        slug: 'music-dance',
        description: 'Singing, guitar, keyboard, classical and western dance by society residents.',
        supportsExternal: false,
        options: [{ name: 'Singing' }, { name: 'Musical Instruments' }, { name: 'Classical Dance' }, { name: 'Western Dance' }],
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
        options: [{ name: 'Beautician' }, { name: 'Makeup Artist' }, { name: 'Mehendi Artist' }, { name: 'Hair Stylist' }],
    },
];
export default function ServiceHubHomeScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const [search, setSearch] = useState('');
    const [notifModalVisible, setNotifModalVisible] = useState(false);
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
            }
            catch {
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
            }
            catch {
                return [];
            }
        },
    });
    const { data: notifData, refetch: refetchNotifs } = useQuery({
        queryKey: ['service-notifications'],
        queryFn: async () => {
            try {
                const data = await getNotifications({ limit: 30 });
                return Array.isArray(data?.notifications) ? data.notifications : (Array.isArray(data) ? data : []);
            }
            catch {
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
        if (!normalizedSearch)
            return true;
        const localizedName = translateIfKnown(`services_hub.cat_${c.slug}_name`, c.name);
        const localizedDesc = translateIfKnown(`services_hub.cat_${c.slug}_desc`, c.description || '');
        const optionMatch = Array.isArray(c.options) && c.options.some((opt) => {
            const rawOpt = String(opt?.name || '');
            const localizedOpt = translateServiceOption(rawOpt);
            return rawOpt.toLowerCase().includes(normalizedSearch) || localizedOpt.toLowerCase().includes(normalizedSearch);
        });
        return (String(c.name || '').toLowerCase().includes(normalizedSearch) ||
            String(c.description || '').toLowerCase().includes(normalizedSearch) ||
            String(localizedName || '').toLowerCase().includes(normalizedSearch) ||
            String(localizedDesc || '').toLowerCase().includes(normalizedSearch) ||
            optionMatch);
    });
    const isProvider = user?.role === 'provider_internal' || user?.role === 'provider_external';
    const isPresident = user?.role === 'president';
    const hasResidentOfferings = myOfferings.length > 0 || incomingRequests.length > 0;
    return (<>
      <ScrollView ref={scrollRef} style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={() => { refetch(); refetchNotifs(); }}/>}>
      <View style={styles.innerWrap}>
        <View style={styles.heroCard}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="headlineSmall" style={styles.title}>{t('services_hub.title', 'ServiceHub')}</Text>
            <TouchableOpacity onPress={() => setNotifModalVisible(true)} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, gap: 6 }}>
              <MaterialCommunityIcons name="bell-outline" size={18} color="#FFFFFF"/>
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>{t('Alerts')}</Text>
              {unreadNotifCount > 0 && <Badge size={18} style={{ backgroundColor: '#EF4444' }}>{unreadNotifCount}</Badge>}
            </TouchableOpacity>
          </View>
          <Text variant="bodySmall" style={styles.subtitle}>
            {t('services_hub.subtitle', 'Skills Marketplace: Verified neighbours & trusted service professionals')}
          </Text>
          <View style={styles.actionsRow}>
            <Button mode="contained" buttonColor="#2563EB" icon="magnify" style={styles.actionBtn} onPress={() => scrollRef.current?.scrollTo({ y: 200, animated: true })}>
              {t('Get a Service')}
            </Button>
            {!isProvider && (
              hasResidentOfferings ? (
                <Button mode="contained" buttonColor="#15803D" icon="briefcase-check" style={styles.actionBtn} onPress={() => router.push('/(app)/services/provider-portal/profile')}>
                  {pendingIncomingCount > 0 ? t('My Service ({{count}})', { count: pendingIncomingCount }) : t('My Service')}
                </Button>
              ) : (
                <Button mode="outlined" textColor="#FFFFFF" style={[styles.actionBtn, { borderColor: 'rgba(255,255,255,0.45)' }]} icon="account-plus" onPress={() => router.push('/(app)/services/provider-portal/profile')}>
                  {t('Offer a Service')}
                </Button>
              )
            )}
          </View>
          <View style={styles.actionsRow}>
            <Button mode="contained-tonal" icon="calendar-check" style={styles.actionBtn} onPress={() => router.push('/(app)/services/my-services')}>
              {t('My Requests')}
            </Button>
          </View>
        </View>

        {isPresident && (<Card style={[styles.card, styles.adminCard]} mode="elevated">
            <Card.Content>
              <View style={styles.badgeRow}>
                <Chip icon="shield-crown" style={styles.presidentChip}>{t('services_hub.president_tools', 'President Tools')}</Chip>
              </View>
              <Text variant="titleMedium" style={styles.adminTitle}>{t('services_hub.manage_title', 'Manage Society ServiceHub')}</Text>
              <Text variant="bodySmall" style={styles.adminSubtitle}>
                {t('services_hub.manage_desc', 'Verify documents, issue temporary credentials, handle complaints & audit reports.')}
              </Text>
              <Button mode="contained" buttonColor="#6A1B9A" style={{ marginTop: 10 }} onPress={() => router.push('/(app)/services/admin')}>
                {t('services_hub.open_dashboard', 'Open President Dashboard')}
              </Button>
            </Card.Content>
          </Card>)}

        <Searchbar placeholder={t('services_hub.search_placeholder', 'Search maids, tutors, repairs...')} value={search} onChangeText={setSearch} style={styles.searchbar}/>

        <Text variant="titleMedium" style={styles.sectionTitle}>{t('services_hub.browse_categories', 'Browse Categories')}</Text>

        <View style={styles.gridWrap}>
          {filtered.map((cat) => {
            const iconName = CATEGORY_ICONS[cat.slug] ?? 'briefcase-outline';
            const palette = CATEGORY_COLORS[cat.slug] ?? { bg: '#E0E7FF', fg: '#1E3A8A' };
            return (<Card key={cat._id || cat.slug} style={styles.catCard} mode="elevated" onPress={() => router.push(`/(app)/services/category/${cat.slug}`)}>
              <Card.Content style={{ flex: 1, justifyContent: 'space-between' }}>
                <View>
                  <View style={styles.catHeader}>
                    <View style={[styles.iconCircle, { backgroundColor: palette.bg }]}>
                      <MaterialCommunityIcons name={iconName} size={26} color={palette.fg}/>
                    </View>
                    <View style={styles.catTextWrap}>
                      <Text variant="titleMedium" style={styles.catName}>{translateIfKnown(`services_hub.cat_${cat.slug}_name`, cat.name)}</Text>
                      {cat.supportsExternal ? (<Chip compact textStyle={{ fontSize: 10, fontWeight: '700', color: '#1D4ED8' }} style={styles.externalChip}>
                          {t('External & Resident Providers')}
                        </Chip>) : (<Chip compact textStyle={{ fontSize: 10, fontWeight: '700', color: '#15803D' }} style={styles.neighbourChip}>
                          {t('Resident Only')}
                        </Chip>)}
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={22} color="#94A3B8"/>
                  </View>
                  <Text variant="bodySmall" style={styles.catDesc} numberOfLines={2}>
                    {translateIfKnown(`services_hub.cat_${cat.slug}_desc`, cat.description)}
                  </Text>
                </View>
                {cat.options && (<View style={styles.optionsWrap}>
                    {cat.options.slice(0, 3).map((opt, idx) => (<Chip key={idx} compact textStyle={{ fontSize: 11, color: '#334155' }} style={styles.optChip}>
                        {translateServiceOption(opt.name)}
                      </Chip>))}
                    {cat.options.length > 3 && (<Text variant="labelSmall" style={styles.moreText}>
                        +{cat.options.length - 3} {t('services_hub.more', 'more')}
                      </Text>)}
                  </View>)}
              </Card.Content>
            </Card>);
        })}
        </View>
      </View>
    </ScrollView>
    <Modal visible={notifModalVisible} transparent animationType="slide" onRequestClose={() => setNotifModalVisible(false)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, maxHeight: '75%' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <Text variant="titleMedium" style={{ fontWeight: '800', color: '#0F172A' }}>{t('Service Notifications')}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {unreadNotifCount > 0 && (
                <Button compact onPress={async () => { await markAllNotificationsRead(); refetchNotifs(); }}>
                  {t('Mark all read')}
                </Button>
              )}
              <Button compact onPress={() => setNotifModalVisible(false)}>{t('Close')}</Button>
            </View>
          </View>
          <Divider />
          <ScrollView style={{ marginTop: 10 }}>
            {notifications.length === 0 ? (
              <Text style={{ textAlign: 'center', color: '#64748B', paddingVertical: 24 }}>{t('No service notifications yet.')}</Text>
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
                  style={{ padding: 12, borderRadius: 12, marginBottom: 8, backgroundColor: n.isRead ? '#F8FAFC' : '#EFF6FF', borderWidth: 1, borderColor: n.isRead ? '#E2E8F0' : '#BFDBFE' }}
                >
                  <Text style={{ fontWeight: '700', color: '#0F172A' }}>{n.title}</Text>
                  <Text style={{ color: '#475569', fontSize: 13, marginTop: 2 }}>{n.body}</Text>
                  <Text style={{ color: '#94A3B8', fontSize: 11, marginTop: 4 }}>{new Date(n.createdAt).toLocaleString()}</Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 920, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 6,
        shadowColor: '#1E3A8A',
        shadowOpacity: 0.14,
        shadowRadius: 10,
        elevation: 3,
    },
    title: { fontWeight: '900', color: '#FFFFFF' },
    subtitle: { color: '#BFDBFE', lineHeight: 18 },
    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 10, flexWrap: 'wrap' },
    actionBtn: { flex: 1, minWidth: 150, borderRadius: 12 },
    searchbar: { backgroundColor: '#FFFFFF', elevation: 1, borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0' },
    sectionTitle: { fontWeight: '800', color: '#0F172A', marginTop: 4 },
    gridWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    card: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    catCard: {
        flexGrow: 1,
        flexBasis: '48%',
        minWidth: 280,
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    adminCard: { backgroundColor: '#F3E5F5', borderColor: '#BA68C8', borderWidth: 1 },
    badgeRow: { flexDirection: 'row', marginBottom: 4 },
    presidentChip: { backgroundColor: '#E1BEE7' },
    adminTitle: { fontWeight: '700', color: '#4A148C' },
    adminSubtitle: { color: '#6A1B9A', marginTop: 2 },
    catHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconCircle: { width: 48, height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
    catTextWrap: { flex: 1 },
    catName: { fontWeight: '800', color: '#0F172A' },
    externalChip: { alignSelf: 'flex-start', backgroundColor: '#FEF3C7', marginTop: 4 },
    neighbourChip: { alignSelf: 'flex-start', backgroundColor: '#DCFCE7', marginTop: 4 },
    catDesc: { color: '#475569', marginTop: 10, lineHeight: 18 },
    optionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12, alignItems: 'center' },
    optChip: { backgroundColor: '#F1F5F9' },
    moreText: { color: '#64748B', fontWeight: '600' },
});
