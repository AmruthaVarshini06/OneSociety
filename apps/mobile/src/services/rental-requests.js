import apiClient from '../api/client';
export async function createItemRequest(payload) {
    const res = await apiClient.post('/api/v1/rentals/requests', payload);
    return res.data.data;
}
export async function listItemRequests(params) {
    const res = await apiClient.get('/api/v1/rentals/requests', { params });
    return res.data.data;
}
export async function getMyItemRequests() {
    const res = await apiClient.get('/api/v1/rentals/requests/mine');
    return res.data.data;
}
export async function getItemRequestById(id) {
    const res = await apiClient.get(`/api/v1/rentals/requests/${id}`);
    return res.data.data;
}
export async function dismissItemRequest(id) {
    await apiClient.post(`/api/v1/rentals/requests/${id}/dismiss`);
}
export async function cancelItemRequest(id) {
    await apiClient.post(`/api/v1/rentals/requests/${id}/cancel`);
}
export async function updateItemRequest(id, payload) {
    const res = await apiClient.patch(`/api/v1/rentals/requests/${id}`, payload);
    return res.data.data;
}
export async function makeItemOffer(requestId, payload) {
    const res = await apiClient.post(`/api/v1/rentals/requests/${requestId}/offers`, payload);
    return res.data.data;
}
export async function acceptItemOffer(requestId, offerId) {
    const res = await apiClient.post(`/api/v1/rentals/requests/${requestId}/offers/${offerId}/accept`);
    return res.data.data;
}
export async function withdrawItemOffer(requestId, offerId) {
    await apiClient.delete(`/api/v1/rentals/requests/${requestId}/offers/${offerId}`);
}
