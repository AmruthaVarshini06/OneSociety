import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { PaperProvider, MD3LightTheme } from 'react-native-paper';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { hydrateLanguage } from '../src/i18n/index';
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
        if (fontsLoaded && i18nReady) {
            SplashScreen.hideAsync();
        }
    }, [fontsLoaded, i18nReady]);
    if (!fontsLoaded || !i18nReady) {
        return null;
    }
    return (<SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <PaperProvider theme={theme}>
          <Stack screenOptions={{ headerShown: false }}/>
        </PaperProvider>
      </QueryClientProvider>
    </SafeAreaProvider>);
}
