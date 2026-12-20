import { Platform } from 'react-native';
import apiClient from '../api/client';
import { getActivePdfLanguage } from '../utils/downloadPdf';
export async function getMyCommitment(orderId) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${orderId}/commitments/mine`);
    return res.data;
}
export function downloadCommitmentReceiptPdf(orderId, lang = getActivePdfLanguage()) {
    return apiClient.get(`/api/v1/group-buying/orders/${orderId}/commitments/mine/receipt`, {
        params: { lang },
        responseType: Platform.OS === 'web' ? 'blob' : 'arraybuffer',
    });
}
export async function initiatePayment(orderId) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/commitments/mine/pay/initiate`);
    return res.data;
}
export async function confirmPayment(orderId, data) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/commitments/mine/pay/confirm`, data);
    return res.data;
}
export async function getCommitmentSummary(orderId) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${orderId}/commitments`);
    return res.data;
}
export async function openOrder(orderId) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/commitments/open`);
    return res.data;
}
export async function openPaymentWindow(orderId, paymentDeadlineHours = 48) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/commitments/open-payment`, { paymentDeadlineHours });
    return res.data;
}
export async function closePaymentWindow(orderId) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/commitments/close-payment`);
    return res.data;
}
