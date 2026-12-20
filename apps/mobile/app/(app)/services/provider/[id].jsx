import React from 'react';
import { StyleSheet, ScrollView, View } from 'react-native';
import { Card, Text, Button, Chip, Avatar, Divider, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getProvider } from '../../../../src/services/service-hub-providers';
import { getProviderReviews } from '../../../../src/services/service-hub-reviews';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber, translateIfKnown, translateServiceOption } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';
const DAYS_MAP = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export default function ProviderProfileScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const currentUser = useAuthStore((s) => s.user);
    const { data: provider, isLoading } = useQuery({
        queryKey: ['provider-detail', id],
        queryFn: async () => {
            const res = await getProvider(id);
            return res.data;
        },
        enabled: !!id,
    });
    const { data: reviews = [] } = useQuery({
        queryKey: ['provider-reviews', id],
        queryFn: async () => {
            const res = await getProviderReviews(id);
            return res.data ?? [];
        },
        enabled: !!id,
    });
    if (isLoading) {
        return (<View style={styles.center}>
        <ActivityIndicator animating={true} size="large"/>
      </View>);
    }
    if (!provider) {
        return (<View style={styles.center}>
        <Text variant="titleMedium">{t('Provider not found')}</Text>
      </View>);
    }
    const isNeighbour = (provider.providerType || provider.account_type) === 'INTERNAL';
    const isSelf = (provider.userId || provider.user_id)?.toString() === currentUser?.userId;
    const rawTypeLabel = provider.accountType || provider.account_type || 'Verified';
    const typeLabel = translateIfKnown(rawTypeLabel, t(rawTypeLabel));
    const initials = String(provider.name || 'SP').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    const formatProviderRate = () => {
        if (provider.indicativeRate?.amountPaise) {
            const rawUnit = (provider.indicativeRate.unit || 'mo').toLowerCase();
            return `₹${formatLocaleNumber(Math.round(provider.indicativeRate.amountPaise / 100))} / ${translateIfKnown(`rateUnit.${rawUnit}`, rawUnit)}`;
        }
        if (provider.monthlyRatePaise || provider.monthly_rate_paise) {
            const p = Number(provider.monthlyRatePaise || provider.monthly_rate_paise);
            if (p > 0)
                return `₹${formatLocaleNumber(Math.round(p / 100))} / ${translateIfKnown('rateUnit.mo', 'mo')}`;
        }
        if (provider.dailyRatePaise || provider.daily_rate_paise) {
            const p = Number(provider.dailyRatePaise || provider.daily_rate_paise);
            if (p > 0)
                return `₹${formatLocaleNumber(Math.round(p / 100))} / ${translateIfKnown('rateUnit.day', 'day')}`;
        }
        return t('To be negotiated');
    };
    const workingDays = provider.availability?.daysOfWeek
        ?.map((d) => {
        const dayKey = typeof d === 'number' ? DAYS_MAP[d] : (DAYS_MAP[d] || String(d));
        return translateIfKnown(dayKey, t(dayKey));
    })
        .filter(Boolean)
        .join(', ') || t('Mon, Tue, Wed, Thu, Fri, Sat');
    const workingHours = provider.availability?.workingHours
        ? `${provider.availability.workingHours.from} - ${provider.availability.workingHours.to}`
        : '09:00 - 18:00';
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.innerWrap}>
        <Card style={styles.heroCard} mode="elevated">
          <Card.Content style={styles.headerContent}>
            <Avatar.Text size={76} label={initials} style={{ backgroundColor: isNeighbour ? '#15803D' : '#1E3A8A' }} color="#FFFFFF"/>
            <TranslatedText variant="headlineSmall" style={styles.name}>{provider.name}</TranslatedText>

            <View style={styles.badgeRow}>
              <Chip icon="check-decagram" textStyle={{ fontWeight: '700', color: '#15803D', fontSize: 12 }} style={styles.verifiedChip}>
                {t('Verified by President')}
              </Chip>
              {isNeighbour ? (<Chip icon="home" textStyle={{ fontWeight: '700', color: '#15803D', fontSize: 12 }} style={styles.neighbourChip}>
                  {t('Neighbour (Flat {{flat}})', { flat: provider.flatCode || t('Resident') })}
                </Chip>) : (<Chip icon="account-tie" textStyle={{ fontWeight: '700', color: '#1D4ED8', fontSize: 12 }} style={styles.externalChip}>
                  {t('External Provider ({{type}})', { type: typeLabel })}
                </Chip>)}
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text variant="titleLarge" style={[styles.statValue, { color: '#D97706' }]}>
                  {provider.averageRating ? `★ ${Number(provider.averageRating).toFixed(1)}` : t('New')}
                </Text>
                <Text variant="labelSmall" style={styles.statLabel}>{t('{{count}} Reviews', { count: provider.ratingCount ?? reviews.length })}</Text>
              </View>
              <View style={styles.statDivider}/>
              <View style={styles.statBox}>
                <Text variant="titleLarge" style={styles.statValue}>
                  {t('{{years}} yrs', { years: provider.experienceYears ?? 0 })}
                </Text>
                <Text variant="labelSmall" style={styles.statLabel}>{t('Experience')}</Text>
              </View>
              <View style={styles.statDivider}/>
              <View style={styles.statBox}>
                <Text variant="titleLarge" style={[styles.statValue, { color: '#15803D' }]}>
                  {provider.trustScore ?? 100}%
                </Text>
                <Text variant="labelSmall" style={styles.statLabel}>{t('Trust Score')}</Text>
              </View>
            </View>
          </Card.Content>
        </Card>

        <Card style={styles.card} mode="elevated">
          <Card.Content style={{ gap: 10 }}>
            <Text variant="titleMedium" style={styles.sectionTitle}>{t('Services Offered')}</Text>
            <View style={styles.optionsWrap}>
              {provider.optionsOffered?.map((opt, i) => {
                  const localized = translateServiceOption(opt);
                  return (<Chip key={i} style={styles.optionChip} textStyle={{ fontWeight: '700', color: '#0F766E' }} icon="check-circle">
                      {localized !== opt ? localized : <TranslatedText style={{ fontWeight: '700', color: '#0F766E' }}>{opt}</TranslatedText>}
                    </Chip>);
              })}
            </View>
          </Card.Content>
        </Card>

        <Card style={styles.card} mode="elevated">
          <Card.Content style={{ gap: 14 }}>
            <Text variant="titleMedium" style={styles.sectionTitle}>{t('About & Qualifications')}</Text>
            {provider.bio ? (<TranslatedText variant="bodyMedium" style={{ color: '#475569', lineHeight: 20 }}>
                {provider.bio}
              </TranslatedText>) : (<Text variant="bodyMedium" style={{ color: '#475569', lineHeight: 20 }}>
                {t('Verified provider registered with the society skills marketplace.')}
              </Text>)}

            <View style={styles.detailsGrid}>
              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="currency-inr" size={18} color="#15803D"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Indicative Rate:')}</Text>
                  <Text style={[styles.detailVal, { color: '#15803D' }]}>{formatProviderRate()}</Text>
                </View>
              </View>

              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="briefcase-outline" size={18} color="#1E3A8A"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Work Accepted:')}</Text>
                  <Text style={styles.detailVal}>{provider.workTypesAccepted ? translateServiceOption(provider.workTypesAccepted) : t('Temporary & Permanent')}</Text>
                </View>
              </View>

              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="translate" size={18} color="#1E3A8A"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Languages:')}</Text>
                  <Text style={styles.detailVal}>
                    {Array.isArray(provider.languages) && provider.languages.length > 0
            ? provider.languages.map((lang) => translateIfKnown(lang, translateServiceOption(lang))).join(', ')
            : t('English, Hindi')}
                  </Text>
                </View>
              </View>

              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="calendar-week" size={18} color="#1E3A8A"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Working Days:')}</Text>
                  <Text style={styles.detailVal}>{workingDays}</Text>
                </View>
              </View>

              <View style={styles.detailItem}>
                <MaterialCommunityIcons name="clock-outline" size={18} color="#1E3A8A"/>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailKey}>{t('Working Hours:')}</Text>
                  <Text style={styles.detailVal}>{workingHours}</Text>
                </View>
              </View>
            </View>

            <View style={styles.privacyNote}>
              <MaterialCommunityIcons name="shield-lock-outline" size={16} color="#475569"/>
              <Text variant="labelSmall" style={{ color: '#475569', flex: 1 }}>
                {t('🔒 Phone numbers stay hidden until request discussion begins. All providers are verified by the society president.')}
              </Text>
            </View>
          </Card.Content>
        </Card>

        <Card style={styles.card} mode="elevated">
          <Card.Content style={{ gap: 10 }}>
            <Text variant="titleMedium" style={styles.sectionTitle}>{t('Reviews ({{count}})', { count: reviews.length })}</Text>
            {reviews.length === 0 ? (<Text variant="bodySmall" style={{ color: '#64748B' }}>
                {t('No reviews yet. Be the first to book and rate!')}
              </Text>) : (reviews.map((r, idx) => (<View key={r.id || r._id || idx} style={styles.reviewItem}>
                  <View style={styles.reviewHeader}>
                    <Text variant="labelLarge" style={{ fontWeight: '800', color: '#D97706' }}>
                      ★ {r.overallRating} / 5
                    </Text>
                    <Text variant="labelSmall" style={{ color: '#64748B' }}>
                      {r.reviewType === 'FINAL' ? t('Final Review') : t('Mid-Service Review')}
                    </Text>
                  </View>
                  {r.comment && <TranslatedText variant="bodyMedium" style={{ marginTop: 4, color: '#334155' }}>{r.comment}</TranslatedText>}
                  <View style={styles.breakdownRow}>
                    {r.punctualityRating && <Text variant="labelSmall" style={styles.subScore}>{t('Punctuality: {{rating}}★', { rating: r.punctualityRating })}</Text>}
                    {r.qualityRating && <Text variant="labelSmall" style={styles.subScore}>{t('Quality: {{rating}}★', { rating: r.qualityRating })}</Text>}
                    {r.behaviourRating && <Text variant="labelSmall" style={styles.subScore}>{t('Behaviour: {{rating}}★', { rating: r.behaviourRating })}</Text>}
                  </View>
                  <Divider style={{ marginTop: 10 }}/>
                </View>)))}
          </Card.Content>
        </Card>

        <View style={styles.ctaWrap}>
          {isSelf ? (<Button mode="contained" disabled style={styles.ctaBtn}>
              {t('This is your own profile')}
            </Button>) : (<Button mode="contained" icon="calendar-plus" style={styles.ctaBtn} contentStyle={{ paddingVertical: 6 }} buttonColor="#1E3A8A" onPress={() => router.push({
                    pathname: '/(app)/services/request/new',
                    params: {
                        providerId: provider.id || provider._id,
                        providerName: provider.name,
                        categorySlug: provider.categorySlug,
                        options: JSON.stringify(provider.optionsOffered || []),
                    },
                })}>
              {t('Request Service')}
            </Button>)}
        </View>
      </View>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    heroCard: { borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    card: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    headerContent: { alignItems: 'center', paddingVertical: 18 },
    name: { fontWeight: '900', color: '#0F172A', marginTop: 12 },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, justifyContent: 'center' },
    verifiedChip: { backgroundColor: '#DCFCE7' },
    neighbourChip: { backgroundColor: '#DCFCE7' },
    externalChip: { backgroundColor: '#DBEAFE' },
    statsRow: { flexDirection: 'row', marginTop: 18, width: '100%', backgroundColor: '#F8FAFC', borderRadius: 14, paddingVertical: 12, justifyContent: 'space-around', alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
    statBox: { alignItems: 'center' },
    statValue: { fontWeight: '900', color: '#1E3A8A' },
    statLabel: { color: '#64748B', marginTop: 2, fontWeight: '600' },
    statDivider: { width: 1, height: 32, backgroundColor: '#CBD5E1' },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    optionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    optionChip: { backgroundColor: '#CCFBF1' },
    detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, backgroundColor: '#F8FAFC', padding: 14, borderRadius: 12 },
    detailItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minWidth: 220, flex: 1 },
    detailKey: { fontSize: 11, color: '#64748B', fontWeight: '700' },
    detailVal: { fontSize: 14, color: '#0F172A', fontWeight: '700', marginTop: 1 },
    privacyNote: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F1F5F9', padding: 10, borderRadius: 10 },
    reviewItem: { paddingVertical: 4 },
    reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    breakdownRow: { flexDirection: 'row', gap: 12, marginTop: 6, flexWrap: 'wrap' },
    subScore: { color: '#64748B', fontWeight: '600' },
    ctaWrap: { paddingVertical: 6 },
    ctaBtn: { borderRadius: 14 },
});
