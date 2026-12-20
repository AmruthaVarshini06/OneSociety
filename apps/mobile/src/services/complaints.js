import { Platform } from 'react-native';
import apiClient from '../api/client';
import { getActivePdfLanguage } from '../utils/downloadPdf';
export const checkComplaintScope = (data) => apiClient.post('/api/v1/complaints/scope-check', data);
export const getSimilarComplaints = (data) => apiClient.post('/api/v1/complaints/similar', data);
export const submitComplaint = (data) => apiClient.post('/api/v1/complaints', data);
export const getComplaintsFeed = (params) => apiClient.get('/api/v1/complaints/feed', { params });
export const getClusterDetails = (id) => apiClient.get(`/api/v1/complaints/cluster/${id}`);
export const editComplaint = (id, data) => apiClient.put(`/api/v1/complaints/${id}/edit`, data);
export const withdrawComplaint = (id, reason) => apiClient.post(`/api/v1/complaints/${id}/withdraw`, { reason });
export const reopenIssue = (clusterId, data) => apiClient.post(`/api/v1/complaints/cluster/${clusterId}/reopen`, data);
export const confirmIssueFixed = (clusterId) => apiClient.post(`/api/v1/complaints/cluster/${clusterId}/confirm-fixed`);
export const getPresidentDashboard = () => apiClient.get('/api/v1/complaints/admin/dashboard');
export const getPresidentReports = () => apiClient.get('/api/v1/complaints/admin/reports');
export const downloadPresidentAuditReportPdf = (lang = getActivePdfLanguage()) => apiClient.get('/api/v1/complaints/admin/reports/pdf', {
    params: { lang },
    responseType: Platform.OS === 'web' ? 'blob' : 'arraybuffer',
});
export const markContacted = (clusterId, data) => apiClient.post(`/api/v1/complaints/admin/cluster/${clusterId}/contacted`, data);
export const startWorkInProgress = (clusterId, data) => apiClient.post(`/api/v1/complaints/admin/cluster/${clusterId}/work-in-progress`, data);
export const addProgressUpdate = (clusterId, data) => apiClient.post(`/api/v1/complaints/admin/cluster/${clusterId}/progress-update`, data);
export const markSolved = (clusterId, data) => apiClient.post(`/api/v1/complaints/admin/cluster/${clusterId}/solved`, data);
export const recordCost = (clusterId, data) => apiClient.post(`/api/v1/complaints/admin/cluster/${clusterId}/cost`, data);
export const createComplaintPaymentOrder = (clusterId, data) => apiClient.post(`/api/v1/complaints/admin/cluster/${clusterId}/payment-order`, data);
export const recordPayment = (clusterId, data) => apiClient.post(`/api/v1/complaints/admin/cluster/${clusterId}/payment`, data);
export const markOutOfScope = (clusterId, data) => apiClient.post(`/api/v1/complaints/admin/cluster/${clusterId}/out-of-scope`, data);
export const overridePriority = (clusterId, data) => apiClient.post(`/api/v1/complaints/admin/cluster/${clusterId}/override-priority`, data);
export const mergeClusters = (sourceClusterId, targetClusterId) => apiClient.post('/api/v1/complaints/admin/merge', { sourceClusterId, targetClusterId });
export const splitCluster = (data) => apiClient.post('/api/v1/complaints/admin/split', data);
export const hideSpamComplaint = (complaintId, reason) => apiClient.post(`/api/v1/complaints/admin/complaint/${complaintId}/spam`, { reason });
export const getSuggestedVendors = (category) => apiClient.get('/api/v1/complaints/vendors/suggested', { params: { category } });
export const getLocalVendors = () => apiClient.get('/api/v1/complaints/vendors/local');
export const createLocalVendor = (data) => apiClient.post('/api/v1/complaints/vendors/local', data);
export const updateLocalVendor = (id, data) => apiClient.put(`/api/v1/complaints/vendors/local/${id}`, data);
export const getBatchingSuggestions = () => apiClient.get('/api/v1/complaints/vendors/batching');
export const checkVendorClash = (vendorPhone, visitDate, clusterId) => apiClient.get('/api/v1/complaints/vendors/clash-check', {
    params: { vendorPhone, visitDate, clusterId },
});

// R3: AI Classification, Ratings, Worker Routing, SLA & Analytics
export const previewClassification = (data) => apiClient.post('/api/v1/complaints/classify-preview', data);
export const rateComplaint = (clusterId, data) => apiClient.post(`/api/v1/complaints/cluster/${clusterId}/rate`, data);

// Category-based Service Provider Worker Portal
export const getWorkerDashboard = () => apiClient.get('/api/v1/complaints/worker/dashboard');
export const acceptWorkerRequest = (clusterId) => apiClient.post(`/api/v1/complaints/worker/requests/${clusterId}/accept`);
export const rejectWorkerRequest = (clusterId, reason) => apiClient.post(`/api/v1/complaints/worker/requests/${clusterId}/reject`, { reason });

// President: Category-based Service Provider Registration & Management
export const listCategoryProviders = (category) => apiClient.get('/api/v1/complaints/admin/service-providers', { params: { category } });
export const registerCategoryProvider = (data) => apiClient.post('/api/v1/complaints/admin/service-providers', data);
export const updateCategoryProvider = (userId, data) => apiClient.patch(`/api/v1/complaints/admin/service-providers/${userId}`, data);

// President: SLA Configuration, Escalations & AI Evaluation
export const getSlaConfigs = () => apiClient.get('/api/v1/complaints/admin/sla-configs');
export const updateSlaConfig = (category, data) => apiClient.put(`/api/v1/complaints/admin/sla-configs/${encodeURIComponent(category)}`, data);
export const runSlaCheckNow = () => apiClient.post('/api/v1/complaints/admin/sla/check-now');
export const getSlaEscalations = () => apiClient.get('/api/v1/complaints/admin/sla/escalations');
export const correctAiCategory = (clusterId, category, reroute = true) => apiClient.post(`/api/v1/complaints/admin/cluster/${clusterId}/correct-category`, { category, reroute });
export const evaluateAiClassifier = (samples) => apiClient.post('/api/v1/complaints/admin/ai/evaluate', samples ? { samples } : {});
