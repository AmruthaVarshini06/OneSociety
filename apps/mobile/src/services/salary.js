import apiClient from '../api/client';

export const recordWatchmanSalary = (data) => apiClient.post('/api/v1/salary/watchman', data);
export const getGuardSalaryRecords = () => apiClient.get('/api/v1/salary/guard');
export const getSocietyGuards = () => apiClient.get('/api/v1/salary/guards');
