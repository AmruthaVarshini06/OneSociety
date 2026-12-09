import apiClient from '../api/client';
export async function submitOffer(orderId, payload) {
    const res = await apiClient.put(`/api/v1/group-buying/orders/${orderId}/offers`, payload);
    return res.data;
}
export async function getMyOffer(orderId) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${orderId}/offers/mine`);
    return res.data;
}
export async function listOffers(orderId) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${orderId}/offers`);
    return res.data;
}
export async function selectOffer(orderId, offerId, note) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/offers/${offerId}/select`, { note });
    return res.data;
}
