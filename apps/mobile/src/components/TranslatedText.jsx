import React, { useEffect, useState } from 'react';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { translateText, getCachedTranslationSync } from '../services/translate';
import { hasTranslationKey } from '../i18n';

function flattenText(children) {
    if (typeof children === 'string') return children;
    if (typeof children === 'number') return String(children);
    if (Array.isArray(children)) {
        return children.map((c) => (c === null || c === undefined || typeof c === 'boolean' ? '' : flattenText(c))).join('');
    }
    return '';
}

export default function TranslatedText({ children, style, numberOfLines, variant }) {
    const { t, i18n } = useTranslation();
    const raw = flattenText(children);
    const trimmed = raw.trim();
    const lang = (i18n.language || 'en').split('-')[0];
    const hasLocal = Boolean(trimmed) && hasTranslationKey(trimmed);
    const syncCached = !hasLocal && trimmed ? getCachedTranslationSync(trimmed, lang) : undefined;
    const [display, setDisplay] = useState(() => (syncCached || raw));

    useEffect(() => {
        let mounted = true;
        if (!trimmed || (lang === 'en' && /^[\x00-\x7F]*$/.test(trimmed))) {
            setDisplay(raw);
            return;
        }
        if (hasLocal) {
            setDisplay(t(trimmed));
            return;
        }
        const immediate = getCachedTranslationSync(trimmed, lang);
        if (immediate) {
            setDisplay(immediate);
            return;
        }
        setDisplay(raw);
        translateText(trimmed, lang).then((res) => {
            if (mounted && res) {
                setDisplay(res);
            }
        });
        return () => {
            mounted = false;
        };
    }, [raw, trimmed, lang, hasLocal, t]);

    const renderedText = hasLocal ? t(trimmed) : (syncCached || display);

    return (
      <Text style={style} numberOfLines={numberOfLines} variant={variant}>
        {renderedText}
      </Text>
    );
}
