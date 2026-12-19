import { Stack, Redirect, router } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../../src/store/auth';

export default function ServicesAdminLayout() {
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
          headerStyle: { backgroundColor: '#FFFFFF' },
          headerTintColor: '#0F172A',
          headerTitleStyle: { fontWeight: '700' },
          headerLeft: ({ canGoBack }) => (
            <TouchableOpacity onPress={() => handleBack(canGoBack)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
              <Ionicons name="arrow-back" size={24} color="#0F172A"/>
            </TouchableOpacity>
          ),
      }}>
        <Stack.Screen name="index" options={{ title: t('Manage Providers') }}/>
        <Stack.Screen name="verification-queue" options={{ title: t('Provider Approvals') }}/>
        <Stack.Screen name="providers" options={{ title: t('Providers Directory') }}/>
        <Stack.Screen name="create-provider" options={{ title: t('Create Provider') }}/>
        <Stack.Screen name="complaints" options={{ title: t('Service Complaints') }}/>
        <Stack.Screen name="reports" options={{ title: t('Service Reports') }}/>
      </Stack>
    );
}
