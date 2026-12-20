import { Platform } from 'react-native';
import apiClient from '../api/client';
import { getActivePdfLanguage } from '../utils/downloadPdf';
export async function previewBookingCharge(itemId, billingUnit, bookedUnits) {
    const res = await apiClient.post('/api/v1/rentals/bookings/preview', { itemId, billingUnit, bookedUnits });
    return res.data.data;
}
export async function createBooking(payload) {
    const res = await apiClient.post('/api/v1/rentals/bookings', payload);
    return res.data.data;
}
export async function respondToBooking(id, action, declineReason) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/respond`, { action, declineReason });
    return res.data.data;
}
export async function createBookingPaymentOrder(id) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/create-order`);
    return res.data.data;
}
export async function payForBooking(id, payload) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/pay`, payload || { paymentId: 'mock_payment' });
    return res.data.data;
}
export async function cancelBooking(id) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/cancel`);
    return res.data.data;
}
export async function listBookings(params) {
    const res = await apiClient.get('/api/v1/rentals/bookings', { params });
    return res.data.data;
}
export async function getBookingById(id) {
    const res = await apiClient.get(`/api/v1/rentals/bookings/${id}`);
    return res.data.data;
}
export async function uploadPickupPhotos(id, photos) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/pickup-photos`, { photos });
    return res.data.data;
}
export async function confirmHandover(id, ownerPhotos) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/confirm-handover`, { ownerPhotos });
    return res.data.data;
}
export async function requestExtension(id, additionalUnits) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/request-extension`, { additionalUnits });
    return res.data.data;
}
export async function respondExtension(id, action) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/respond-extension`, { action });
    return res.data.data;
}
export async function payExtension(id) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/pay-extension`, { paymentId: 'mock_payment' });
    return res.data.data;
}
export async function uploadReturnPhotos(id, photos) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/return-photos`, { photos });
    return res.data.data;
}
export async function getReturnSummary(id) {
    const res = await apiClient.get(`/api/v1/rentals/bookings/${id}/return-summary`);
    return res.data.data;
}
export async function confirmReturn(id, condition, notes) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/confirm-return`, { condition, notes });
    return res.data.data;
}
export async function payOvertime(id, method) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/pay-overtime`, { method, paymentId: 'mock_payment' });
    return res.data.data;
}
export async function renterConfirmReturn(id, satisfactionNotes) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/renter-confirm`, { satisfactionNotes });
    return res.data.data;
}
export async function settleBooking(id) {
    const res = await apiClient.post(`/api/v1/rentals/bookings/${id}/settle`);
    return res.data.data;
}
export function downloadRentalReceiptPdf(id, lang = getActivePdfLanguage()) {
    return apiClient.get(`/api/v1/rentals/bookings/${id}/receipt`, {
        params: { lang },
        responseType: Platform.OS === 'web' ? 'blob' : 'arraybuffer',
    });
}
