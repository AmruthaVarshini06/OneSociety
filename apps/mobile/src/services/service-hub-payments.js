import apiClient from '../api/client';
export const getSeekerPayments = () => apiClient.get('/api/v1/services/payments');
export const getProviderEarnings = () => apiClient.get('/api/v1/services/payments/earnings');
export const createServicePaymentOrder = (paymentId) => apiClient.post(`/api/v1/services/payments/${paymentId}/create-order`);
export const recordPayment = (paymentId, amountPaise, mode, offlineReference, rzpPayload) => apiClient.post(`/api/v1/services/payments/${paymentId}/pay`, {
    amountPaise,
    mode,
    offlineReference,
    ...(rzpPayload || {}),
});
export const confirmReceipt = (paymentId) => apiClient.post(`/api/v1/services/payments/${paymentId}/confirm-receipt`);
