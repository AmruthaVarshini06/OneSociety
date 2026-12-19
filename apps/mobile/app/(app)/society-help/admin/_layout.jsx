import { Stack, Redirect, router } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../../src/store/auth';

export default function SocietyHelpAdminLayout() {
    const { t } = useTranslation();
    const user = useAuthStore((s) => s.user);
    if (user && user.role !== 'president') {
        return <Redirect href="/(app)/home"/>;
    }
    const handleBack = (canGoBack) => {
        if (canGoBack) {
            router.back();
            return;
        }
        router.replace('/(app)/home');
    };
    return (
      <Stack screenOptions={{
          headerStyle: { backgroundColor: '#1E3A8A' },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700' },
          headerLeft: ({ canGoBack }) => (
            <TouchableOpacity onPress={() => handleBack(canGoBack)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
              <Ionicons name="arrow-back" size={24} color="#FFFFFF"/>
            </TouchableOpacity>
          ),
      }}>
        <Stack.Screen name="maintenance-control" options={{ title: t('Financial Ledger') }}/>
        <Stack.Screen name="queries" options={{ title: t('Resident Expense Inquiries') }}/>
        <Stack.Screen name="resident-approvals" options={{ title: t('Resident Approvals') }}/>
        <Stack.Screen name="visitor-monitoring" options={{ title: t('Escalated Visitors & Monitoring') }}/>
      </Stack>
    );
}
