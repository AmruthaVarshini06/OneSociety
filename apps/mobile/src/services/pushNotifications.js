import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { authService } from './auth';
import { useAuthStore } from '../store/auth';

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
    }),
});

export function resolveNotificationRoute(notif, userRole) {
    if (!notif)
        return null;
    const t = String(notif.type || notif.data?.type || '').toUpperCase();
    const refId = notif.referenceId || notif.data?.referenceId || notif.data?.id;
    const effectiveRole = userRole || useAuthStore.getState()?.user?.role;

    if (effectiveRole === 'secondary_member') {
        return '/(app)/home/secondary';
    }

    if (t.includes('VISITOR_FAMILY_DECISION')) {
        return '/(app)/society-help/visitor-management';
    }

    if (t.includes('RESIDENT_REGISTRATION_REQUEST')) {
        return '/(app)/society-help/admin/resident-approvals';
    }
    if (t.includes('RESIDENT_REGISTRATION_')) {
        return '/(app)/notifications';
    }
    if (t.includes('EMERGENCY')) {
        return '/(app)/guard/gate-dashboard';
    }
    if (t.includes('SHIFT_HANDOVER') || t.includes('HANDOVER')) {
        return '/(app)/guard/handover';
    }
    if (t.includes('MAINTENANCE')) {
        return t.includes('DUE') || t.includes('OVERDUE')
            ? '/(app)/society-help/maintenance/pay'
            : '/(app)/society-help/maintenance';
    }
    if (t.includes('EVENT')) {
        return '/(app)/society-help/events';
    }
    if (t.includes('VISITOR_ESCALATED_COMMITTEE')) {
        return '/(app)/society-help/admin/visitor-monitoring';
    }
    if (t.includes('VISITOR_REQUEST_APPROVED') || t.includes('VISITOR_REQUEST_REJECTED') || t.includes('VISITOR_ESCALATED_GUARD')) {
        return '/(app)/guard/visitor-requests';
    }
    if (t.includes('VISITOR_APPROVAL_REQUEST') || t.includes('VISITOR_ESCALATED_SECONDARY') || t.includes('VISITOR_ENTRY_CONFIRMED') || t.includes('VISITOR_EXIT_CONFIRMED') || t.includes('VISITOR_EMERGENCY_OVERRIDE')) {
        return '/(app)/society-help/visitor-management';
    }
    if (t.includes('PASS') || t.includes('VISITOR') || t.includes('PRESENCE')) {
        return '/(app)/society-help/passes';
    }
    if (t.includes('COMPLAINT_WORKER_REQUEST') || t.includes('COMPLAINT_RATED_WORKER')) {
        return '/(app)/home/worker';
    }
    if (t.includes('LENDING_')) {
        return '/(app)/rentals/lending';
    }
    if (t.includes('COMPLAINT') || t.includes('ISSUE_CLUSTER')) {
        return refId ? `/(app)/complaints/${refId}` : '/(app)/complaints';
    }
    if (t.includes('SERVICE_') || t.includes('PROVIDER_') || t.includes('AGREEMENT') || t.includes('VISIT')) {
        if (t.includes('CHAT') && refId) {
            return `/(app)/services/chat/${refId}`;
        }
        return refId ? `/(app)/services/request/${refId}` : '/(app)/services';
    }
    if (t.includes('DISPUTE_ESCALATED') || t.includes('PRESIDENT_RULING')) {
        return '/(app)/rentals/admin/disputes';
    }
    if (t.includes('BOOKING') || t.includes('RENTAL_') || t.includes('EXTENSION') || t.includes('OVERTIME') || t.includes('DISPUTE')) {
        return refId ? `/(app)/rentals/bookings/${refId}` : '/(app)/rentals';
    }
    if (t.includes('ITEM_REQUEST')) {
        return '/(app)/rentals/requests';
    }
    if (t.includes('SUPPLIER')) {
        return refId ? `/(app)/suppliers/${refId}` : '/(app)/suppliers';
    }
    if (refId) {
        return `/(app)/group-orders/${refId}`;
    }
    return '/(app)/notifications';
}

export async function registerForPushNotificationsAsync() {
    if (Platform.OS === 'web') {
        return null;
    }
    try {
        if (Platform.OS === 'android') {
            await Notifications.setNotificationChannelAsync('default', {
                name: 'default',
                importance: Notifications.AndroidImportance.MAX,
                vibrationPattern: [0, 250, 250, 250],
                lightColor: '#1565C0',
            });
        }
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;
        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }
        if (finalStatus !== 'granted') {
            return null;
        }
        const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
        const tokenResponse = projectId
            ? await Notifications.getExpoPushTokenAsync({ projectId })
            : await Notifications.getExpoPushTokenAsync();
        const token = tokenResponse?.data;
        if (token) {
            await authService.updateFcmToken(token).catch(() => {});
        }
        return token || null;
    }
    catch {
        return null;
    }
}

export function setupNotificationListeners(router, queryClient) {
    const receivedSub = Notifications.addNotificationReceivedListener(() => {
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
        queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
    });

    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response?.notification?.request?.content?.data || {};
        const route = resolveNotificationRoute(data);
        if (route) {
            router.push(route);
        }
    });

    Notifications.getLastNotificationResponseAsync()
        .then((response) => {
        if (!response)
            return;
        const data = response?.notification?.request?.content?.data || {};
        const route = resolveNotificationRoute(data);
        if (route) {
            router.push(route);
        }
    })
        .catch(() => {});

    return () => {
        receivedSub.remove();
        responseSub.remove();
    };
}
