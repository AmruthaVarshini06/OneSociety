import { Platform } from 'react-native';
import apiClient from '../api/client';
import { getActivePdfLanguage } from '../utils/downloadPdf';

export const recordWatchmanSalary = (data) => apiClient.post('/api/v1/salary/watchman', data);
export const getGuardSalaryRecords = () => apiClient.get('/api/v1/salary/guard');
export const getSocietyGuards = () => apiClient.get('/api/v1/salary/guards');
export const downloadSalaryReceiptPdf = (recordId, lang = getActivePdfLanguage()) => apiClient.get(`/api/v1/salary/records/${recordId}/receipt`, {
    params: { lang },
    responseType: Platform.OS === 'web' ? 'blob' : 'arraybuffer',
});
