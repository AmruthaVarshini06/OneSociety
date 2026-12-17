import apiClient from '../api/client';
export const authService = {
    login: async (username, password, providerCategory, societyId) => {
        const payload = { username, password, societyId };
        if (providerCategory)
            payload.providerCategory = providerCategory;
        const response = await apiClient.post('/api/v1/auth/login', payload);
        return response.data;
    },
    getDemoAccounts: async (societyId) => {
        const response = await apiClient.get('/api/v1/auth/demo-accounts', { params: { societyId } });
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
