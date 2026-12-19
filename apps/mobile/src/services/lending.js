import apiClient from '../api/client';

export const listLendingItems = (params) => apiClient.get('/api/v1/rentals/lending/items', { params });
export const createLendingItem = (data) => apiClient.post('/api/v1/rentals/lending/items', data);
export const toggleLendingItemAvailability = (id, isAvailable) =>
    apiClient.patch(`/api/v1/rentals/lending/items/${id}/availability`, { isAvailable });
export const requestToBorrowItem = (id, data) => apiClient.post(`/api/v1/rentals/lending/items/${id}/request`, data);
export const getMyLendingDashboard = () => apiClient.get('/api/v1/rentals/lending/dashboard');
export const respondToBorrowRequest = (requestId, decision, rejectionReason) =>
    apiClient.post(`/api/v1/rentals/lending/requests/${requestId}/respond`, { decision, rejectionReason });
export const confirmBorrowItemReturned = (requestId, notes) =>
    apiClient.post(`/api/v1/rentals/lending/requests/${requestId}/confirm-return`, { notes });
export const runLendingRemindersNow = (referenceDate) =>
    apiClient.post('/api/v1/rentals/lending/reminders/run-now', referenceDate ? { referenceDate } : {});
