import React, { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity } from 'react-native';
import { Card, Text, Surface, Chip, Avatar } from 'react-native-paper';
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
    const user = useAuthStore((s) => s.user);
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
        }
    };

    if (pathname !== '/home/resident') {
        return null;
    }

    const displayName = user?.fullName || user?.username || t('Suresh Kumar');
    const flatTag = user?.flatCode ? t('Flat {{flat}}', { flat: user.flatCode }) : t('Flat A-102 • Block A');
    const totalDue = unpaidDues.reduce((sum, d) => sum + Number(d.amount || 0), 0) || 2500;

    const quickActions = [
        { label: t('Society Help'), icon: 'shield-home', color: '#4F46E5', bg: '#EEF2FF', route: '/society-help' },
        { label: t('Find Helper'), icon: 'account-wrench', color: '#0284C7', bg: '#F0F9FF', route: '/(app)/services' },
        { label: t('Report Issue'), icon: 'alert-circle-outline', color: '#D97706', bg: '#FFFBEB', route: '/(app)/complaints/new?from=home' },
        { label: t('My Bookings'), icon: 'calendar-check', color: '#0F766E', bg: '#F0FDFA', route: '/(app)/services/my-services?from=home' },
    ];

    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <Surface style={styles.profileHeader} elevation={2}>
              <View style={styles.profileTopRow}>
                <View style={styles.profileInfo}>
                  <Text style={styles.societyName}>{t('Green Valley Apartments')}</Text>
                  <Text variant="headlineSmall" style={styles.residentName}>
                    {displayName}
                  </Text>
                  <View style={styles.flatTagRow}>
                    <Chip icon="home" style={styles.flatChip} textStyle={styles.flatChipText}>
                      {flatTag}
                    </Chip>
                    <Chip icon="shield-check" style={styles.verifiedChip} textStyle={styles.verifiedChipText}>
                      {t('Verified Member')}
                    </Chip>
                  </View>
                </View>
                <Avatar.Icon size={52} icon="account" style={styles.avatarIcon} color="#1E3A8A"/>
              </View>
            </Surface>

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

            <Text style={styles.sectionHeader}>{t('QUICK ACCESS')}</Text>
            <View style={styles.quickGrid}>
              {quickActions.map((item) => (
                <TouchableOpacity
                  key={item.label}
                  style={styles.quickTile}
                  activeOpacity={0.75}
                  onPress={() => router.navigate(item.route)}
                >
                  <View style={[styles.quickIconBox, { backgroundColor: item.bg }]}>
                    <MaterialCommunityIcons name={item.icon} size={22} color={item.color}/>
                  </View>
                  <Text style={styles.quickLabel} numberOfLines={1}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.sectionHeader}>{t('SOCIETY HUB')}</Text>
            <Card style={[styles.featuredCard, { borderLeftColor: '#4F46E5' }]} mode="elevated">
              <Card.Content style={styles.featuredContent}>
                <View style={[styles.iconBox, { backgroundColor: '#EEF2FF' }]}>
                  <MaterialCommunityIcons name="shield-home" size={24} color="#4F46E5"/>
                </View>
                <View style={styles.featuredTexts}>
                  <Text variant="titleMedium" style={styles.cardTitle}>{t('Society Help')}</Text>
                  <Text variant="bodySmall" style={styles.cardSub}>
                    {t('Gate QR passes, visitor invites, maintenance ledger & events')}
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
    },
    profileTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    profileInfo: { flex: 1, paddingRight: 8 },
    societyName: {
        fontSize: 12,
        fontWeight: '700',
        color: '#93C5FD',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    residentName: { fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    flatTagRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
    flatChip: { backgroundColor: 'rgba(255,255,255,0.16)', height: 28 },
    flatChipText: { fontSize: 11, color: '#FFFFFF', fontWeight: '700' },
    verifiedChip: { backgroundColor: '#DCFCE7', height: 28 },
    verifiedChipText: { fontSize: 11, color: '#15803D', fontWeight: '700' },
    avatarIcon: { backgroundColor: '#FFFFFF' },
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
        color: '#64748B',
        letterSpacing: 0.8,
        marginTop: 4,
        marginBottom: -4,
    },
    quickGrid: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    quickTile: {
        flex: 1,
        minWidth: 130,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 10,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    quickIconBox: {
        width: 42,
        height: 42,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    quickLabel: { fontSize: 12, fontWeight: '700', color: '#1E293B', textAlign: 'center' },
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
        minWidth: 290,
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
        paddingHorizontal: 16,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    pillBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
