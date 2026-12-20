import React from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { Text, Button, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { getSupplier } from '../../../src/services/suppliers';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';
import { formatLocaleDate } from '../../../src/i18n';

const STATUS_META = {
    PENDING_REVIEW: { label: 'Pending Review', bg: '#FEF3C7', text: '#B45309', icon: 'clock-outline' },
    GST_VERIFIED: { label: 'GST Verified', bg: '#DBEAFE', text: '#1D4ED8', icon: 'shield-check-outline' },
    APPROVED: { label: 'Approved', bg: '#DCFCE7', text: '#15803D', icon: 'check-decagram' },
    REJECTED: { label: 'Rejected', bg: '#FEE2E2', text: '#B91C1C', icon: 'close-circle-outline' },
};

export default function SupplierDetailScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();

    const { data, isLoading, isError, refetch } = useQuery({
        queryKey: ['supplier', id],
        queryFn: () => getSupplier(id),
        enabled: !!id,
    });

    if (isLoading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#1D4ED8" />
                <Text style={styles.loadingText}>{t('Loading supplier…')}</Text>
            </View>
        );
    }

    if (isError || !data) {
        return (
            <View style={styles.center}>
                <View style={styles.errorCard}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={32} color="#DC2626" />
                    <Text style={styles.errorText}>{t('Failed to load supplier.')}</Text>
                    <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
                        <Text style={styles.retryBtnText}>{t('Retry')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    const { supplier } = data;
    const statusMeta = STATUS_META[supplier.verificationStatus] ?? {
        label: supplier.verificationStatus,
        bg: '#F1F5F9',
        text: '#475569',
        icon: 'information-outline',
    };

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.scroll}>
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroIconBox}>
                                <MaterialCommunityIcons name="storefront-outline" size={26} color="#FFFFFF" />
                            </View>
                            <View style={styles.heroTextCol}>
                                <Text style={styles.heroEyebrow}>{t('BULK ORDERS • SUPPLIER PROFILE')}</Text>
                                <TranslatedText style={styles.heroTitle}>{supplier.businessName}</TranslatedText>
                                <Text style={styles.heroSub}>
                                    <TranslatedText>{supplier.contactName}</TranslatedText> • {supplier.contactPhone}
                                </Text>
                            </View>
                            <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
                                <MaterialCommunityIcons name={statusMeta.icon} size={14} color={statusMeta.text} />
                                <Text style={[styles.statusBadgeText, { color: statusMeta.text }]}>
                                    {t(statusMeta.label)}
                                </Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <MaterialCommunityIcons name="domain" size={19} color="#1D4ED8" />
                            <Text style={styles.sectionTitle}>{t('Business Details')}</Text>
                        </View>

                        <View style={styles.detailsGrid}>
                            <View style={styles.detailTile}>
                                <Text style={styles.detailLabel}>{t('Business Name')}</Text>
                                <TranslatedText style={styles.detailValue}>{supplier.businessName}</TranslatedText>
                            </View>
                            <View style={styles.detailTile}>
                                <Text style={styles.detailLabel}>{t('Contact Person')}</Text>
                                <TranslatedText style={styles.detailValue}>{supplier.contactName}</TranslatedText>
                            </View>
                            <View style={styles.detailTile}>
                                <Text style={styles.detailLabel}>{t('Phone')}</Text>
                                <Text style={styles.detailValue}>{supplier.contactPhone}</Text>
                            </View>
                            {supplier.userId?.username ? (
                                <View style={styles.detailTile}>
                                    <Text style={styles.detailLabel}>{t('Login Username')}</Text>
                                    <Text style={styles.detailValue}>{supplier.userId.username}</Text>
                                </View>
                            ) : null}
                            {supplier.createdAt ? (
                                <View style={styles.detailTile}>
                                    <Text style={styles.detailLabel}>{t('Onboarded On')}</Text>
                                    <Text style={styles.detailValue}>
                                        {formatLocaleDate(supplier.createdAt, {
                                            day: 'numeric',
                                            month: 'short',
                                            year: 'numeric',
                                        })}
                                    </Text>
                                </View>
                            ) : null}
                            <View style={styles.detailTile}>
                                <Text style={styles.detailLabel}>{t('GST Number')}</Text>
                                <View style={styles.gstRow}>
                                    <Text style={styles.detailValue}>
                                        {supplier.gstNumber || t('Not provided')}
                                    </Text>
                                    {supplier.gstNumber ? (
                                        <View
                                            style={[
                                                styles.gstTag,
                                                { backgroundColor: supplier.gstVerified ? '#DCFCE7' : '#FEF3C7' },
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.gstTagText,
                                                    { color: supplier.gstVerified ? '#15803D' : '#B45309' },
                                                ]}
                                            >
                                                {supplier.gstVerified ? t('Verified') : t('Unverified')}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                            </View>
                        </View>
                    </View>

                    {supplier.idDocumentUrl ? (
                        <View style={styles.card}>
                            <View style={styles.cardHeader}>
                                <MaterialCommunityIcons name="file-certificate-outline" size={19} color="#1D4ED8" />
                                <Text style={styles.sectionTitle}>{t('ID Document')}</Text>
                            </View>
                            <Text style={styles.docNote}>
                                {t('Document on file. Access is audit-logged.')}
                            </Text>
                            <Button
                                mode="outlined"
                                icon="file-eye-outline"
                                style={{ marginTop: 10, alignSelf: 'flex-start', borderRadius: 10 }}
                                onPress={() =>
                                    Alert.alert(t('Document'), t('Signed URL viewer — coming in P4 (Uploads).'))
                                }
                            >
                                {t('View Document')}
                            </Button>
                        </View>
                    ) : null}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9', padding: 24 },
    loadingText: { marginTop: 12, color: '#64748B', fontWeight: '600' },
    errorCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    errorText: { color: '#DC2626', fontWeight: '700', fontSize: 15 },
    retryBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 18, paddingVertical: 9, borderRadius: 10 },
    retryBtnText: { color: '#FFFFFF', fontWeight: '800' },

    heroCard: {
        backgroundColor: '#1D4ED8',
        borderRadius: 18,
        padding: 20,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 },
    heroIconBox: {
        width: 48,
        height: 48,
        borderRadius: 13,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTextCol: { flex: 1, minWidth: 200 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 1 },
    heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 3 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 3, fontWeight: '600' },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 9,
    },
    statusBadgeText: { fontSize: 12, fontWeight: '800' },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    detailTile: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 240,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 13,
        gap: 4,
    },
    detailLabel: { fontSize: 11, fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: 0.4 },
    detailValue: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    gstRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    gstTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
    gstTagText: { fontSize: 11, fontWeight: '800' },
    docNote: { fontSize: 13, color: '#64748B' },
});
