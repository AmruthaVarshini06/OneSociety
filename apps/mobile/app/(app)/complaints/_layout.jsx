import { Stack, router, useGlobalSearchParams, usePathname } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

export default function ComplaintsLayout() {
    const { t } = useTranslation();
    const { from } = useGlobalSearchParams();
    const pathname = usePathname();
    const handleBack = (canGoBack) => {
        if (from === 'home' && pathname === '/complaints/new') {
            router.replace('/(app)/home');
            return;
        }
        if (canGoBack || router.canGoBack()) {
            router.back();
            return;
        }
        if (pathname !== '/complaints' && pathname.startsWith('/complaints/')) {
            router.replace('/(app)/complaints');
            return;
        }
        router.replace('/(app)/home');
    };
    return (<Stack screenOptions={{
            headerLeft: ({ canGoBack }) => (<TouchableOpacity onPress={() => handleBack(canGoBack)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <Ionicons name="arrow-back" size={24} color="#0F172A"/>
              </TouchableOpacity>),
        }}>
      <Stack.Screen name="index" options={{ title: t('Complaints Feed') }}/>
      <Stack.Screen name="new" options={{ title: t('Report an Issue') }}/>
      <Stack.Screen name="[id]" options={{ title: t('Issue Details') }}/>
      <Stack.Screen name="admin/index" options={{ title: t('President Dashboard') }}/>
      <Stack.Screen name="admin/action/[id]" options={{ title: t('Manage Issue') }}/>
      <Stack.Screen name="admin/vendors" options={{ title: t('Local Vendors Directory') }}/>
      <Stack.Screen name="admin/reports" options={{ title: t('Complaints Analytics') }}/>
    </Stack>);
}
