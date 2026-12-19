import apiClient from '../api/client';

export const societyService = {
    getStates: async () => {
        const response = await apiClient.get('/api/v1/society/directory/states');
        return response.data;
    },
    getCities: async (state) => {
        const response = await apiClient.get('/api/v1/society/directory/cities', { params: { state } });
        return response.data;
    },
    getSocieties: async (state, city) => {
        const response = await apiClient.get('/api/v1/society/directory/societies', {
            params: { state, city },
        });
        return response.data;
    },
};
