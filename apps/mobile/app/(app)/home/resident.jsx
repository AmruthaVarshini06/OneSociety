import React, { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity } from 'react-native';
import { Card, Text, Surface, Chip, Avatar } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/store/auth';
import { getMaintenanceDues } from '../../../src/services/society-help';
import { formatLocaleNumber, setAppLanguage } from '../../../src/i18n';
import SpeakButton from '../../../src/components/SpeakButton';
import OnboardingModal, { hasCompletedOnboarding } from '../../../src/components/OnboardingModal';
import TranslatedText from '../../../src/components/TranslatedText';
import { stopSpeaking } from '../../../src/utils/voice';

export default function ResidentHomeScreen() {
    const { t, i18n } = useTranslation();
    const pathname = usePathname();
    const user = useAuthStore((s) => s.user);
    const [unpaidDues, setUnpaidDues] = useState([]);
    const [onboardingVisible, setOnboardingVisible] = useState(false);

    useEffect(() => {
        loadHomeData();
    }, []);

    useEffect(() => {
        let active = true;
        hasCompletedOnboarding(user?.userId).then((done) => {
            if (active && !done) {
                setOnboardingVisible(true);
            }
        });
        return () => {
            active = false;
        };
    }, [user?.userId]);

    const loadHomeData = async () => {
        try {
            const duesRes = await getMaintenanceDues();
            const duesList = Array.isArray(duesRes.data) ? duesRes.data : (duesRes.data?.dues || []);
            setUnpaidDues(duesList.filter((d) => d.status !== 'PAID'));
        }
        catch {
        }
    };

    if (pathname !== '/home/resident') {
        return null;
    }

    const rawName = user?.fullName || user?.username || t('Suresh Kumar');
    const displayName = rawName
        .replace(/[._]+/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    const flatTag = user?.flatCode ? t('Flat {{flat}}', { flat: user.flatCode }) : t('Flat A-102 • Block A');
    const totalDue = unpaidDues.reduce((sum, d) => sum + Number(d.amount || 0), 0);
    const currentLang = (i18n.language || 'en').split('-')[0];
    const homeVoiceSummary = unpaidDues.length > 0
        ? `${displayName}. ${flatTag}. ${t('Maintenance Due')}: ₹${formatLocaleNumber(totalDue)}. ${unpaidDues.length} ${unpaidDues.length === 1 ? t('pending bill') : t('pending bills')}.`
        : `${displayName}. ${flatTag}. ${t('Society Help')}: ${t('Visitor passes, maintenance ledger, bill proof & community events')}.`;

    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.profileHeader}>
              <View style={styles.profileTopRow}>
                <View style={styles.profileInfo}>
                  <Text style={styles.societyName}>{t('GREEN VALLEY APARTMENTS • RESIDENT PORTAL')}</Text>
                  <TranslatedText style={styles.residentName}>{displayName}</TranslatedText>
                  <View style={styles.flatTagRow}>
                    <View style={styles.flatPill}>
                      <MaterialCommunityIcons name="home-outline" size={14} color="#DBEAFE" />
                      <Text style={styles.flatPillText}>{flatTag}</Text>
                    </View>
                    <View style={styles.verifiedPill}>
                      <MaterialCommunityIcons name="shield-check" size={14} color="#15803D" />
                      <Text style={styles.verifiedPillText}>{t('Verified Member')}</Text>
                    </View>
                  </View>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t('My Profile')}
                  style={styles.avatarBtn}
                  activeOpacity={0.85}
                  onPress={() => router.push('/(app)/profile')}
                >
                  <MaterialCommunityIcons name="account" size={26} color="#1E3A8A" />
                </TouchableOpacity>
              </View>

              <View style={styles.accessToolbar}>
                <View style={styles.langSwitchGroup}>
                  {[
                    { code: 'en', label: 'EN' },
                    { code: 'te', label: 'తెలుగు' },
                    { code: 'hi', label: 'हिन्दी' },
                  ].map((item) => {
                    const active = currentLang === item.code;
                    return (
                      <TouchableOpacity
                        key={item.code}
                        accessibilityRole="button"
                        accessibilityLabel={item.label}
                        onPress={() => {
                          stopSpeaking();
                          setAppLanguage(item.code);
                        }}
                        style={[styles.langChip, active && styles.langChipActive]}
                      >
                        <Text style={[styles.langChipText, active && styles.langChipTextActive]}>
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.accessActionsGroup}>
                  <SpeakButton text={homeVoiceSummary} label={t('Listen')} variant="dark" compact />
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('Replay Guide')}
                    onPress={() => setOnboardingVisible(true)}
                    style={styles.guideBtn}
                  >
                    <MaterialCommunityIcons name="help-circle-outline" size={17} color="#FFFFFF" />
                    <Text style={styles.guideBtnText}>{t('Replay Guide')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {unpaidDues.length > 0 && (
              <Surface style={styles.duesAlert} elevation={1}>
                <View style={styles.duesAlertLeft}>
                  <View style={styles.duesIconBox}>
                    <MaterialCommunityIcons name="cash-fast" size={22} color="#D97706"/>
                  </View>
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <Text style={styles.duesTitle}>{t('Maintenance Due')}: ₹{formatLocaleNumber(totalDue)}</Text>
                    <Text style={styles.duesSub}>
                      {unpaidDues.length} {unpaidDues.length === 1 ? t('pending bill') : t('pending bills')} • {t('Instant digital receipt')}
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
                  <MaterialCommunityIcons name="shield-home" size={24} color="#4F46E5"/>
                </View>
                <View style={styles.featuredTexts}>
                  <Text variant="titleMedium" style={styles.cardTitle}>{t('Society Help')}</Text>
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
                  <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF"/>
                </TouchableOpacity>
              </Card.Content>
            </Card>

            <Text style={styles.sectionHeader}>{t('COMMUNITY & MARKETPLACE')}</Text>
            <View style={styles.modulesGrid}>
              <Card style={[styles.card, { borderLeftColor: '#0284C7' }]} mode="elevated">
                <Card.Content style={styles.cardBody}>
                  <View style={styles.cardHeaderRow}>
                    <View style={[styles.iconBox, { backgroundColor: '#F0F9FF' }]}>
                      <MaterialCommunityIcons name="account-wrench" size={24} color="#0284C7"/>
                    </View>
                    <View style={styles.cardHeaderTexts}>
                      <Text variant="titleMedium" style={styles.cardTitle}>{t('ServiceHub')}</Text>
                      <Text variant="bodySmall" style={styles.cardTag}>{t('Maids • Tutors • Repairs')}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardDesc}>{t('Hire verified neighbours or external helpers with clear pricing.')}</Text>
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

              <Card style={[styles.card, { borderLeftColor: '#D97706' }]} mode="elevated">
                <Card.Content style={styles.cardBody}>
                  <View style={styles.cardHeaderRow}>
                    <View style={[styles.iconBox, { backgroundColor: '#FFFBEB' }]}>
                      <MaterialCommunityIcons name="alert-circle-outline" size={24} color="#D97706"/>
                    </View>
                    <View style={styles.cardHeaderTexts}>
                      <Text variant="titleMedium" style={styles.cardTitle}>{t('Smart Complaints')}</Text>
                      <Text variant="bodySmall" style={styles.cardTag}>{t('Lifts • Water • Lights')}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardDesc}>{t('Report common-area issues with photos and track repair progress.')}</Text>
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

              <Card style={[styles.card, { borderLeftColor: '#16A34A' }]} mode="elevated">
                <Card.Content style={styles.cardBody}>
                  <View style={styles.cardHeaderRow}>
                    <View style={[styles.iconBox, { backgroundColor: '#F0FDF4' }]}>
                      <MaterialCommunityIcons name="swap-horizontal-bold" size={24} color="#16A34A"/>
                    </View>
                    <View style={styles.cardHeaderTexts}>
                      <Text variant="titleMedium" style={styles.cardTitle}>{t('Share & Rent')}</Text>
                      <Text variant="bodySmall" style={styles.cardTag}>{t('Tools • Appliances')}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardDesc}>{t('Borrow and lend items from neighbours with deposit protection.')}</Text>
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

              <Card style={[styles.card, { borderLeftColor: '#2563EB' }]} mode="elevated">
                <Card.Content style={styles.cardBody}>
                  <View style={styles.cardHeaderRow}>
                    <View style={[styles.iconBox, { backgroundColor: '#EFF6FF' }]}>
                      <MaterialCommunityIcons name="cart-outline" size={24} color="#2563EB"/>
                    </View>
                    <View style={styles.cardHeaderTexts}>
                      <Text variant="titleMedium" style={styles.cardTitle}>{t('Group Buying')}</Text>
                      <Text variant="bodySmall" style={styles.cardTag}>{t('Bulk Orders • Discounts')}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardDesc}>{t('Pool grocery orders with neighbours to unlock wholesale prices.')}</Text>
                </Card.Content>
                <View style={styles.cardFooterRow}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={[styles.actionBtn, { backgroundColor: '#2563EB' }]}
                    onPress={() => router.navigate('/(app)/group-orders')}
                  >
                    <MaterialCommunityIcons name="cart-outline" size={16} color="#FFFFFF"/>
                    <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>{t('Browse Bulk Orders')}</Text>
                  </TouchableOpacity>
                </View>
              </Card>
            </View>
          </View>
        </ScrollView>
        <OnboardingModal
          visible={onboardingVisible}
          onClose={() => setOnboardingVisible(false)}
          userId={user?.userId}
        />
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { flexGrow: 1, padding: 16, paddingBottom: 32 },
    innerWrap: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 14 },
    profileHeader: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 14,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 12,
        elevation: 4,
    },
    profileTopRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    profileInfo: { flex: 1 },
    societyName: {
        fontSize: 11,
        fontWeight: '800',
        color: '#93C5FD',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    residentName: { fontSize: 24, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    flatTagRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
    flatPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    flatPillText: { fontSize: 12, color: '#FFFFFF', fontWeight: '700' },
    verifiedPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#DCFCE7',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    verifiedPillText: { fontSize: 12, color: '#15803D', fontWeight: '800' },
    avatarBtn: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroQuickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    heroTile: {
        flex: 1,
        minWidth: 145,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: 'rgba(255,255,255,0.13)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    heroTileLabel: { fontSize: 11, fontWeight: '600', color: '#BFDBFE' },
    heroTileValue: { fontSize: 14, fontWeight: '800', color: '#FFFFFF', marginTop: 1 },
    duesAlert: {
        backgroundColor: '#FFFBEB',
        borderRadius: 16,
        padding: 14,
        flexDirection: 'row',
        flexWrap: 'wrap',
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
        color: '#64748B',
        letterSpacing: 0.8,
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
    modulesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
    card: {
        flexGrow: 1,
        flexBasis: '48%',
        minWidth: 260,
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
    },
    cardBody: { flex: 1, paddingBottom: 10 },
    cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
    iconBox: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    cardHeaderTexts: { flex: 1 },
    cardTitle: { fontWeight: '800', color: '#0F172A' },
    cardTag: { color: '#64748B', fontWeight: '600', marginTop: 1 },
    cardSub: { color: '#475569', marginTop: 2 },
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
        minHeight: 44,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    actionBtnText: { fontSize: 13, fontWeight: '700' },
    pillBtn: {
        minHeight: 44,
        paddingHorizontal: 16,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    pillBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
    accessToolbar: {
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.16)',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    langSwitchGroup: {
        flexDirection: 'row',
        gap: 6,
        flexWrap: 'wrap',
    },
    langChip: {
        minHeight: 44,
        paddingHorizontal: 12,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    langChipActive: {
        backgroundColor: '#FFFFFF',
        borderColor: '#FFFFFF',
    },
    langChipText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    langChipTextActive: {
        color: '#1E3A8A',
    },
    accessActionsGroup: {
        flexDirection: 'row',
        gap: 8,
        flexWrap: 'wrap',
        alignItems: 'center',
    },
    guideBtn: {
        minHeight: 44,
        paddingHorizontal: 12,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.35)',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    guideBtnText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#FFFFFF',
    },
});
