import apiClient from '../api/client';
export async function getCatalog() {
    const res = await apiClient.get('/api/v1/rentals/items/catalog');
    return res.data.data;
}
export async function verifyPrice(payload) {
    const res = await apiClient.post('/api/v1/rentals/items/verify-price', payload);
    return res.data.data;
}
export async function createRentalItem(payload) {
    const res = await apiClient.post('/api/v1/rentals/items', payload);
    return res.data.data;
}
export async function listRentalItems(params) {
    const res = await apiClient.get('/api/v1/rentals/items', { params });
    return res.data.data;
}
export async function getMyRentalItems() {
    const res = await apiClient.get('/api/v1/rentals/items/my-items');
    return res.data.data;
}
export async function getRentalItem(id) {
    const res = await apiClient.get(`/api/v1/rentals/items/${id}`);
    return res.data.data;
}
export async function updateRentalItem(id, payload) {
    const res = await apiClient.patch(`/api/v1/rentals/items/${id}`, payload);
    return res.data.data;
}
export async function toggleItemAvailability(id, isAvailable) {
    const res = await apiClient.patch(`/api/v1/rentals/items/${id}/availability`, { isAvailable });
    return res.data.data;
}
export async function deleteRentalItem(id) {
    await apiClient.delete(`/api/v1/rentals/items/${id}`);
}
export async function escalateRentalItem(id, reason) {
    const res = await apiClient.post(`/api/v1/rentals/items/${id}/escalate`, { reason });
    return res.data.data;
}
export async function listPendingReviews() {
    const res = await apiClient.get('/api/v1/rentals/items/pending-reviews');
    return res.data.data;
}
export async function reviewRentalItem(id, decision, reason) {
    const res = await apiClient.post(`/api/v1/rentals/items/${id}/review`, { decision, reason });
    return res.data.data;
}
