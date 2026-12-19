import { Redirect } from 'expo-router';
import { useAuthStore } from '../../../src/store/auth';
export default function HomeIndex() {
    const user = useAuthStore((s) => s.user);
    if (!user)
        return <Redirect href="/(auth)/login"/>;
    switch (user.role) {
        case 'resident':
            return <Redirect href="/(app)/home/resident"/>;
        case 'secondary_member':
            return <Redirect href="/(app)/home/secondary"/>;
        case 'president':
            return <Redirect href="/(app)/home/president"/>;
        case 'guard':
            return <Redirect href="/(app)/home/guard"/>;
        case 'supplier':
            return <Redirect href="/(app)/home/supplier"/>;
        case 'provider_internal':
        case 'provider_external':
        case 'maid_external':
        case 'tutor_external':
            return <Redirect href="/(app)/home/provider"/>;
        default:
            return <Redirect href="/(app)/home/resident"/>;
    }
}
