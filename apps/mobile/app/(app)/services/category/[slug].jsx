import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, RefreshControl, TouchableOpacity } from 'react-native';
import { Card, Text, Button, Chip, Avatar, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listProviders } from '../../../../src/services/service-hub-providers';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber, translateIfKnown, translateServiceCategory, translateServiceOption } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';
export default function CategoryProvidersScreen() {
    const { t } = useTranslation();
    const { slug } = useLocalSearchParams();
    const categorySlug = Array.isArray(slug) ? slug[0] : slug;
    const router = useRouter();
    const supportsExternal = slug === 'domestic-help' || slug === 'education-tutoring';
    const [providerTypeFilter, setProviderTypeFilter] = useState(supportsExternal ? 'ALL' : 'INTERNAL');
    const [workTypeFilter, setWorkTypeFilter] = useState('ALL');
    const [minRating, setMinRating] = useState(undefined);
    const { data: providers = [], isLoading, refetch } = useQuery({
        queryKey: ['category-providers', slug, providerTypeFilter, workTypeFilter, minRating],
        queryFn: async () => {
            const params = { categorySlug: slug, onlyVerified: true };
            if (!supportsExternal)
                params.providerType = 'INTERNAL';
            else if (providerTypeFilter !== 'ALL')
                params.providerType = providerTypeFilter;
            if (workTypeFilter !== 'ALL')
                params.workType = workTypeFilter;
            if (minRating)
                params.minRating = minRating;
            const res = await listProviders(params);
            return res.data ?? [];
        },
    });
    const formatProviderRate = (p) => {
        if (p.indicativeRate?.amountPaise) {
            const rs = formatLocaleNumber(Math.round(p.indicativeRate.amountPaise / 100));
            const rawUnit = (p.indicativeRate.unit || 'mo').toLowerCase();
            return `₹${rs} / ${translateIfKnown(`rateUnit.${rawUnit}`, rawUnit)}`;
        }
        if (p.monthly_rate_paise) {
            return `₹${formatLocaleNumber(Math.round(Number(p.monthly_rate_paise) / 100))} / ${translateIfKnown('rateUnit.mo', 'mo')}`;
        }
        if (p.daily_rate_paise) {
            return `₹${formatLocaleNumber(Math.round(Number(p.daily_rate_paise) / 100))} / ${translateIfKnown('rateUnit.day', 'day')}`;
        }
        if (p.hourly_rate_paise) {
            return `₹${formatLocaleNumber(Math.round(Number(p.hourly_rate_paise) / 100))} / ${translateIfKnown('rateUnit.hr', 'hr')}`;
        }
        return t('Negotiable');
    };
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch}/>}>
      <View style={styles.innerWrap}>
        <View style={styles.heroCard}>
          <Text variant="headlineSmall" style={styles.title}>
            {categorySlug ? translateServiceCategory(String(categorySlug)) : t('PROVIDERS')}
          </Text>
          <Text variant="bodySmall" style={styles.subtitle}>
            {t('Verified providers with background & reference verification')}
          </Text>
        </View>

        <View style={styles.filterPanel}>
          <Text variant="labelMedium" style={styles.filterTitle}>
            {supportsExternal ? t('Provider Type') : t('Resident Only Service')}
          </Text>
          {supportsExternal && (
            <View style={styles.pillRow}>
              {[
              { value: 'ALL', label: t('All') },
              { value: 'EXTERNAL', label: t('External Service Provider') },
              { value: 'INTERNAL', label: t('Resident Only') },
          ].map((item) => (<TouchableOpacity key={item.value} style={[styles.sourcePill, providerTypeFilter === item.value && styles.sourcePillActive]} onPress={() => setProviderTypeFilter(item.value)}>
                  <Text style={[styles.sourcePillText, providerTypeFilter === item.value && styles.sourcePillTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>))}
            </View>
          )}

          <View style={styles.chipRow}>
            <Chip selected={workTypeFilter === 'ALL'} onPress={() => setWorkTypeFilter('ALL')} style={[styles.filterChip, workTypeFilter === 'ALL' && styles.filterChipActive]}>
              {t('All Durations')}
            </Chip>
            <Chip selected={workTypeFilter === 'TEMPORARY'} onPress={() => setWorkTypeFilter(workTypeFilter === 'TEMPORARY' ? 'ALL' : 'TEMPORARY')} style={[styles.filterChip, workTypeFilter === 'TEMPORARY' && styles.filterChipActive]}>
              {t('Temporary (Days)')}
            </Chip>
            <Chip selected={workTypeFilter === 'PERMANENT'} onPress={() => setWorkTypeFilter(workTypeFilter === 'PERMANENT' ? 'ALL' : 'PERMANENT')} style={[styles.filterChip, workTypeFilter === 'PERMANENT' && styles.filterChipActive]}>
              {t('Permanent (Months)')}
            </Chip>
            <Chip selected={minRating === 4} onPress={() => setMinRating(minRating === 4 ? undefined : 4)} icon="star" style={[styles.filterChip, minRating === 4 && styles.filterChipActive]}>
              {t('4.0+ Stars')}
            </Chip>
          </View>
        </View>

        {isLoading && <ActivityIndicator animating={true} style={{ marginTop: 24 }}/>}

        {!isLoading && providers.length === 0 && (<Card style={styles.emptyCard} mode="outlined">
            <Card.Content style={{ alignItems: 'center', paddingVertical: 36 }}>
              <MaterialCommunityIcons name="account-search-outline" size={48} color="#94A3B8"/>
              <Text variant="titleMedium" style={{ fontWeight: '700', color: '#475569', marginTop: 10 }}>
                {t('No verified providers match filters')}
              </Text>
              <Text variant="bodySmall" style={{ color: '#64748B', textAlign: 'center', marginTop: 4 }}>
                {t('Try loosening your filters or check back later as new providers get verified by the society president.')}
              </Text>
            </Card.Content>
          </Card>)}

        <View style={styles.gridWrap}>
          {providers.map((p, idx) => {
            const pId = p.id || p._id;
            const isNeighbour = (p.providerType || p.account_type) === 'INTERNAL';
            const rawTypeLabel = p.accountType || p.account_type || 'Verified';
            const typeLabel = translateIfKnown(rawTypeLabel, t(rawTypeLabel));
            const initials = String(p.name || 'SP').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
            return (<Card key={pId || idx} style={styles.card} mode="elevated" onPress={() => router.push(`/(app)/services/provider/${pId}`)}>
                <Card.Content style={{ flex: 1, justifyContent: 'space-between', gap: 12 }}>
                  <View>
                    <View style={styles.providerRow}>
                      <Avatar.Text size={50} label={initials} style={{ backgroundColor: isNeighbour ? '#15803D' : '#1E3A8A' }} color="#FFFFFF"/>
                      <View style={styles.providerInfo}>
                        <View style={styles.nameRow}>
                          <TranslatedText variant="titleMedium" style={styles.providerName}>{p.name}</TranslatedText>
                          <Chip compact icon="check-decagram" textStyle={{ fontSize: 10, fontWeight: '800', color: '#15803D' }} style={styles.verifiedChip}>
                            {t('Verified')}
                          </Chip>
                        </View>

                        {isNeighbour ? (<Text variant="labelSmall" style={styles.neighbourTag}>
                            {t('🏡 Your neighbour, Flat {{flat}}', { flat: p.flatCode || t('Resident') })}
                          </Text>) : (<Text variant="labelSmall" style={styles.externalTag}>
                            {t('👤 External Professional ({{type}})', { type: typeLabel })}
                          </Text>)}

                        <View style={styles.ratingRow}>
                          <Text style={styles.starText}>
                            {p.averageRating ? `★ ${Number(p.averageRating).toFixed(1)}` : t('New')}
                          </Text>
                          <Text variant="bodySmall" style={styles.reviewCount}>
                            ({t('{{count}} reviews', { count: p.ratingCount ?? 0 })})
                          </Text>
                          <Text variant="bodySmall" style={styles.dot}>•</Text>
                          <Text variant="labelSmall" style={styles.expText}>
                            {p.experienceYears ? t('{{years}} yrs exp', { years: p.experienceYears }) : t('Experienced')}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.rateRow}>
                      <Text variant="bodySmall" style={styles.indicativeLabel}>{t('Indicative Rate:')}</Text>
                      <Text variant="titleSmall" style={styles.rateValue}>{formatProviderRate(p)}</Text>
                    </View>

                    {p.optionsOffered && p.optionsOffered.length > 0 && (<View style={styles.optionsWrap}>
                        {p.optionsOffered.slice(0, 3).map((opt, i) => {
                            const localized = translateServiceOption(opt);
                            return (<Chip key={i} compact textStyle={{ fontSize: 11, color: '#334155' }} style={styles.optionChip}>
                                {localized !== opt ? localized : <TranslatedText style={{ fontSize: 11, color: '#334155' }}>{opt}</TranslatedText>}
                              </Chip>);
                        })}
                        {p.optionsOffered.length > 3 && (<Text variant="labelSmall" style={styles.moreOpts}>
                            {t('+{{count}} more', { count: p.optionsOffered.length - 3 })}
                          </Text>)}
                      </View>)}
                  </View>

                  <Button mode="contained" buttonColor="#1E3A8A" icon="arrow-right" contentStyle={{ flexDirection: 'row-reverse' }} onPress={() => router.push(`/(app)/services/provider/${pId}`)}>
                    {t('View Profile & Book')}
                  </Button>
                </Card.Content>
              </Card>);
        })}
        </View>
      </View>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 920, alignSelf: 'center', gap: 14 },
    heroCard: { backgroundColor: '#1E3A8A', borderRadius: 20, padding: 20 },
    title: { fontWeight: '900', color: '#FFFFFF' },
    subtitle: { color: '#BFDBFE', marginTop: 4 },
    filterPanel: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', gap: 10 },
    filterTitle: { fontWeight: '700', color: '#334155' },
    pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    sourcePill: { flex: 1, minWidth: 110, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center' },
    sourcePillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    sourcePillText: { fontSize: 13, fontWeight: '700', color: '#334155' },
    sourcePillTextActive: { color: '#FFFFFF' },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    filterChip: { backgroundColor: '#F1F5F9' },
    filterChipActive: { backgroundColor: '#DBEAFE' },
    emptyCard: { borderRadius: 16, backgroundColor: '#FFFFFF', borderColor: '#E2E8F0' },
    gridWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    card: { flexGrow: 1, flexBasis: '48%', minWidth: 250, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    providerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    providerInfo: { flex: 1 },
    nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    providerName: { fontWeight: '800', color: '#0F172A', flex: 1 },
    verifiedChip: { backgroundColor: '#DCFCE7' },
    neighbourTag: { color: '#15803D', fontWeight: '700', marginTop: 2 },
    externalTag: { color: '#1D4ED8', fontWeight: '700', marginTop: 2 },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, flexWrap: 'wrap' },
    starText: { color: '#D97706', fontWeight: '800' },
    reviewCount: { color: '#64748B', fontSize: 12 },
    dot: { color: '#94A3B8' },
    expText: { color: '#475569' },
    rateRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, backgroundColor: '#F8FAFC', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, marginTop: 12, borderWidth: 1, borderColor: '#E2E8F0' },
    indicativeLabel: { color: '#64748B', fontWeight: '600' },
    rateValue: { color: '#15803D', fontWeight: '800' },
    optionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, alignItems: 'center' },
    optionChip: { backgroundColor: '#F1F5F9' },
    moreOpts: { color: '#64748B' },
});
