import { Stack, router } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

export default function OffersLayout() {
    const { t } = useTranslation();
    const handleBack = (canGoBack) => {
        if (canGoBack || router.canGoBack()) {
            router.back();
            return;
        }
        router.replace('/(app)/group-orders');
    };
    return (<Stack screenOptions={{
            headerLeft: ({ canGoBack }) => (<TouchableOpacity onPress={() => handleBack(canGoBack)} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <Ionicons name="arrow-back" size={24} color="#0F172A"/>
              </TouchableOpacity>),
        }}>
      <Stack.Screen name="submit" options={{ title: t('Submit Offer') }}/>
      <Stack.Screen name="mine" options={{ title: t('My Offer') }}/>
      <Stack.Screen name="list" options={{ title: t('All Offers') }}/>
    </Stack>);
}
