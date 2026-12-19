import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
const authStorage = createJSONStorage(() => (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage
    ? window.localStorage
    : AsyncStorage));
import { resetLanguageToDefault } from '../i18n';
export const useAuthStore = create()(persist((set) => ({
    accessToken: null,
    refreshToken: null,
    user: null,
    selectedSociety: null,
    hasHydrated: Platform.OS === 'web',
    setHasHydrated: (val) => set({ hasHydrated: val }),
    setTokens: (access, refresh) => set({ accessToken: access, refreshToken: refresh }),
    setUser: (user) => set({ user }),
    setSelectedSociety: (society) => set({ selectedSociety: society }),
    clearAuth: async () => {
        set({ accessToken: null, refreshToken: null, user: null });
        await resetLanguageToDefault();
    },
}), {
    name: 'auth-storage',
    storage: authStorage,
    onRehydrateStorage: () => (state) => {
        if (state) {
            state.setHasHydrated(true);
        }
        else {
            useAuthStore.setState({ hasHydrated: true });
        }
    },
}));
