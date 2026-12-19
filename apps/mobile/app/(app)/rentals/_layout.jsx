import { Stack, router, usePathname } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

export default function RentalsLayout() {
    const { t } = useTranslation();
    const pathname = usePathname();
    const handleBack = (canGoBack) => {
        if (canGoBack || router.canGoBack()) {
            router.back();
            return;
        }
        if (pathname !== '/rentals' && pathname.startsWith('/rentals/')) {
            router.replace('/(app)/rentals');
            return;
        }
        router.replace('/(app)/home');
    };
    return (<Stack screenOptions={{
            headerLeft: ({ canGoBack }) => (<TouchableOpacity onPress={() => handleBack(canGoBack)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <Ionicons name="arrow-back" size={24} color="#0F172A"/>
              </TouchableOpacity>),
        }}>
      <Stack.Screen name="index" options={{ title: t('Share & Rent') }}/>
      <Stack.Screen name="lending" options={{ title: t('Item Sharing Board') }}/>
      <Stack.Screen name="create" options={{ title: t('List an Item') }}/>
      <Stack.Screen name="my-items" options={{ title: t('My Listed Items') }}/>
      <Stack.Screen name="[id]" options={{ title: t('Item Details') }}/>
      <Stack.Screen name="requests" options={{ headerShown: false }}/>
      <Stack.Screen name="book" options={{ title: t('Book Item') }}/>
      <Stack.Screen name="bookings" options={{ headerShown: false }}/>
      <Stack.Screen name="admin/reviews" options={{ title: t('Price Reviews') }}/>
      <Stack.Screen name="admin/disputes" options={{ title: t('Dispute Queue') }}/>
    </Stack>);
}
