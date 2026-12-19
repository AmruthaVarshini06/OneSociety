import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { Tabs, useRouter, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/store/auth';
import { getNotifications } from '../../src/services/notifications';
import { getSocket } from '../../src/services/socket';
import { registerForPushNotificationsAsync, setupNotificationListeners } from '../../src/services/pushNotifications';
const isSecondaryAllowedPath = (pathname) => {
    const clean = String(pathname || '').toLowerCase().replace(/\/+$/, '');
    return clean === '/home/secondary' || clean === '/notifications' || clean === '/change-password';
};
export default function AppLayout() {
    const { t } = useTranslation();
    const router = useRouter();
    const pathname = usePathname();
    const queryClient = useQueryClient();
    const { accessToken, user, hasHydrated } = useAuthStore();
    const isSecondaryMember = user?.role === 'secondary_member';
    const { data: notifData } = useQuery({
        queryKey: ['notifications-badge', user?.userId],
        queryFn: () => getNotifications({ limit: 1 }),
        enabled: !!accessToken,
        refetchInterval: 15000,
    });
    const unreadCount = notifData?.unreadCount ?? 0;
    useEffect(() => {
        if (!hasHydrated)
            return;
        if (!accessToken) {
            router.replace('/(auth)/login');
            return;
        }
        if (user?.mustChangePassword) {
            router.replace('/(auth)/change-password');
            return;
        }
        if (isSecondaryMember && !isSecondaryAllowedPath(pathname)) {
            router.replace('/(app)/home/secondary');
        }
    }, [hasHydrated, accessToken, user?.mustChangePassword, isSecondaryMember, pathname]);
    useEffect(() => {
        if (!accessToken)
            return;
        registerForPushNotificationsAsync();
        const cleanupPush = setupNotificationListeners(router, queryClient);
        let socket;
        const onIncoming = () => {
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
            queryClient.invalidateQueries({ queryKey: ['guard-handovers'] });
            queryClient.invalidateQueries({ queryKey: ['visitor-requests'] });
            queryClient.invalidateQueries({ queryKey: ['currently-inside'] });
        };
        try {
            socket = getSocket();
            socket.on('notification:new', onIncoming);
            socket.on('guard:handover:new', onIncoming);
            socket.on('visitor:request:new', onIncoming);
            socket.on('visitor:request:updated', onIncoming);
        }
        catch {
        }
        return () => {
            cleanupPush?.();
            if (socket) {
                socket.off('notification:new', onIncoming);
                socket.off('guard:handover:new', onIncoming);
                socket.off('visitor:request:new', onIncoming);
                socket.off('visitor:request:updated', onIncoming);
            }
        };
    }, [accessToken, user?.userId]);
    if (!hasHydrated) {
        return (<View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' }}>
            <ActivityIndicator size="large" color="#1E3A8A"/>
          </View>);
    }
    if (!accessToken)
        return null;
    if (isSecondaryMember && !isSecondaryAllowedPath(pathname)) {
        return (<View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' }}>
            <ActivityIndicator size="large" color="#1E3A8A"/>
          </View>);
    }
    return (<Tabs screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: '#1E40AF',
            tabBarInactiveTintColor: '#64748B',
            tabBarStyle: {
                backgroundColor: '#FFFFFF',
                borderTopWidth: 1,
                borderTopColor: '#E2E8F0',
                paddingTop: 6,
                paddingBottom: 6,
                height: 68,
                shadowColor: '#0F172A',
                shadowOpacity: 0.06,
                shadowRadius: 10,
                elevation: 8,
            },
            tabBarLabelStyle: {
                fontSize: 12,
                fontWeight: '700',
                marginTop: 2,
            },
            tabBarBadgeStyle: {
                backgroundColor: '#DC2626',
                color: '#FFFFFF',
                fontSize: 10,
                fontWeight: '800',
            },
        }}>
      <Tabs.Screen name="home" options={{
            title: isSecondaryMember ? t('Visitor Management') : t('Home'),
            tabBarIcon: ({ color, size, focused }) => (
              <View style={{
                  paddingHorizontal: 16,
                  paddingVertical: 4,
                  borderRadius: 999,
                  backgroundColor: focused ? '#EFF6FF' : 'transparent',
              }}>
                <Ionicons name={isSecondaryMember ? (focused ? 'shield-checkmark' : 'shield-checkmark-outline') : (focused ? 'home' : 'home-outline')} size={20} color={color}/>
              </View>
            ),
        }}/>
      <Tabs.Screen name="notifications" options={{
            title: t('notifications.title'),
            tabBarIcon: ({ color, size, focused }) => (
              <View style={{
                  paddingHorizontal: 16,
                  paddingVertical: 4,
                  borderRadius: 999,
                  backgroundColor: focused ? '#EFF6FF' : 'transparent',
              }}>
                <Ionicons name={focused ? 'notifications' : 'notifications-outline'} size={20} color={color}/>
              </View>
            ),
            tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
        }}/>
      <Tabs.Screen name="profile" options={{
            title: t('My Profile'),
            tabBarItemStyle: isSecondaryMember ? { display: 'none' } : undefined,
            tabBarIcon: ({ color, size, focused }) => (
              <View style={{
                  paddingHorizontal: 16,
                  paddingVertical: 4,
                  borderRadius: 999,
                  backgroundColor: focused ? '#EFF6FF' : 'transparent',
              }}>
                <Ionicons name={focused ? 'person' : 'person-outline'} size={20} color={color}/>
              </View>
            ),
        }}/>
      <Tabs.Screen name="complaints" options={{ href: '/complaints', title: t('Complaints'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="group-orders" options={{ href: '/group-orders', title: t('Bulk Orders'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="guard" options={{ href: '/guard/gate-dashboard', title: t('Guard'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="salary" options={{ href: '/salary', title: t('My Salary'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="rentals" options={{ href: '/rentals', title: t('Rentals'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="services" options={{ href: '/services', title: t('Services'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="society-help" options={{ href: '/society-help', title: t('Society Help'), tabBarItemStyle: { display: 'none' } }}/>
      <Tabs.Screen name="suppliers" options={{ href: '/suppliers', title: t('Suppliers'), tabBarItemStyle: { display: 'none' } }}/>
    </Tabs>);
}
