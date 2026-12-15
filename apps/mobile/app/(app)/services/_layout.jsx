import { Stack, router, useGlobalSearchParams, usePathname } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

export default function ServicesLayout() {
    const { t } = useTranslation();
    const { from } = useGlobalSearchParams();
    const pathname = usePathname();
    const handleBack = (canGoBack) => {
        if (from === 'home' && pathname === '/services/my-services') {
            router.replace('/(app)/home');
            return;
        }
        if (canGoBack || router.canGoBack()) {
            router.back();
            return;
        }
        if (pathname !== '/services' && pathname.startsWith('/services/')) {
            router.replace('/(app)/services');
            return;
        }
        router.replace('/(app)/home');
    };
    return (<Stack screenOptions={{
            headerLeft: ({ canGoBack }) => (<TouchableOpacity onPress={() => handleBack(canGoBack)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <Ionicons name="arrow-back" size={24} color="#0F172A"/>
              </TouchableOpacity>),
        }}>
      <Stack.Screen name="index" options={{ title: t('ServiceHub') }}/>
      <Stack.Screen name="my-services" options={{ title: t('My Active Services') }}/>
      <Stack.Screen name="category/[slug]" options={{ title: t('Browse Providers') }}/>
      <Stack.Screen name="provider/[id]" options={{ title: t('Provider Profile') }}/>
      <Stack.Screen name="request/new" options={{ title: t('Request Service') }}/>
      <Stack.Screen name="request/[id]" options={{ title: t('Request Details') }}/>
      <Stack.Screen name="chat/[requestId]" options={{ title: t('Negotiation Chat') }}/>
      <Stack.Screen name="agreements/[id]" options={{ title: t('Service Agreement') }}/>
      <Stack.Screen name="payments/index" options={{ title: t('Payments') }}/>
      <Stack.Screen name="reviews/[requestId]" options={{ title: t('Rate & Review') }}/>
      <Stack.Screen name="provider-portal/index" options={{ title: t("Today's Schedule") }}/>
      <Stack.Screen name="provider-portal/inbox" options={{ title: t('Requests Inbox') }}/>
      <Stack.Screen name="provider-portal/schedule" options={{ title: t('My Schedule') }}/>
      <Stack.Screen name="provider-portal/availability" options={{ title: t('Availability Settings') }}/>
      <Stack.Screen name="provider-portal/earnings" options={{ title: t('Earnings Tracker') }}/>
      <Stack.Screen name="provider-portal/profile" options={{ title: t('Provider Profile') }}/>
      <Stack.Screen name="provider-portal/reviews" options={{ title: t('Customer Reviews') }}/>
      <Stack.Screen name="admin/index" options={{ title: t('ServiceHub Admin') }}/>
      <Stack.Screen name="admin/verification-queue" options={{ title: t('Verification Queue') }}/>
      <Stack.Screen name="admin/providers" options={{ title: t('All Providers') }}/>
      <Stack.Screen name="admin/create-provider" options={{ title: t('Create External Account') }}/>
      <Stack.Screen name="admin/complaints" options={{ title: t('Complaints Management') }}/>
      <Stack.Screen name="admin/reports" options={{ title: t('Reports & Analytics') }}/>
    </Stack>);
}
