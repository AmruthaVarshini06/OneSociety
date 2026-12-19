import { useEffect } from 'react';
import { Stack, router, usePathname } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../src/store/auth';
export default function SocietyHelpLayout() {
    const { t } = useTranslation();
    const pathname = usePathname();
    const user = useAuthStore((s) => s.user);
    useEffect(() => {
        if (user?.role === 'secondary_member') {
            router.replace('/(app)/home/secondary');
        }
    }, [user?.role]);
    if (user?.role === 'secondary_member') {
        return null;
    }
    const handleBack = (canGoBack) => {
        if (canGoBack) {
            router.back();
            return;
        }
        if (pathname.includes('/events/new')) {
            router.replace('/(app)/society-help/events');
        }
        else if (pathname.includes('/maintenance/pay')) {
            router.replace('/(app)/society-help/maintenance');
        }
        else if (pathname !== '/society-help' && pathname.startsWith('/society-help/')) {
            router.replace('/(app)/society-help');
        }
        else {
            router.replace('/(app)/home');
        }
    };
    return (<Stack screenOptions={{
            headerStyle: { backgroundColor: '#1E3A8A' },
            headerTintColor: '#FFFFFF',
            headerTitleStyle: { fontWeight: '700' },
            headerLeft: ({ canGoBack }) => (<TouchableOpacity onPress={() => handleBack(canGoBack)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <Ionicons name="arrow-back" size={24} color="#FFFFFF"/>
              </TouchableOpacity>),
        }}>
      <Stack.Screen name="index" options={{ title: t('Society Help') }}/>
      <Stack.Screen name="visitor-management" options={{ title: t('Visitor Management') }}/>
      <Stack.Screen name="family-members" options={{ title: t('Family Members') }}/>
      <Stack.Screen name="passes" options={{ title: t('Visitor Passes & QR') }}/>
      <Stack.Screen name="visitor-link/[code]" options={{ title: t('Visitor Pass') }}/>
      <Stack.Screen name="maintenance/index" options={{ title: t('Maintenance Accounts') }}/>
      <Stack.Screen name="maintenance/pay" options={{ title: t('Pay Maintenance') }}/>
      <Stack.Screen name="events/index" options={{ title: t('Community Events') }}/>
      <Stack.Screen name="events/new" options={{ title: t('Announce Event') }}/>
      <Stack.Screen name="admin" options={{ headerShown: false }}/>
    </Stack>);
}
