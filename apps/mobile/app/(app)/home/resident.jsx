import React, { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity, Pressable, useWindowDimensions } from 'react-native';
import { Card, Text, Surface } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/store/auth';
import { getMaintenanceDues } from '../../../src/services/society-help';
import { formatLocaleNumber } from '../../../src/i18n';

export default function ResidentHomeScreen() {
    const { t } = useTranslation();
    const pathname = usePathname();
    const { width } = useWindowDimensions();
    const isTwoCol = width >= 680;
    const user = useAuthStore((s) => s.user);
    const selectedSociety = useAuthStore((s) => s.selectedSociety);
    const [unpaidDues, setUnpaidDues] = useState([]);

    useEffect(() => {
        loadHomeData();
    }, []);

    const loadHomeData = async () => {
        try {
            const duesRes = await getMaintenanceDues();
            const duesList = Array.isArray(duesRes.data) ? duesRes.data : (duesRes.data?.dues || []);
            setUnpaidDues(duesList.filter((d) => d.status !== 'PAID'));
        }
        catch {
            setUnpaidDues([]);
        }
    };

    if (pathname !== '/home/resident') {
        return null;
    }

    const societyName = selectedSociety?.name || t('Green Valley Apartments');
    const usernameLabel = user?.username || user?.fullName || t('suresh.kumar');
    const flatTag = user?.flatCode ? t('Flat {{flat}}', { flat: user.flatCode }) : t('Flat A-102');
    const totalDue = unpaidDues.reduce((sum, d) => sum + Number(d.amount || 0), 0) || 2500;

    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.topNavbar}>
          <View style={styles.topNavbarInner}>
            <View style={styles.navBrandRow}>
              <View style={styles.navLogoBox}>
                <MaterialCommunityIcons name="office-building" size={20} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.navBrandTitle}>OneSociety</Text>
                <Text style={styles.navBrandSub} numberOfLines={1}>
                  {societyName} • Smart Living
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => router.navigate('/(app)/profile')}
              style={styles.navUserPill}
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="account" size={16} color="#475569" />
              <Text style={styles.navUserText} numberOfLines={1}>
                {usernameLabel}
              </Text>
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <Surface style={styles.profileHeader} elevation={2}>
              <View style={styles.profileTopRow}>
                <View style={styles.profileInfo}>
                  <Text style={styles.societyName}>{societyName}</Text>
                  <Text variant="headlineSmall" style={styles.residentName}>
                    {usernameLabel}
                  </Text>
                  <View style={styles.flatTagRow}>
                    <View style={styles.flatChip}>
                      <Text style={styles.flatChipText}>{flatTag}</Text>
                    </View>
                    <View style={styles.verifiedChip}>
                      <MaterialCommunityIcons name="check-circle" size={14} color="#0D9488" />
                      <Text style={styles.verifiedChipText}>{t('Verified Member')}</Text>
                    </View>
                  </View>
                </View>
                <View style={styles.avatarCircle}>
                  <MaterialCommunityIcons name="account" size={28} color="#1E3A8A" />
                </View>
              </View>
            </Surface>

            {unpaidDues.length > 0 && (
              <Surface style={styles.duesAlert} elevation={1}>
                <View style={styles.duesAlertLeft}>
                  <View style={styles.duesIconBox}>
                    <MaterialCommunityIcons name="cash-fast" size={22} color="#D97706" />
                  </View>
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <Text style={styles.duesTitle}>
                      {t('Maintenance Due')}: ₹{formatLocaleNumber(totalDue)}
                    </Text>
                    <Text style={styles.duesSub}>
                      {unpaidDues.length}{' '}
                      {unpaidDues.length === 1 ? t('pending bill') : t('pending bills')} •{' '}
                      {t('Instant digital receipt')}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.pillBtn, { backgroundColor: '#D97706' }]}
                  onPress={() => router.push('/(app)/society-help/maintenance/pay')}
                >
                  <Text style={styles.pillBtnText}>{t('Pay Now')}</Text>
                </TouchableOpacity>
              </Surface>
            )}

            <Text style={styles.sectionHeader}>{t('SOCIETY HUB')}</Text>
            <Card style={[styles.featuredCard, { borderLeftColor: '#4F46E5' }]} mode="elevated">
              <Card.Content style={styles.featuredContent}>
                <View style={[styles.iconBox, { backgroundColor: '#EEF2FF' }]}>
                  <MaterialCommunityIcons name="shield-home" size={24} color="#4F46E5" />
                </View>
                <View style={styles.featuredTexts}>
                  <Text variant="titleMedium" style={styles.cardTitle}>
                    {t('Society Help')}
                  </Text>
                  <Text variant="bodySmall" style={styles.cardSub}>
                    {t('Visitor passes, maintenance ledger, bill proof & community events')}
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.pillBtn, { backgroundColor: '#4F46E5' }]}
                  onPress={() => router.navigate('/society-help')}
                >
                  <Text style={styles.pillBtnText}>{t('Open')}</Text>
                  <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF" />
                </TouchableOpacity>
              </Card.Content>
            </Card>

            <Text style={styles.sectionHeader}>{t('COMMUNITY & MARKETPLACE')}</Text>
            <View style={styles.modulesGrid}>
              <Card
                style={[styles.card, isTwoCol ? styles.cardHalf : styles.cardFull, { borderLeftColor: '#0284C7' }]}
                mode="elevated"
              >
                <Card.Content style={styles.cardBody}>
                  <View style={styles.cardHeaderRow}>
                    <View style={[styles.iconBox, { backgroundColor: '#F0F9FF' }]}>
                      <MaterialCommunityIcons name="account-wrench" size={24} color="#0284C7" />
                    </View>
                    <View style={styles.cardHeaderTexts}>
                      <Text variant="titleMedium" style={styles.cardTitle}>
                        {t('ServiceHub')}
                      </Text>
                      <Text variant="bodySmall" style={styles.cardTag}>
                        {t('Maids • Tutors • Repairs')}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardDesc}>
                    {t('Hire verified neighbours or external helpers with clear pricing.')}
                  </Text>
                </Card.Content>
                <View style={styles.cardFooterRow}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[styles.actionBtn, { backgroundColor: '#F0F9FF', borderWidth: 1, borderColor: '#BAE6FD' }]}
                    onPress={() => router.navigate('/(app)/services/my-services?from=home')}
                  >
                    <Text style={[styles.actionBtnText, { color: '#0369A1' }]}>{t('My Bookings')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={[styles.actionBtn, { backgroundColor: '#0284C7' }]}
                    onPress={() => router.navigate('/(app)/services')}
                  >
                    <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>{t('Explore')}</Text>
                  </TouchableOpacity>
                </View>
              </Card>

              <Card
                style={[styles.card, isTwoCol ? styles.cardHalf : styles.cardFull, { borderLeftColor: '#D97706' }]}
                mode="elevated"
              >
                <Card.Content style={styles.cardBody}>
                  <View style={styles.cardHeaderRow}>
                    <View style={[styles.iconBox, { backgroundColor: '#FFFBEB' }]}>
                      <MaterialCommunityIcons name="alert-circle-outline" size={24} color="#D97706" />
                    </View>
                    <View style={styles.cardHeaderTexts}>
                      <Text variant="titleMedium" style={styles.cardTitle}>
                        {t('Smart Complaints')}
                      </Text>
                      <Text variant="bodySmall" style={styles.cardTag}>
                        {t('Lifts • Water • Lights')}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardDesc}>
                    {t('Report common-area issues with photos and track repair progress.')}
                  </Text>
                </Card.Content>
                <View style={styles.cardFooterRow}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[styles.actionBtn, { backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' }]}
                    onPress={() => router.navigate('/(app)/complaints/new?from=home')}
                  >
                    <Text style={[styles.actionBtnText, { color: '#B45309' }]}>{t('Report')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={[styles.actionBtn, { backgroundColor: '#D97706' }]}
                    onPress={() => router.navigate('/(app)/complaints')}
                  >
                    <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>{t('View Feed')}</Text>
                  </TouchableOpacity>
                </View>
              </Card>

              <Card
                style={[styles.card, isTwoCol ? styles.cardHalf : styles.cardFull, { borderLeftColor: '#16A34A' }]}
                mode="elevated"
              >
                <Card.Content style={styles.cardBody}>
                  <View style={styles.cardHeaderRow}>
                    <View style={[styles.iconBox, { backgroundColor: '#F0FDF4' }]}>
                      <MaterialCommunityIcons name="swap-horizontal-bold" size={24} color="#16A34A" />
                    </View>
                    <View style={styles.cardHeaderTexts}>
                      <Text variant="titleMedium" style={styles.cardTitle}>
                        {t('Share & Rent')}
                      </Text>
                      <Text variant="bodySmall" style={styles.cardTag}>
                        {t('Tools • Appliances')}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardDesc}>
                    {t('Borrow and lend items from neighbours with deposit protection.')}
                  </Text>
                </Card.Content>
                <View style={styles.cardFooterRow}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[styles.actionBtn, { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0' }]}
                    onPress={() => router.navigate('/(app)/rentals/requests?from=home')}
                  >
                    <Text style={[styles.actionBtnText, { color: '#15803D' }]}>{t('Wanted')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={[styles.actionBtn, { backgroundColor: '#16A34A' }]}
                    onPress={() => router.navigate('/(app)/rentals')}
                  >
                    <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>{t('Browse')}</Text>
                  </TouchableOpacity>
                </View>
              </Card>

              <Card
                style={[styles.card, isTwoCol ? styles.cardHalf : styles.cardFull, { borderLeftColor: '#2563EB' }]}
                mode="elevated"
              >
                <Card.Content style={styles.cardBody}>
                  <View style={styles.cardHeaderRow}>
                    <View style={[styles.iconBox, { backgroundColor: '#EFF6FF' }]}>
                      <MaterialCommunityIcons name="cart-outline" size={24} color="#2563EB" />
                    </View>
                    <View style={styles.cardHeaderTexts}>
                      <Text variant="titleMedium" style={styles.cardTitle}>
                        {t('Group Buying')}
                      </Text>
                      <Text variant="bodySmall" style={styles.cardTag}>
                        {t('Bulk Orders • Discounts')}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardDesc}>
                    {t('Pool grocery orders with neighbours to unlock wholesale prices.')}
                  </Text>
                </Card.Content>
                <View style={styles.cardFooterRow}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={[styles.actionBtn, { backgroundColor: '#2563EB' }]}
                    onPress={() => router.navigate('/(app)/group-orders')}
                  >
                    <MaterialCommunityIcons name="cart-outline" size={16} color="#FFFFFF" />
                    <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>{t('Browse Bulk Orders')}</Text>
                  </TouchableOpacity>
                </View>
              </Card>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F4F6FA' },
    topNavbar: {
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
        paddingHorizontal: 18,
        paddingVertical: 11,
    },
    topNavbarInner: {
        width: '100%',
        maxWidth: 1080,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    navBrandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
        minWidth: 0,
    },
    navLogoBox: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#1E3A8A',
        alignItems: 'center',
        justifyContent: 'center',
    },
    navBrandTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#0F172A',
        letterSpacing: -0.2,
    },
    navBrandSub: {
        fontSize: 11.5,
        color: '#64748B',
    },
    navUserPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        maxWidth: 180,
    },
    navUserText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#334155',
    },
    scroll: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 32 },
    innerWrap: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 16 },
    profileHeader: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 22,
    },
    profileTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    profileInfo: { flex: 1, paddingRight: 10 },
    societyName: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#93C5FD',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    residentName: { fontWeight: '900', color: '#FFFFFF', marginTop: 3 },
    flatTagRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
    flatChip: {
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 5,
    },
    flatChipText: { fontSize: 11.5, color: '#FFFFFF', fontWeight: '700' },
    verifiedChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#ECFDF5',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 5,
    },
    verifiedChipText: { fontSize: 11.5, color: '#065F46', fontWeight: '700' },
    avatarCircle: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    duesAlert: {
        backgroundColor: '#FFFBEB',
        borderRadius: 16,
        padding: 14,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#FDE68A',
        gap: 10,
    },
    duesAlertLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    duesIconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#FEF3C7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    duesTitle: { fontSize: 14, fontWeight: '800', color: '#92400E' },
    duesSub: { fontSize: 12, color: '#B45309', marginTop: 2 },
    sectionHeader: {
        fontSize: 11,
        fontWeight: '800',
        color: '#94A3B8',
        letterSpacing: 0.9,
        marginTop: 4,
        marginBottom: -4,
    },
    featuredCard: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
    },
    featuredContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        flexWrap: 'wrap',
    },
    featuredTexts: { flex: 1, minWidth: 180 },
    modulesGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 16,
    },
    card: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
    },
    cardHalf: {
        width: '48.8%',
    },
    cardFull: {
        width: '100%',
    },
    cardBody: { flex: 1, paddingBottom: 12 },
    cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
    iconBox: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    cardHeaderTexts: { flex: 1 },
    cardTitle: { fontWeight: '800', color: '#0F172A' },
    cardTag: { color: '#64748B', fontWeight: '600', marginTop: 1 },
    cardSub: { color: '#64748B', marginTop: 2 },
    cardDesc: { fontSize: 13, color: '#475569', lineHeight: 19 },
    cardFooterRow: {
        flexDirection: 'row',
        gap: 10,
        paddingHorizontal: 16,
        paddingBottom: 16,
        paddingTop: 4,
    },
    actionBtn: {
        flex: 1,
        height: 40,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    actionBtnText: { fontSize: 13, fontWeight: '700' },
    pillBtn: {
        height: 38,
        paddingHorizontal: 18,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    pillBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
