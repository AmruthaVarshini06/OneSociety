import apiClient from '../api/client';
export const listProviders = (filters) => apiClient.get('/api/v1/services/providers', { params: filters });
export const getProvider = (id) => apiClient.get(`/api/v1/services/providers/${id}`);
export const registerInternal = (data) => apiClient.post('/api/v1/services/providers/register-internal', data);
export const updateProfile = (id, data) => apiClient.patch(`/api/v1/services/providers/${id}`, data);
export const uploadDocument = (id, formData) => apiClient.post(`/api/v1/services/providers/${id}/documents`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
});
export const getDocuments = (id) => apiClient.get(`/api/v1/services/providers/${id}/documents`);
export const reviewProvider = (id, data) => apiClient.post(`/api/v1/services/providers/${id}/review`, data);
export const suspendProvider = (id, reason) => apiClient.post(`/api/v1/services/providers/${id}/suspend`, { reason });
export const reactivateProvider = (id) => apiClient.post(`/api/v1/services/providers/${id}/reactivate`);
export const convertToPermanent = (id) => apiClient.post(`/api/v1/services/providers/${id}/convert-permanent`);
export const createExternalProvider = (data) => apiClient.post('/api/v1/services/providers/create-external', data);
export const getMyOfferings = () => apiClient.get('/api/v1/services/providers/my-offerings');
export const createOffering = (data) => apiClient.post('/api/v1/services/providers/offerings', data);
export const updateOffering = (id, data) => apiClient.patch(`/api/v1/services/providers/offerings/${id}`, data);
export const toggleOfferingActive = (id, isActive) => apiClient.patch(`/api/v1/services/providers/offerings/${id}/toggle`, { isActive });
export const deleteOffering = (id) => apiClient.delete(`/api/v1/services/providers/offerings/${id}`);
export const getMyProviderDashboard = () => apiClient.get('/api/v1/services/providers/me/dashboard');
export const updateMyAvailability = (availability, workingHours) => apiClient.patch('/api/v1/services/providers/me/availability', { availability, workingHours });
