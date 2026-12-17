import apiClient from '../api/client';

export const authService = {
    login: async (identifier, password, providerCategory, societyId, options = {}) => {
        const payload = options.loginMode === 'flat'
            ? { flatNumber: identifier, password, societyId }
            : { username: identifier, password, societyId };
        if (providerCategory) {
            payload.providerCategory = providerCategory;
        }
        const response = await apiClient.post('/api/v1/auth/login', payload);
        return response.data;
    },
    registerResident: async (payload) => {
        const response = await apiClient.post('/api/v1/auth/register', payload);
        return response.data;
    },
    registerPresident: async (payload) => {
        const response = await apiClient.post('/api/v1/auth/register-president', payload);
        return response.data;
    },
    getResidentRequests: async (status) => {
        const response = await apiClient.get('/api/v1/auth/resident-requests', {
            params: status ? { status } : undefined,
        });
        return response.data;
    },
    approveResidentRequest: async (userId) => {
        const response = await apiClient.post(`/api/v1/auth/resident-requests/${userId}/approve`, {});
        return response.data;
    },
    rejectResidentRequest: async (userId, reason) => {
        const response = await apiClient.post(`/api/v1/auth/resident-requests/${userId}/reject`, {
            reason: reason || undefined,
        });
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
