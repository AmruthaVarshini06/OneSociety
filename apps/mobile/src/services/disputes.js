import apiClient from '../api/client';
export async function reportIssue(orderId, data) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/issues`, data);
    return res.data;
}
export async function listIssues(orderId) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${orderId}/issues`);
    return res.data;
}
export async function supplierRespondIssue(orderId, issueId, data) {
    const res = await apiClient.patch(`/api/v1/group-buying/orders/${orderId}/issues/${issueId}/respond`, data);
    return res.data;
}
export async function escalateIssue(orderId, issueId) {
    const res = await apiClient.patch(`/api/v1/group-buying/orders/${orderId}/issues/${issueId}/escalate`);
    return res.data;
}
export async function presidentResolveIssue(orderId, issueId, data) {
    const res = await apiClient.patch(`/api/v1/group-buying/orders/${orderId}/issues/${issueId}/resolve-president`, data);
    return res.data;
}
export async function submitRating(orderId, data) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/ratings`, data);
    return res.data;
}
export async function getMyRating(orderId) {
    const res = await apiClient.get(`/api/v1/group-buying/orders/${orderId}/ratings/mine`);
    return res.data;
}
export async function settleOrderEscrow(orderId) {
    const res = await apiClient.post(`/api/v1/group-buying/orders/${orderId}/settle`);
    return res.data;
}
