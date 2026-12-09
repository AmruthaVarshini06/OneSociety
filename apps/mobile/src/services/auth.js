import apiClient from '../api/client';
export const authService = {
    login: async (username, password) => {
        const response = await apiClient.post('/api/v1/auth/login', { username, password });
        return response.data;
    },
    refresh: async (refreshToken) => {
        const response = await apiClient.post('/api/v1/auth/refresh', { refreshToken });
        return response.data;
    },
    logout: async () => {
        await apiClient.post('/api/v1/auth/logout');
    },
    changePassword: async (currentPassword, newPassword) => {
        await apiClient.post('/api/v1/auth/change-password', {
            currentPassword,
            newPassword,
        });
    },
    updateFcmToken: async (fcmToken) => {
        await apiClient.post('/api/v1/auth/fcm-token', { fcmToken });
    },
};
