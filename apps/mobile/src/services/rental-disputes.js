import apiClient from '../api/client';
export async function createDispute(bookingId, payload) {
    const res = await apiClient.post(`/api/v1/rentals/disputes/bookings/${bookingId}`, payload);
    return res.data.data;
}
export async function respondToDispute(bookingId, action, counterNote) {
    const res = await apiClient.post(`/api/v1/rentals/disputes/bookings/${bookingId}/respond`, { action, counterNote });
    return res.data.data;
}
export async function escalateDispute(bookingId) {
    const res = await apiClient.post(`/api/v1/rentals/disputes/bookings/${bookingId}/escalate`);
    return res.data.data;
}
export async function resolveDisputeByPresident(bookingId, payload) {
    const res = await apiClient.post(`/api/v1/rentals/disputes/bookings/${bookingId}/resolve-president`, payload);
    return res.data.data;
}
export async function getDisputeByBookingId(bookingId) {
    try {
        const res = await apiClient.get(`/api/v1/rentals/disputes/bookings/${bookingId}`);
        return res.data.data;
    }
    catch (err) {
        return null;
    }
}
export async function listPendingDisputes() {
    const res = await apiClient.get('/api/v1/rentals/disputes/pending');
    return res.data.data;
}
