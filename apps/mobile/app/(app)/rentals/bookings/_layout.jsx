import { Stack, router, usePathname } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

export default function BookingsLayout() {
    const { t } = useTranslation();
    const pathname = usePathname();
    const handleBack = (canGoBack) => {
        if (canGoBack || router.canGoBack()) {
            router.back();
            return;
        }
        if (pathname !== '/rentals/bookings' && pathname.startsWith('/rentals/bookings/')) {
            router.replace('/(app)/rentals/bookings');
            return;
        }
        router.replace('/(app)/rentals');
    };
    return (<Stack screenOptions={{
            headerLeft: ({ canGoBack }) => (<TouchableOpacity onPress={() => handleBack(canGoBack)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <Ionicons name="arrow-back" size={24} color="#0F172A"/>
              </TouchableOpacity>),
        }}>
      <Stack.Screen name="index" options={{ title: t('My Bookings') }}/>
      <Stack.Screen name="[id]" options={{ title: t('Booking Details') }}/>
    </Stack>);
}
