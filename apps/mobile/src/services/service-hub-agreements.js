import apiClient from '../api/client';
export const getAgreement = (id) => apiClient.get(`/api/v1/services/agreements/${id}`);
export const proposeRevision = (id, newPricePaise, reason) => apiClient.post(`/api/v1/services/agreements/${id}/propose-revision`, { newPricePaise, reason });
export const respondToRevision = (id, action) => apiClient.patch(`/api/v1/services/agreements/${id}/revision-response`, { action });
export const terminateAgreement = (id, reason, noticeDays) => apiClient.post(`/api/v1/services/agreements/${id}/terminate`, { reason, noticeDays });
export const completeAgreement = (id) => apiClient.post(`/api/v1/services/agreements/${id}/complete`);
