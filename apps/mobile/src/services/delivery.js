import apiClient from '../api/client';
export async function dispatchOrder(orderId, data) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/delivery/dispatch`, data);
    return res.data;
}
export async function getDeliveryManifest(orderId) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${orderId}/delivery/manifest`);
    return res.data;
}
export async function acceptGateManifest(orderId, data) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/delivery/gate/accept`, data);
    return res.data;
}
export async function getGatePickups(orderId) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${orderId}/delivery/gate/pickups`);
    return res.data;
}
export async function getMyDeliveryPass(orderId) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${orderId}/delivery/pass/mine`);
    return res.data;
}
export async function verifyDeliveryQr(orderId, qrToken) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/delivery/verify-qr`, {
        qrToken,
    });
    return res.data;
}
export async function requestOtpFallback(orderId, flatId) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/delivery/request-otp`, {
        flatId,
    });
    return res.data;
}
export async function verifyOtpFallback(orderId, data) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/delivery/verify-otp`, data);
    return res.data;
}
