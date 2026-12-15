import React, { useEffect, useState } from 'react';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { translateText } from '../services/translate';

export default function TranslatedText({ children, style, numberOfLines, variant }) {
    const { i18n } = useTranslation();
    const raw = typeof children === 'string' ? children : '';
    const [display, setDisplay] = useState(raw);
    const lang = (i18n.language || 'en').split('-')[0];

    useEffect(() => {
        let mounted = true;
        if (!raw || lang === 'en') {
            setDisplay(raw);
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
    }, [raw, lang]);

    return (<Text style={style} numberOfLines={numberOfLines} variant={variant}>
      {display}
    </Text>);
}
