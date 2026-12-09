import apiClient from '../api/client';
export const getVisits = (params) => apiClient.get('/api/v1/services/visits', { params });
export const confirmVisitByProvider = (id, notes) => apiClient.patch(`/api/v1/services/visits/${id}/confirm-provider`, { notes });
export const confirmVisitBySeeker = (id, notes) => apiClient.patch(`/api/v1/services/visits/${id}/confirm-seeker`, { notes });
export const markVisitNoShow = (id) => apiClient.patch(`/api/v1/services/visits/${id}/no-show`);
