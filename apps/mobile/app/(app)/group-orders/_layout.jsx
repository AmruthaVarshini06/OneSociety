import { Stack, router, usePathname } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

export default function GroupOrdersLayout() {
    const { t } = useTranslation();
    const pathname = usePathname();
    const handleBack = (canGoBack) => {
        if (canGoBack || router.canGoBack()) {
            router.back();
            return;
        }
        if (pathname !== '/group-orders' && pathname.startsWith('/group-orders/')) {
            router.replace('/(app)/group-orders');
            return;
        }
        router.replace('/(app)/home');
    };
    return (<Stack screenOptions={{
            headerLeft: ({ canGoBack }) => (<TouchableOpacity onPress={() => handleBack(canGoBack)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <Ionicons name="arrow-back" size={24} color="#0F172A"/>
              </TouchableOpacity>),
        }}>
      <Stack.Screen name="index" options={{ title: t('Group Buying') }}/>
      <Stack.Screen name="create" options={{ title: t('Open Demand Window') }}/>
      <Stack.Screen name="[id]" options={{ title: t('Order Details') }}/>
      <Stack.Screen name="payment" options={{ title: t('Order Payment') }}/>
      <Stack.Screen name="commitments" options={{ title: t('Order Commitments') }}/>
      <Stack.Screen name="dispatch" options={{ title: t('Dispatch Order') }}/>
      <Stack.Screen name="pickup" options={{ title: t('Delivery Pass') }}/>
      <Stack.Screen name="issue" options={{ title: t('Report Delivery Issue') }}/>
      <Stack.Screen name="rate" options={{ title: t('Rate Order & Supplier') }}/>
      <Stack.Screen name="supplier-issues" options={{ title: t('Disputes & Issues') }}/>
      <Stack.Screen name="settlement" options={{ title: t('Order Settlement') }}/>
      <Stack.Screen name="offers" options={{ headerShown: false }}/>
    </Stack>);
}
