import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { PaperProvider, MD3LightTheme } from 'react-native-paper';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { I18nextProvider } from 'react-i18next';
import i18n, { hydrateLanguage } from '../src/i18n/index';
SplashScreen.preventAutoHideAsync();
const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            retry: 2,
            staleTime: 1000 * 60 * 5,
        },
    },
});
const theme = {
    ...MD3LightTheme,
    colors: {
        ...MD3LightTheme.colors,
        primary: '#1565C0',
        secondary: '#42A5F5',
    },
};
export default function RootLayout() {
    const [fontsLoaded] = useFonts({});
    const [i18nReady, setI18nReady] = useState(false);
    useEffect(() => {
        let mounted = true;
        hydrateLanguage()
            .catch(() => {})
            .finally(() => {
            if (mounted) {
                setI18nReady(true);
            }
        });
        return () => {
            mounted = false;
        };
    }, []);
    useEffect(() => {
        if (Platform.OS === 'web' && typeof document !== 'undefined') {
            const syncLang = (lng) => {
                document.documentElement.lang = (lng || i18n.language || 'en').split('-')[0];
            };
            syncLang(i18n.language);
            if (!document.title) {
                document.title = 'OneSociety';
            }
            document.documentElement.style.overflowX = 'hidden';
            if (document.body) {
                document.body.style.overflowX = 'hidden';
            }
            i18n.on('languageChanged', syncLang);
            return () => {
                i18n.off('languageChanged', syncLang);
            };
        }
    }, [i18nReady]);
    useEffect(() => {
        if (fontsLoaded && i18nReady) {
            SplashScreen.hideAsync();
        }
    }, [fontsLoaded, i18nReady]);
    if (!fontsLoaded || !i18nReady) {
        return null;
    }
    return (<SafeAreaProvider>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <PaperProvider theme={theme}>
            <Stack screenOptions={{ headerShown: false }}/>
          </PaperProvider>
        </QueryClientProvider>
      </I18nextProvider>
    </SafeAreaProvider>);
}
