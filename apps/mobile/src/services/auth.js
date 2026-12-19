import apiClient from '../api/client';

export const authService = {
    login: async (identifier, password, providerCategory, societyId, options = {}) => {
        const payload = options.loginMode === 'flat'
            ? { flatNumber: identifier, password, societyId }
            : { username: identifier, password, societyId };
        if (providerCategory) {
            payload.providerCategory = providerCategory;
        }
        if (options.expectedRole) {
            payload.expectedRole = options.expectedRole;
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
    getSecondaryMembers: async () => {
        const response = await apiClient.get('/api/v1/auth/secondary-members');
        return response.data;
    },
    createSecondaryMember: async (payload) => {
        const response = await apiClient.post('/api/v1/auth/secondary-members', payload);
        return response.data;
    },
    updateSecondaryMemberStatus: async (memberId, isActive) => {
        const response = await apiClient.patch(`/api/v1/auth/secondary-members/${memberId}/status`, { isActive });
        return response.data;
    },
    deleteSecondaryMember: async (memberId) => {
        const response = await apiClient.delete(`/api/v1/auth/secondary-members/${memberId}`);
        return response.data;
    },
};
