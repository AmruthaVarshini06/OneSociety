import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
export const useAuthStore = create()(persist((set) => ({
    accessToken: null,
    refreshToken: null,
    user: null,
    setTokens: (access, refresh) => set({ accessToken: access, refreshToken: refresh }),
    setUser: (user) => set({ user }),
    clearAuth: () => set({ accessToken: null, refreshToken: null, user: null }),
}), {
    name: 'auth-storage',
    storage: createJSONStorage(() => AsyncStorage),
}));
