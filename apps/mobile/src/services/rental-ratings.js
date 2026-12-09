import apiClient from '../api/client';
export async function submitRating(bookingId, payload) {
    const res = await apiClient.post(`/api/v1/rentals/ratings/bookings/${bookingId}`, payload);
    return res.data.data;
}
export async function getRatingsForBooking(bookingId) {
    const res = await apiClient.get(`/api/v1/rentals/ratings/bookings/${bookingId}`);
    return res.data.data;
}
export async function getRatingsForItem(itemId) {
    const res = await apiClient.get(`/api/v1/rentals/ratings/items/${itemId}`);
    return res.data.data;
}
