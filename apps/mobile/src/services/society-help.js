import { Platform } from 'react-native';
import apiClient from '../api/client';
import { getActivePdfLanguage } from '../utils/downloadPdf';
export const getMyFamilyPass = () => apiClient.get('/api/v1/society-help/gate/passes/family');
export const generateResidentQrPass = (ttlSeconds) => apiClient.post('/api/v1/society-help/gate/passes/resident-qr', { ttlSeconds });
export const getMyPresidentPass = () => apiClient.get('/api/v1/society-help/gate/passes/president');
export const getMyProviderPass = () => apiClient.get('/api/v1/society-help/gate/passes/provider');
export const listMyPasses = () => apiClient.get('/api/v1/society-help/gate/passes/my-passes');
export const createVisitorPass = (data) => apiClient.post('/api/v1/society-help/gate/passes/visitor', data);
export const getVisitorPassByCode = (passCode) => apiClient.get(`/api/v1/society-help/gate/passes/code/${passCode}`);
export const revokePass = (passId, reason) => apiClient.post(`/api/v1/society-help/gate/passes/${passId}/revoke`, { reason });
export const scanPass = (passCode) => apiClient.post('/api/v1/society-help/gate/scan', { passCode });
export const confirmScan = (data) => apiClient.post('/api/v1/society-help/gate/scan/confirm', data);
export const getGateScanLogs = (status = 'ALL', limit = 25) => apiClient.get('/api/v1/society-help/gate/scan/logs', { params: { status, limit } });
export const getLiveGateDashboard = () => apiClient.get('/api/v1/society-help/gate/dashboard');
export const logManualVisitor = (data) => apiClient.post('/api/v1/society-help/gate/manual-visitor', data);
export const markManualVisitorExit = (logId) => apiClient.post(`/api/v1/society-help/gate/manual-visitor/${logId}/exit`, {});
export const getCurrentlyInside = () => apiClient.get('/api/v1/society-help/gate/inside');
// Shared society-help service: fetch active security guards for shift handover selection
export const getSecurityGuards = async () => {
    const res = await apiClient.get('/api/v1/society/members');
    const members = Array.isArray(res.data) ? res.data : [];
    return {
        ...res,
        data: members.filter((m) => m.role === 'guard'),
    };
};
export const getHandovers = () => apiClient.get('/api/v1/society-help/gate/handover');
export const recordHandover = (data) => apiClient.post('/api/v1/society-help/gate/handover', data);
export const markHandoverRead = (handoverId) => apiClient.post(`/api/v1/society-help/gate/handover/${handoverId}/read`, {});
export const resolveVisitorPhotoUrl = (photoUrl) => {
    if (!photoUrl)
        return null;
    if (String(photoUrl).startsWith('/')) {
        return `${apiClient.defaults.baseURL}${photoUrl}`;
    }
    return photoUrl;
};
export const uploadImage = (dataUrl, folder = 'visitors') => apiClient.post('/api/v1/uploads', { dataUrl, folder });
export const createVisitorRequest = (data) => apiClient.post('/api/v1/society-help/gate/visitor-requests', data);
export const listVisitorRequests = (params = {}) => apiClient.get('/api/v1/society-help/gate/visitor-requests', { params });
export const getVisitorRequestDetail = (requestId) => apiClient.get(`/api/v1/society-help/gate/visitor-requests/${requestId}`);
export const approveVisitorRequest = (requestId, notes) => apiClient.post(`/api/v1/society-help/gate/visitor-requests/${requestId}/approve`, { notes });
export const rejectVisitorRequest = (requestId, notes) => apiClient.post(`/api/v1/society-help/gate/visitor-requests/${requestId}/reject`, { notes });
export const confirmVisitorEntry = (requestId) => apiClient.post(`/api/v1/society-help/gate/visitor-requests/${requestId}/entry`, {});
export const confirmVisitorExit = (requestId) => apiClient.post(`/api/v1/society-help/gate/visitor-requests/${requestId}/exit`, {});
export const emergencyOverrideVisitor = (requestId, reason) => apiClient.post(`/api/v1/society-help/gate/visitor-requests/${requestId}/override`, { reason });
export const getMaintenancePlan = () => apiClient.get('/api/v1/society-help/maintenance/plan');
export const getMaintenanceAccounts = () => apiClient.get('/api/v1/society-help/maintenance/accounts');
export const getMaintenanceDues = (month) => apiClient.get('/api/v1/society-help/maintenance/dues', {
    params: { month },
});
export const payMaintenanceDue = (dueId, amountPaise) => apiClient.post(`/api/v1/society-help/maintenance/dues/${dueId}/pay`, {
    amountPaise,
});
export const createMaintenanceRazorpayOrder = (dueId) => apiClient.post(`/api/v1/society-help/maintenance/dues/${dueId}/create-order`, {});
export const verifyMaintenanceRazorpayPayment = (dueId, data) => apiClient.post(`/api/v1/society-help/maintenance/dues/${dueId}/verify-payment`, data);
export const downloadDueReceiptPdf = (dueId, lang = getActivePdfLanguage()) => apiClient.get(`/api/v1/society-help/maintenance/dues/${dueId}/receipt`, {
    params: { lang },
    responseType: Platform.OS === 'web' ? 'blob' : 'arraybuffer',
});
export const downloadMonthlyStatementPdf = (month, lang = getActivePdfLanguage()) => apiClient.get('/api/v1/society-help/maintenance/statement', {
    params: month ? { month, lang } : { lang },
    responseType: Platform.OS === 'web' ? 'blob' : 'arraybuffer',
});
export const recordOfflineMaintenancePayment = (dueId, data) => apiClient.post(`/api/v1/society-help/maintenance/dues/${dueId}/offline`, data);
export const recordExpense = (data) => apiClient.post('/api/v1/society-help/maintenance/expenses', data);
export const recordOtherIncome = (data) => apiClient.post('/api/v1/society-help/maintenance/incomes', data);
export const linkComplaintExpense = (complaintClusterId) => apiClient.post('/api/v1/society-help/maintenance/expenses/link-complaint', {
    complaintClusterId,
});
export const raiseExpenseQuery = (ledgerEntryId, question) => apiClient.post(`/api/v1/society-help/maintenance/ledger/${ledgerEntryId}/query`, {
    question,
});
export const getExpenseQueries = (ledgerEntryId) => apiClient.get(`/api/v1/society-help/maintenance/ledger/${ledgerEntryId}/queries`);
export const replyExpenseQuery = (queryId, answer) => apiClient.post(`/api/v1/society-help/maintenance/queries/${queryId}/reply`, {
    answer,
});
export const createCommunityEvent = (data) => apiClient.post('/api/v1/society-help/events', data);
export const getEventsDashboard = () => apiClient.get('/api/v1/society-help/events/dashboard');
export const addPresidentEventNote = (eventId, note) => apiClient.post(`/api/v1/society-help/events/${eventId}/note`, { note });
export const triggerEmergencyAlert = (notes) => apiClient.post('/api/v1/society-help/emergency/trigger', { notes });
export const acknowledgeEmergencyAlert = (alertId, notes) => apiClient.post(`/api/v1/society-help/emergency/${alertId}/ack`, {
    notes,
});
export const cancelEmergencyAlert = (alertId, reason) => apiClient.post(`/api/v1/society-help/emergency/${alertId}/cancel`, { reason });
export const getActiveEmergencyAlerts = () => apiClient.get('/api/v1/society-help/emergency/active');
export const getEmergencyAlertHistory = (limit) => apiClient.get('/api/v1/society-help/emergency/history', {
    params: { limit },
});
