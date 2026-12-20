import { Platform } from 'react-native';
import i18next, { getIntlLocale, normalizeLocale } from '../i18n';
import apiClient from '../api/client';

let activeUtterance = null;
let activeAudio = null;
const listeners = new Set();

function notifyListeners(speaking) {
    listeners.forEach((cb) => {
        try {
            cb(speaking);
        } catch {
        }
    });
}

export function subscribeSpeechState(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
}

export function isSpeechSupported() {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
        return false;
    }
    return ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') || typeof Audio !== 'undefined';
}

export function stopSpeaking() {
    if (activeAudio) {
        try {
            activeAudio.pause();
            activeAudio.currentTime = 0;
        } catch {
        }
        activeAudio = null;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
            window.speechSynthesis.cancel();
        } catch {
        }
    }
    activeUtterance = null;
    notifyListeners(false);
}

function pickVoice(voices, targetLocale) {
    if (!Array.isArray(voices) || voices.length === 0) {
        return null;
    }
    const lowerTarget = targetLocale.toLowerCase();
    const baseLang = lowerTarget.split('-')[0];
    return (
        voices.find((v) => String(v.lang || '').toLowerCase() === lowerTarget) ||
        voices.find((v) => String(v.lang || '').toLowerCase().startsWith(baseLang)) ||
        null
    );
}

function playServerTtsAudio(cleanText, baseLang) {
    if (typeof Audio === 'undefined') {
        notifyListeners(false);
        return false;
    }
    const baseUrl = String(apiClient.defaults.baseURL || 'http://localhost:3000').replace(/\/+$/, '');
    const spokenText = baseLang === 'te'
        ? cleanText.replace(/OneSociety/gi, 'వన్ సొసైటీ')
        : baseLang === 'hi'
            ? cleanText.replace(/OneSociety/gi, 'वन सोसाइटी')
            : cleanText;
    const url = `${baseUrl}/api/v1/translate/tts?lang=${encodeURIComponent(baseLang)}&text=${encodeURIComponent(spokenText.slice(0, 580))}`;
    const audio = new Audio(url);
    audio.playbackRate = 1.2;
    activeAudio = audio;
    notifyListeners(true);
    audio.onended = () => {
        activeAudio = null;
        notifyListeners(false);
    };
    audio.onerror = () => {
        activeAudio = null;
        notifyListeners(false);
    };
    audio.play().catch(() => {
        activeAudio = null;
        notifyListeners(false);
    });
    return true;
}

export function speakText(text, langCode) {
    const cleanText = String(text || '').replace(/\s+/g, ' ').trim();
    if (!cleanText || !isSpeechSupported()) {
        return false;
    }
    stopSpeaking();
    const baseLang = normalizeLocale(langCode || i18next.language);
    const targetLocale = getIntlLocale(baseLang);

    let voices = [];
    try {
        if ('speechSynthesis' in window) {
            voices = window.speechSynthesis.getVoices() || [];
        }
    } catch {
        voices = [];
    }

    const match = pickVoice(voices, targetLocale);
    if (!match && (baseLang === 'te' || baseLang === 'hi')) {
        return playServerTtsAudio(cleanText, baseLang);
    }

    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
        return playServerTtsAudio(cleanText, baseLang);
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = targetLocale;
    utterance.rate = 1.08;
    utterance.pitch = 1.0;
    if (match) {
        utterance.voice = match;
    }

    utterance.onstart = () => notifyListeners(true);
    utterance.onend = () => {
        activeUtterance = null;
        notifyListeners(false);
    };
    utterance.onerror = () => {
        activeUtterance = null;
        if (baseLang === 'te' || baseLang === 'hi') {
            playServerTtsAudio(cleanText, baseLang);
        } else {
            notifyListeners(false);
        }
    };

    activeUtterance = utterance;
    notifyListeners(true);
    try {
        window.speechSynthesis.speak(utterance);
        return true;
    } catch {
        activeUtterance = null;
        return playServerTtsAudio(cleanText, baseLang);
    }
}
