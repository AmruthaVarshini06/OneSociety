import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import SpeakButton from './SpeakButton';
import { stopSpeaking } from '../utils/voice';
import { setAppLanguage } from '../i18n';

const ONBOARDING_STORAGE_PREFIX = 'onesociety_onboarding_done_v1';

export function getOnboardingStorageKey(userId) {
    return `${ONBOARDING_STORAGE_PREFIX}_${userId || 'guest'}`;
}

export async function hasCompletedOnboarding(userId) {
    try {
        const val = await AsyncStorage.getItem(getOnboardingStorageKey(userId));
        return val === 'true';
    } catch {
        return false;
    }
}

export async function markOnboardingCompleted(userId) {
    try {
        await AsyncStorage.setItem(getOnboardingStorageKey(userId), 'true');
    } catch {
    }
}

const STEPS = [
    {
        icon: 'translate',
        color: '#1E3A8A',
        bg: '#EFF6FF',
        titleKey: 'onboarding.step1.title',
        bodyKey: 'onboarding.step1.body',
    },
    {
        icon: 'cash-check',
        color: '#0F766E',
        bg: '#CCFBF1',
        titleKey: 'onboarding.step2.title',
        bodyKey: 'onboarding.step2.body',
    },
    {
        icon: 'cart-arrow-down',
        color: '#B45309',
        bg: '#FEF3C7',
        titleKey: 'onboarding.step3.title',
        bodyKey: 'onboarding.step3.body',
    },
    {
        icon: 'shield-home-outline',
        color: '#4338CA',
        bg: '#E0E7FF',
        titleKey: 'onboarding.step4.title',
        bodyKey: 'onboarding.step4.body',
    },
];

export default function OnboardingModal({ visible, onClose, userId }) {
    const { t, i18n } = useTranslation();
    const [stepIndex, setStepIndex] = useState(0);

    useEffect(() => {
        if (visible) {
            setStepIndex(0);
        } else {
            stopSpeaking();
        }
    }, [visible]);

    const current = STEPS[stepIndex] || STEPS[0];
    const isFirst = stepIndex === 0;
    const isLast = stepIndex === STEPS.length - 1;
    const stepTitle = t(current.titleKey);
    const stepBody = t(current.bodyKey);

    const handleFinish = async () => {
        stopSpeaking();
        await markOnboardingCompleted(userId);
        onClose?.();
    };

    const handleNext = () => {
        stopSpeaking();
        if (isLast) {
            handleFinish();
        } else {
            setStepIndex((prev) => Math.min(prev + 1, STEPS.length - 1));
        }
    };

    const handleBack = () => {
        stopSpeaking();
        setStepIndex((prev) => Math.max(prev - 1, 0));
    };

    const currentLang = (i18n.language || 'en').split('-')[0];

    return (
        <Modal
            visible={!!visible}
            transparent
            animationType="fade"
            onRequestClose={handleFinish}
        >
            <View style={styles.backdrop}>
                <View style={styles.card} accessibilityViewIsModal>
                    <View style={styles.topBar}>
                        <Text style={styles.stepBadge}>
                            {t('onboarding.stepOf', { current: stepIndex + 1, total: STEPS.length })}
                        </Text>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={t('Skip')}
                            onPress={handleFinish}
                            style={styles.skipBtn}
                        >
                            <Text style={styles.skipText}>{t('Skip')}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.langRow}>
                        {[
                            { code: 'en', label: 'English' },
                            { code: 'te', label: 'తెలుగు' },
                            { code: 'hi', label: 'हिन्दी' },
                        ].map((lang) => {
                            const active = currentLang === lang.code;
                            return (
                                <TouchableOpacity
                                    key={lang.code}
                                    accessibilityRole="button"
                                    accessibilityLabel={lang.label}
                                    onPress={() => {
                                        stopSpeaking();
                                        setAppLanguage(lang.code);
                                    }}
                                    style={[styles.langPill, active && styles.langPillActive]}
                                >
                                    <Text style={[styles.langPillText, active && styles.langPillTextActive]}>
                                        {lang.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    <ScrollView contentContainerStyle={styles.bodyWrap} showsVerticalScrollIndicator={false}>
                        <View style={[styles.iconCircle, { backgroundColor: current.bg }]}>
                            <MaterialCommunityIcons name={current.icon} size={36} color={current.color} />
                        </View>
                        <Text style={styles.title}>{stepTitle}</Text>
                        <Text style={styles.body}>{stepBody}</Text>
                        <View style={styles.speakWrap}>
                            <SpeakButton
                                text={`${stepTitle}. ${stepBody}`}
                                label={t('Listen to Step')}
                            />
                        </View>
                    </ScrollView>

                    <View style={styles.dotsRow}>
                        {STEPS.map((_, idx) => (
                            <View
                                key={idx}
                                style={[
                                    styles.dot,
                                    idx === stepIndex && styles.dotActive,
                                ]}
                            />
                        ))}
                    </View>

                    <View style={styles.footerRow}>
                        {!isFirst ? (
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={t('Back')}
                                onPress={handleBack}
                                style={styles.backBtn}
                            >
                                <Text style={styles.backText}>{t('Back')}</Text>
                            </TouchableOpacity>
                        ) : <View style={{ flex: 1 }} />}

                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={isLast ? t('Get Started') : t('Next')}
                            onPress={handleNext}
                            style={styles.nextBtn}
                        >
                            <Text style={styles.nextText}>
                                {isLast ? t('Get Started') : t('Next')}
                            </Text>
                            <MaterialCommunityIcons
                                name={isLast ? 'check-circle-outline' : 'arrow-right'}
                                size={18}
                                color="#FFFFFF"
                            />
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.7)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    card: {
        width: '100%',
        maxWidth: 420,
        maxHeight: '90%',
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    stepBadge: {
        fontSize: 12,
        fontWeight: '800',
        color: '#1E3A8A',
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    skipBtn: {
        minHeight: 44,
        paddingHorizontal: 12,
        justifyContent: 'center',
    },
    skipText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#475569',
    },
    langRow: {
        flexDirection: 'row',
        gap: 6,
        marginTop: 10,
        marginBottom: 8,
    },
    langPill: {
        flex: 1,
        minHeight: 44,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        justifyContent: 'center',
    },
    langPillActive: {
        backgroundColor: '#1E3A8A',
        borderColor: '#1E3A8A',
    },
    langPillText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#334155',
    },
    langPillTextActive: {
        color: '#FFFFFF',
    },
    bodyWrap: {
        alignItems: 'center',
        paddingVertical: 14,
    },
    iconCircle: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    title: {
        fontSize: 19,
        fontWeight: '800',
        color: '#0F172A',
        textAlign: 'center',
        marginBottom: 8,
    },
    body: {
        fontSize: 14.5,
        lineHeight: 22,
        color: '#334155',
        textAlign: 'center',
    },
    speakWrap: {
        marginTop: 14,
    },
    dotsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
        marginVertical: 10,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#CBD5E1',
    },
    dotActive: {
        width: 22,
        backgroundColor: '#1E3A8A',
    },
    footerRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 6,
    },
    backBtn: {
        flex: 1,
        minHeight: 46,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        justifyContent: 'center',
    },
    backText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#334155',
    },
    nextBtn: {
        flex: 1.5,
        minHeight: 46,
        borderRadius: 12,
        backgroundColor: '#1E3A8A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    nextText: {
        fontSize: 14,
        fontWeight: '800',
        color: '#FFFFFF',
    },
});
