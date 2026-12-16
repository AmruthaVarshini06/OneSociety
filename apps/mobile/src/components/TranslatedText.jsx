import React, { useEffect, useState } from 'react';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { translateText } from '../services/translate';
import { hasTranslationKey } from '../i18n';

export default function TranslatedText({ children, style, numberOfLines, variant }) {
    const { t, i18n } = useTranslation();
    const raw = typeof children === 'string' ? children : '';
    const trimmed = raw.trim();
    const lang = (i18n.language || 'en').split('-')[0];
    const hasLocal = Boolean(trimmed) && hasTranslationKey(trimmed);
    const [display, setDisplay] = useState(raw);

    useEffect(() => {
        let mounted = true;
        if (!raw || lang === 'en') {
            setDisplay(raw);
            return;
        }
        if (hasLocal) {
            setDisplay(t(trimmed));
            return;
        }
        translateText(raw, lang).then((res) => {
            if (mounted && res) {
                setDisplay(res);
            }
        });
        return () => {
            mounted = false;
        };
    }, [raw, trimmed, lang, hasLocal, t]);

    const renderedText = lang === 'en' ? raw : hasLocal ? t(trimmed) : display;

    return (<Text style={style} numberOfLines={numberOfLines} variant={variant}>
      {renderedText}
    </Text>);
}
