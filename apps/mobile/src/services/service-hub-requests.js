import apiClient from '../api/client';
export const createRequest = (data) => apiClient.post('/api/v1/services/requests', data);
export const getSeekerRequests = () => apiClient.get('/api/v1/services/requests/seeker');
export const getProviderRequests = () => apiClient.get('/api/v1/services/requests/provider');
export const getRequest = (id) => apiClient.get(`/api/v1/services/requests/${id}`);
export const respondToRequest = (id, data) => apiClient.patch(`/api/v1/services/requests/${id}/respond`, data);
export const updateRequestStatus = (id, status, rejectionReason) => apiClient.patch(`/api/v1/services/requests/${id}/status`, { status, rejectionReason });
export const cancelRequest = (id) => apiClient.delete(`/api/v1/services/requests/${id}/cancel`);
