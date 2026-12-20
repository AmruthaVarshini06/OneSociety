import React from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity, RefreshControl } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/store/auth';
import { getMyProfile } from '../../../src/services/suppliers';
import { listGroupOrders } from '../../../src/services/group-orders';
import TranslatedText from '../../../src/components/TranslatedText';

export default function SupplierHomeScreen() {
    const { t } = useTranslation();
    const user = useAuthStore((s) => s.user);

    const { data: profileData, refetch: refetchProfile, isFetching: fetchingProfile } = useQuery({
        queryKey: ['supplier-me'],
        queryFn: () => getMyProfile(),
    });

    const { data: ordersData, refetch: refetchOrders, isFetching: fetchingOrders } = useQuery({
        queryKey: ['group-orders'],
        queryFn: () => listGroupOrders(),
    });

    const supplier = profileData?.supplier;
    const orders = ordersData?.orders ?? [];
    const offersOpenCount = orders.filter((o) => o.status === 'OFFERS_OPEN').length;
    const dispatchCount = orders.filter((o) => o.status === 'DELIVERY_PENDING').length;

    const businessName =
        supplier?.businessName || user?.fullName || user?.username || t('Wholesale Supplier');
    const contactLine = supplier
        ? `${supplier.contactName || ''} • ${supplier.contactPhone || ''}`
        : t('Green Valley Bulk Purchasing Partner');

    const handleRefresh = () => {
        refetchProfile();
        refetchOrders();
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={
                    <RefreshControl
                        refreshing={fetchingProfile || fetchingOrders}
                        onRefresh={handleRefresh}
                        colors={['#1D4ED8']}
                    />
                }
            >
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroIconBox}>
                                <MaterialCommunityIcons name="storefront-outline" size={26} color="#FFFFFF" />
                            </View>
                            <View style={styles.heroTextCol}>
                                <Text style={styles.heroEyebrow}>
                                    {t('supplier.badge', 'VERIFIED SUPPLIER PORTAL')}
                                </Text>
                                <TranslatedText style={styles.heroTitle}>{businessName}</TranslatedText>
                                <Text style={styles.heroSub}>
                                    {supplier ? (<><TranslatedText style={styles.heroSub}>{supplier.contactName || ''}</TranslatedText> • {supplier.contactPhone || ''}</>) : contactLine}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.refreshBtn}
                                activeOpacity={0.8}
                                onPress={handleRefresh}
                            >
                                <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiValue}>{offersOpenCount}</Text>
                                <Text style={styles.kpiLabel}>{t('Open for Quotes')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiValue}>{dispatchCount}</Text>
                                <Text style={styles.kpiLabel}>{t('Ready to Dispatch')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiValue}>
                                    {supplier?.gstVerified ? t('Verified') : t('Active')}
                                </Text>
                                <Text style={styles.kpiLabel}>{t('Partner Status')}</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionTitle}>{t('SUPPLIER WORKSPACE')}</Text>
                        <Text style={styles.sectionHint}>{t('Manage quotes, dispatches & GST profile')}</Text>
                    </View>

                    <View style={styles.cardsGrid}>
                        <TouchableOpacity
                            style={styles.actionCard}
                            activeOpacity={0.88}
                            onPress={() => router.push('/(app)/group-orders')}
                        >
                            <View style={styles.cardTopRow}>
                                <View style={[styles.iconBox, { backgroundColor: '#DBEAFE' }]}>
                                    <MaterialCommunityIcons name="cart-outline" size={24} color="#1D4ED8" />
                                </View>
                                <View style={styles.tagPill}>
                                    <Text style={styles.tagText}>{t('BULK DEALS')}</Text>
                                </View>
                            </View>

                            <Text style={styles.cardTitle}>
                                {t('supplier.group_orders_title', 'Society Group Orders')}
                            </Text>
                            <Text style={styles.cardSub}>
                                {t('supplier.group_orders_sub', 'Submit Quotes & Fulfill Demand')}
                            </Text>
                            <Text style={styles.cardDesc}>
                                {t(
                                    'supplier.group_orders_desc',
                                    'Review pooled resident demand, submit tiered wholesale quotes, and dispatch confirmed bulk orders.'
                                )}
                            </Text>

                            <View style={styles.primaryFooterBtn}>
                                <MaterialCommunityIcons name="cart-arrow-right" size={17} color="#FFFFFF" />
                                <Text style={styles.primaryFooterText}>
                                    {t('supplier.browse_orders', 'Browse Open Orders')}
                                </Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.actionCard}
                            activeOpacity={0.88}
                            onPress={() => router.push('/(app)/suppliers/profile')}
                        >
                            <View style={styles.cardTopRow}>
                                <View style={[styles.iconBox, { backgroundColor: '#DCFCE7' }]}>
                                    <MaterialCommunityIcons
                                        name="badge-account-horizontal-outline"
                                        size={24}
                                        color="#15803D"
                                    />
                                </View>
                                <View style={[styles.tagPill, { backgroundColor: '#F0FDF4' }]}>
                                    <Text style={[styles.tagText, { color: '#15803D' }]}>{t('COMPLIANCE')}</Text>
                                </View>
                            </View>

                            <Text style={styles.cardTitle}>
                                {t('Business & GST Details')}
                            </Text>
                            <Text style={styles.cardSub}>
                                {t('GST Credentials & Contact Info')}
                            </Text>
                            <Text style={styles.cardDesc}>
                                {t(
                                    'supplier.compliance_desc',
                                    'Keep your business details, GSTIN registration, and contact information up to date for society orders.'
                                )}
                            </Text>

                            <View style={styles.secondaryFooterBtn}>
                                <MaterialCommunityIcons name="account-box-outline" size={17} color="#1D4ED8" />
                                <Text style={styles.secondaryFooterText}>
                                    {t('Manage Business & GST')}
                                </Text>
                            </View>
                        </TouchableOpacity>
                    </View>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    topHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
    },
    backBtn: {
        padding: 4,
    },
    topHeaderTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: '#0F172A',
    },
    scroll: { flexGrow: 1, padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1D4ED8',
        borderRadius: 18,
        padding: 20,
        gap: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    heroIconBox: {
        width: 48,
        height: 48,
        borderRadius: 13,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTextCol: { flex: 1 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1 },
    heroTitle: { fontSize: 23, fontWeight: '900', color: '#FFFFFF', marginTop: 3 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 3, fontWeight: '600' },
    refreshBtn: {
        width: 38,
        height: 38,
        borderRadius: 11,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flexGrow: 1,
        flexBasis: 140,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 11,
        paddingHorizontal: 14,
    },
    kpiValue: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    kpiLabel: { fontSize: 12, color: '#DBEAFE', fontWeight: '600', marginTop: 2 },

    sectionHeaderRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        gap: 6,
        paddingHorizontal: 2,
        marginTop: 2,
    },
    sectionTitle: { fontSize: 12, fontWeight: '800', color: '#64748B', letterSpacing: 0.8 },
    sectionHint: { fontSize: 12, fontWeight: '600', color: '#64748B' },

    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    actionCard: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 300,
        minWidth: 260,
        maxWidth: '100%',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 2,
    },
    cardTopRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        marginBottom: 6,
    },
    iconBox: { width: 46, height: 46, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
    tagPill: { backgroundColor: '#EFF6FF', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 },
    tagText: { fontSize: 10, fontWeight: '800', color: '#1D4ED8', letterSpacing: 0.5 },
    cardTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    cardSub: { fontSize: 12, fontWeight: '700', color: '#64748B' },
    cardDesc: { fontSize: 13, color: '#475569', lineHeight: 19, marginTop: 2, flex: 1 },

    primaryFooterBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#1D4ED8',
        borderRadius: 11,
        paddingVertical: 11,
        marginTop: 12,
    },
    primaryFooterText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
    secondaryFooterBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 11,
        paddingVertical: 11,
        marginTop: 12,
    },
    secondaryFooterText: { color: '#1D4ED8', fontSize: 13, fontWeight: '800' },
});
