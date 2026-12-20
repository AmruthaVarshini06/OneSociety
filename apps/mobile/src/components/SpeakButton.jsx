import React, { useEffect, useState } from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { isSpeechSupported, speakText, stopSpeaking, subscribeSpeechState } from '../utils/voice';

export default function SpeakButton({
    text,
    label,
    variant = 'light',
    compact = false,
    style,
}) {
    const { t, i18n } = useTranslation();
    const [speaking, setSpeaking] = useState(false);

    useEffect(() => {
        return subscribeSpeechState((state) => {
            setSpeaking(state);
        });
    }, []);

    if (!isSpeechSupported() || !text) {
        return null;
    }

    const handlePress = () => {
        if (speaking) {
            stopSpeaking();
        } else {
            speakText(text, i18n.language);
        }
    };

    const isDark = variant === 'dark';
    const displayText = speaking ? t('Stop') : (label || t('Listen'));

    return (
        <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={speaking ? t('Stop voice output') : `${t('Listen')}: ${displayText}`}
            activeOpacity={0.8}
            onPress={handlePress}
            style={[
                styles.btn,
                isDark ? styles.btnDark : styles.btnLight,
                compact && styles.btnCompact,
                style,
            ]}
        >
            <MaterialCommunityIcons
                name={speaking ? 'stop-circle-outline' : 'volume-high'}
                size={18}
                color={isDark ? '#FFFFFF' : '#1E3A8A'}
            />
            <Text style={[styles.text, isDark ? styles.textDark : styles.textLight]}>
                {displayText}
            </Text>
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    btn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        minHeight: 44,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
    },
    btnCompact: {
        minHeight: 44,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    btnLight: {
        backgroundColor: '#EFF6FF',
        borderColor: '#BFDBFE',
    },
    btnDark: {
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderColor: 'rgba(255,255,255,0.35)',
    },
    text: {
        fontSize: 13,
        fontWeight: '700',
    },
    textLight: {
        color: '#1E3A8A',
    },
    textDark: {
        color: '#FFFFFF',
    },
});
