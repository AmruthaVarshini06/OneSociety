import { Stack, router } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
export default function SuppliersLayout() {
    const { t } = useTranslation();
    const handleBack = () => {
        if (router.canGoBack())
            router.back();
        else
            router.replace('/(app)/home');
    };
    return (<Stack screenOptions={{
            headerLeft: () => (<TouchableOpacity onPress={handleBack} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <Ionicons name="arrow-back" size={24} color="#0F172A"/>
              </TouchableOpacity>),
        }}>
      <Stack.Screen name="index" options={{ title: t('Suppliers') }}/>
      <Stack.Screen name="create" options={{ title: t('Add Supplier') }}/>
      <Stack.Screen name="[id]" options={{ title: t('Supplier Details') }}/>
      <Stack.Screen name="profile" options={{ title: t('My Profile') }}/>
    </Stack>);
}
