import apiClient from '../api/client';
export async function createSupplier(payload) {
    const res = await apiClient.post('/api/v1/group-buying/suppliers/register', payload);
    return res.data;
}
export async function listSuppliers(params) {
    const res = await apiClient.get('/api/v1/group-buying/suppliers', { params });
    return res.data;
}
export async function getSupplier(id) {
    const res = await apiClient.get(`/api/v1/group-buying/suppliers/${id}`);
    return res.data;
}
export async function verifySupplier(id, action, note) {
    const res = await apiClient.patch(`/api/v1/group-buying/suppliers/${id}/verify`, {
        action,
        note,
    });
    return res.data;
}
export async function getMyProfile() {
    const res = await apiClient.get('/api/v1/group-buying/suppliers/me');
    return res.data;
}
export async function updateMyProfile(payload) {
    const res = await apiClient.put('/api/v1/group-buying/suppliers/me/profile', payload);
    return res.data;
}
export async function deleteSupplier(id) {
    const res = await apiClient.delete(`/api/v1/group-buying/suppliers/${id}`);
    return res.data;
}
