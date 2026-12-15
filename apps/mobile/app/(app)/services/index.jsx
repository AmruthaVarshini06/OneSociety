import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, RefreshControl } from 'react-native';
import { Card, Text, Button, Chip, Searchbar, useTheme } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { listCategories } from '../../../src/services/service-hub-admin';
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
};
const DEFAULT_CATEGORIES = [
    {
        _id: '1',
        name: 'Domestic Help (Maids & Cooks)',
        slug: 'domestic-help',
        description: 'Cleaning, utensils washing, daily cooking. Verified outsiders only.',
        isDomesticHelp: true,
        options: [{ name: 'Cleaning + Washing Utensils' }, { name: 'Cleaning + Washing + Cooking' }],
    },
    {
        _id: '2',
        name: 'Education & Tutoring',
        slug: 'education-tutoring',
        description: 'School tuition, classes 11-12, coding & languages by neighbours & tutors.',
        isDomesticHelp: false,
        options: [{ name: 'School Tuition (1-10)' }, { name: 'High Secondary (11-12)' }, { name: 'Coding' }, { name: 'Languages' }],
    },
    {
        _id: '3',
        name: 'Music & Dance',
        slug: 'music-dance',
        description: 'Singing, guitar, keyboard, classical and western dance lessons.',
        isDomesticHelp: false,
        options: [{ name: 'Singing' }, { name: 'Musical Instruments' }, { name: 'Classical Dance' }, { name: 'Western Dance' }],
    },
    {
        _id: '4',
        name: 'Home Repair & Maintenance',
        slug: 'home-repair',
        description: 'Electrician, plumber, carpenter, AC & home appliance servicing.',
        isDomesticHelp: false,
        options: [{ name: 'Electrician' }, { name: 'Plumber' }, { name: 'Carpenter' }, { name: 'AC & Appliance Repair' }],
    },
    {
        _id: '5',
        name: 'Fitness & Wellness',
        slug: 'fitness-wellness',
        description: 'Yoga instructor, personal gym trainer, zumba for society members.',
        isDomesticHelp: false,
        options: [{ name: 'Yoga Instructor' }, { name: 'Fitness Trainer' }, { name: 'Zumba Instructor' }],
    },
    {
        _id: '6',
        name: 'Beauty & Personal Care',
        slug: 'beauty-care',
        description: 'Salon at home: beautician, makeup artist, mehendi, hair styling.',
        isDomesticHelp: false,
        options: [{ name: 'Beautician' }, { name: 'Makeup Artist' }, { name: 'Mehendi Artist' }, { name: 'Hair Stylist' }],
    },
];
export default function ServiceHubHomeScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const theme = useTheme();
    const user = useAuthStore((s) => s.user);
    const [search, setSearch] = useState('');
    const { data: categories = DEFAULT_CATEGORIES, isLoading, refetch } = useQuery({
        queryKey: ['service-categories'],
        queryFn: async () => {
            try {
                const res = await listCategories();
                return res.data && res.data.length > 0 ? res.data : DEFAULT_CATEGORIES;
            }
            catch {
                return DEFAULT_CATEGORIES;
            }
        },
    });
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
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch}/>}>
      <View style={styles.innerWrap}>
        <View style={styles.heroCard}>
          <Text variant="headlineSmall" style={styles.title}>{t('services_hub.title', 'ServiceHub')}</Text>
          <Text variant="bodySmall" style={styles.subtitle}>
            {t('services_hub.subtitle', 'Skills Marketplace: Verified neighbours & trusted service professionals')}
          </Text>
          <View style={styles.actionsRow}>
            <Button mode="contained" buttonColor="#2563EB" icon="calendar-check" style={styles.actionBtn} onPress={() => router.push('/(app)/services/my-services')}>
              {t('services_hub.my_services', 'My Services')}
            </Button>
            {isProvider ? (<Button mode="contained-tonal" icon="briefcase" style={styles.actionBtn} onPress={() => router.push('/(app)/services/provider-portal')}>
                {t('services_hub.provider_portal', 'Provider Portal')}
              </Button>) : (<Button mode="outlined" textColor="#FFFFFF" style={[styles.actionBtn, { borderColor: 'rgba(255,255,255,0.45)' }]} icon="account-plus" onPress={() => router.push('/(app)/services/provider-portal/profile')}>
                {t('services_hub.offer_skill', 'Offer a Skill')}
              </Button>)}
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
                      {cat.isDomesticHelp ? (<Chip compact textStyle={{ fontSize: 10, fontWeight: '700', color: '#B45309' }} style={styles.externalChip}>
                          {t('services_hub.external_only', 'External Outsiders Only')}
                        </Chip>) : (<Chip compact textStyle={{ fontSize: 10, fontWeight: '700', color: '#15803D' }} style={styles.neighbourChip}>
                          {t('services_hub.neighbours_outsiders', 'Neighbours & Outsiders')}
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
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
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
