import React from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

export default function PresidentAdminDashboardScreen() {
    const { t } = useTranslation();
    const router = useRouter();

    const cards = [
        {
            key: 'add',
            eyebrow: t('ONBOARDING'),
            title: t('Add Service Provider'),
            desc: t('Register a new external Maid, Tutor, Plumber, Electrician, or maintenance worker and issue login credentials.'),
            btnLabel: t('Add Provider'),
            icon: 'account-plus-outline',
            btnIcon: 'plus-circle-outline',
            accent: '#1E3A8A',
            iconBg: '#EFF6FF',
            route: '/(app)/services/admin/create-provider',
        },
        {
            key: 'delete',
            eyebrow: t('REMOVE ACCOUNT'),
            title: t('Delete Service Provider'),
            desc: t('Filter Maid, Tutor, Plumber, Electrician, or other providers and permanently delete accounts from the database.'),
            btnLabel: t('Delete Provider'),
            icon: 'account-remove-outline',
            btnIcon: 'trash-can-outline',
            accent: '#DC2626',
            iconBg: '#FEE2E2',
            route: '/(app)/services/admin/providers?mode=delete',
        },
    ];

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.scroll}>
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <Text style={styles.heroEyebrow}>
                        {t('SERVICEHUB • PROVIDER ADMINISTRATION')}
                    </Text>
                    <Text style={styles.heroTitle}>{t('External Service Providers')}</Text>
                    <Text style={styles.heroSub}>
                        {t('Register, verify, and manage Maid, Tutor, Plumber, Electrician, and maintenance accounts for your society.')}
                    </Text>
                </View>

                <View style={styles.cardsGrid}>
                    {cards.map((c) => (
                        <TouchableOpacity
                            key={c.key}
                            style={[styles.actionCard, { borderLeftColor: c.accent }]}
                            activeOpacity={0.9}
                            onPress={() => router.push(c.route)}
                        >
                            <View style={styles.cardTop}>
                                <View style={[styles.iconBox, { backgroundColor: c.iconBg }]}>
                                    <MaterialCommunityIcons name={c.icon} size={26} color={c.accent} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.cardEyebrow, { color: c.accent }]}>{c.eyebrow}</Text>
                                    <Text style={styles.cardTitle}>{c.title}</Text>
                                </View>
                            </View>

                            <Text style={styles.cardDesc}>{c.desc}</Text>

                            <TouchableOpacity
                                style={[styles.actionBtn, { backgroundColor: c.accent }]}
                                activeOpacity={0.85}
                                onPress={() => router.push(c.route)}
                            >
                                <MaterialCommunityIcons name={c.btnIcon} size={18} color="#FFFFFF" />
                                <Text style={styles.actionBtnText}>{c.btnLabel}</Text>
                            </TouchableOpacity>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: 16 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 6,
    },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.1,
        color: '#BFDBFE',
    },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DBEAFE', lineHeight: 19 },
    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
    actionCard: {
        flex: 1,
        minWidth: 300,
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        padding: 18,
        gap: 14,
    },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBox: {
        width: 50,
        height: 50,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardEyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
    cardTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginTop: 2 },
    cardDesc: { fontSize: 13, color: '#475569', lineHeight: 19, flex: 1 },
    actionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 12,
        paddingVertical: 12,
    },
    actionBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
    guideCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        padding: 16,
        gap: 12,
    },
    guideHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    guideTitle: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
    stepsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    stepPill: {
        flex: 1,
        minWidth: 200,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
    },
    stepNum: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#DBEAFE',
        color: '#1E3A8A',
        fontSize: 12,
        fontWeight: '900',
        textAlign: 'center',
        lineHeight: 24,
    },
    stepText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: '#334155', lineHeight: 17 },
});
