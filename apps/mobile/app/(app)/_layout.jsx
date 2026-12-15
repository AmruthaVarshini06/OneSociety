import { useEffect } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/store/auth';
import { getNotifications } from '../../src/services/notifications';
import { registerForPushNotificationsAsync, setupNotificationListeners } from '../../src/services/pushNotifications';
export default function AppLayout() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const { accessToken, user } = useAuthStore();
    const { data: notifData } = useQuery({
        queryKey: ['notifications-badge'],
        queryFn: () => getNotifications({ limit: 1 }),
        enabled: !!accessToken,
    });
    const unreadCount = notifData?.unreadCount ?? 0;
    useEffect(() => {
        if (!accessToken) {
            router.replace('/(auth)/login');
            return;
        }
        if (user?.mustChangePassword) {
            router.replace('/(auth)/change-password');
        }
    }, [accessToken, user?.mustChangePassword]);
    useEffect(() => {
        if (!accessToken)
            return;
        registerForPushNotificationsAsync();
        return setupNotificationListeners(router, queryClient);
    }, [accessToken]);
    if (!accessToken)
        return null;
    return (<Tabs screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: '#1565C0',
            tabBarInactiveTintColor: '#757575',
            tabBarStyle: {
                backgroundColor: '#ffffff',
                borderTopWidth: 1,
                borderTopColor: '#e0e0e0',
                paddingBottom: 4,
                height: 60,
            },
            tabBarLabelStyle: {
                fontSize: 12,
                marginBottom: 2,
            },
        }}>
      <Tabs.Screen name="home" options={{
            title: t('Home'),
            tabBarIcon: ({ color, size, focused }) => (<Ionicons name={focused ? 'home' : 'home-outline'} size={size} color={color}/>),
        }}/>
      <Tabs.Screen name="notifications" options={{
            title: t('notifications.title'),
            tabBarIcon: ({ color, size, focused }) => (<Ionicons name={focused ? 'notifications' : 'notifications-outline'} size={size} color={color}/>),
            tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
        }}/>
      <Tabs.Screen name="profile" options={{
            title: t('My Profile'),
            tabBarIcon: ({ color, size, focused }) => (<Ionicons name={focused ? 'person' : 'person-outline'} size={size} color={color}/>),
        }}/>
      <Tabs.Screen name="complaints" options={{ href: '/complaints', title: t('Complaints'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="group-orders" options={{ href: '/group-orders', title: t('Bulk Orders'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="guard" options={{ href: '/guard/gate-dashboard', title: t('Guard'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="rentals" options={{ href: '/rentals', title: t('Rentals'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="services" options={{ href: '/services', title: t('Services'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="society-help" options={{ href: '/society-help', title: t('Society Help'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="suppliers" options={{ href: '/suppliers', title: t('Suppliers'), tabBarItemStyle: { display: 'none' } }}/>
    </Tabs>);
}
