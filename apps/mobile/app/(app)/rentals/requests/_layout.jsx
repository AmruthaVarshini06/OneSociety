import { Stack, router, useGlobalSearchParams, usePathname } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

export default function RequestsLayout() {
    const { t } = useTranslation();
    const { from } = useGlobalSearchParams();
    const pathname = usePathname();
    const handleBack = (canGoBack) => {
        if (from === 'home' && pathname === '/rentals/requests') {
            router.replace('/(app)/home');
            return;
        }
        if (canGoBack || router.canGoBack()) {
            router.back();
            return;
        }
        if (pathname !== '/rentals/requests' && pathname.startsWith('/rentals/requests/')) {
            router.replace('/(app)/rentals/requests');
            return;
        }
        router.replace('/(app)/rentals');
    };
    return (<Stack screenOptions={{
            headerLeft: ({ canGoBack }) => (<TouchableOpacity onPress={() => handleBack(canGoBack)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <Ionicons name="arrow-back" size={24} color="#0F172A"/>
              </TouchableOpacity>),
        }}>
      <Stack.Screen name="index" options={{ title: t('Community Wanted Board') }}/>
      <Stack.Screen name="create" options={{ title: t('Request an Item') }}/>
      <Stack.Screen name="[id]" options={{ title: t('Request Details') }}/>
    </Stack>);
}
