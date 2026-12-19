import { Stack, Redirect, router, useGlobalSearchParams } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/store/auth';
import { useTranslation } from 'react-i18next';
export default function GuardLayout() {
    const { t } = useTranslation();
    const user = useAuthStore((s) => s.user);
    const { from } = useGlobalSearchParams();
    const backTarget = Array.isArray(from) ? from[0] : from;
    const handleBack = () => {
        if (typeof backTarget === 'string' && backTarget.startsWith('/(app)/')) {
            router.navigate(backTarget);
            return;
        }
        if (router.canGoBack())
            router.back();
        else
            router.replace('/(app)/home');
    };
    if (user && user.role !== 'guard' && user.role !== 'president') {
        return <Redirect href="/(app)/home"/>;
    }
    return (<Stack screenOptions={{
            headerStyle: { backgroundColor: '#1E3A8A' },
            headerTintColor: '#FFFFFF',
            headerTitleStyle: { fontWeight: '700' },
            headerLeft: () => (<TouchableOpacity onPress={handleBack} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <Ionicons name="arrow-back" size={24} color="#FFFFFF"/>
              </TouchableOpacity>),
        }}>
      <Stack.Screen name="gate-dashboard" options={{ title: t('Gate Security Live') }}/>
      <Stack.Screen name="scan" options={{ title: t('Scan Pass / Verify') }}/>
      <Stack.Screen name="manual-log" options={{ title: t('Visitor Notepad') }}/>
      <Stack.Screen name="visitor-requests" options={{ title: t('Visitor Requests & History') }}/>
      <Stack.Screen name="currently-inside" options={{ title: t('Currently Inside') }}/>
      <Stack.Screen name="events" options={{ title: t('Society Events') }}/>
      <Stack.Screen name="handover" options={{ title: t('Shift Handover') }}/>
      <Stack.Screen name="deliveries" options={{ title: t('Gate Deliveries') }}/>
    </Stack>);
}
