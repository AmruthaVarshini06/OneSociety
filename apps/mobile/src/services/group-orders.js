import apiClient from '../api/client';
export async function listGroupOrders(params) {
    const res = await apiClient.get('/api/v1/group-buying/orders', { params });
    return res.data;
}
export async function getGroupOrder(id) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${id}`);
    return res.data;
}
export async function createGroupOrder(payload) {
    const res = await apiClient.post('/api/v1/group-buying/orders', payload);
    return res.data;
}
export async function suggestGroupOrder(payload) {
    const res = await apiClient.post('/api/v1/group-buying/orders/suggest', payload);
    return res.data;
}
export async function listSuggestions() {
    const res = await apiClient.get('/api/v1/group-buying/orders/suggestions');
    return res.data;
}
export async function dismissSuggestion(id) {
    const res = await apiClient.delete(`/api/v1/group-buying/orders/suggestions/${id}`);
    return res.data;
}
export async function cancelGroupOrder(id, reason) {
    const res = await apiClient.patch(`/api/v1/group-buying/orders/${id}/cancel`, { reason });
    return res.data;
}
export async function getDemandSummary(id) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${id}/demand-summary`);
    return res.data;
}
export async function getMyDemand(orderId) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${orderId}/demand/me`);
    return res.data;
}
export async function upsertDemand(orderId, quantityWanted) {
    const res = await apiClient.put(`/api/v1/group-buying/orders/${orderId}/demand`, {
        quantityWanted,
    });
    return res.data;
}
export async function retractDemand(orderId) {
    const res = await apiClient.delete(`/api/v1/group-buying/orders/${orderId}/demand`);
    return res.data;
}
