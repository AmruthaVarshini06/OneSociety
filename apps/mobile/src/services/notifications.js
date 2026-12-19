import apiClient from '../api/client';
export async function getNotifications(params) {
    const res = await apiClient.get('/api/v1/notifications', { params });
    return res.data;
}
export async function markNotificationRead(id) {
    const res = await apiClient.patch(`/api/v1/notifications/${id}/read`);
    return res.data;
}
export async function markAllNotificationsRead() {
    const res = await apiClient.patch('/api/v1/notifications/read-all');
    return res.data;
}
export async function deleteNotification(id) {
    const res = await apiClient.delete(`/api/v1/notifications/${id}`);
    return res.data;
}
export async function clearAllNotifications() {
    const res = await apiClient.delete('/api/v1/notifications');
    return res.data;
}
