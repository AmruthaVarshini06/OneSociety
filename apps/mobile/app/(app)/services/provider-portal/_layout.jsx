import { Stack, Redirect, usePathname } from 'expo-router';
import { useAuthStore } from '../../../../src/store/auth';

export default function ProviderPortalLayout() {
    const user = useAuthStore((s) => s.user);
    const pathname = usePathname();
    const isProfileOnboarding = pathname?.endsWith('/provider-portal/profile');
    if (user && !isProfileOnboarding && !['provider_internal', 'provider_external', 'maid_external', 'tutor_external', 'president'].includes(user.role)) {
        return <Redirect href="/(app)/home"/>;
    }
    return <Stack screenOptions={{ headerShown: false }}/>;
}
