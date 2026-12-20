import axios from 'axios';
import { Platform } from 'react-native';
import { useAuthStore } from '../store/auth';
import i18next, { normalizeLocale, translateServerMessage } from '../i18n';
const BASE_URL = Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname === 'localhost'
    ? 'http://localhost:3000'
    : (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000');
const apiClient = axios.create({
    baseURL: BASE_URL,
    timeout: 15000,
    headers: {
        'Content-Type': 'application/json',
    },
});
apiClient.interceptors.request.use((config) => {
    const { accessToken } = useAuthStore.getState();
    const activeLang = normalizeLocale(i18next.language);
    if (config.headers) {
        config.headers['x-language'] = activeLang;
        config.headers['Accept-Language'] = activeLang;
        if (accessToken) {
            config.headers['Authorization'] = `Bearer ${accessToken}`;
        }
    }
    return config;
}, (error) => Promise.reject(error));
let isRefreshing = false;
let failedQueue = [];
function processQueue(error, token = null) {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        }
        else {
            prom.resolve(token);
        }
    });
    failedQueue = [];
}
function normalizeIds(val, seen = new WeakSet()) {
    if (!val || typeof val !== 'object')
        return val;
    if ((typeof Blob !== 'undefined' && val instanceof Blob) ||
        (typeof ArrayBuffer !== 'undefined' && (val instanceof ArrayBuffer || ArrayBuffer.isView(val)))) {
        return val;
    }
    if (seen.has(val))
        return val;
    seen.add(val);
    if (Array.isArray(val)) {
        for (let i = 0; i < val.length; i++) {
            normalizeIds(val[i], seen);
        }
        return val;
    }
    if (val.id !== undefined && val._id === undefined) {
        val._id = val.id;
    }
    else if (val._id !== undefined && val.id === undefined) {
        val.id = val._id;
    }
    for (const k of Object.keys(val)) {
        const child = val[k];
        if (child && typeof child === 'object') {
            normalizeIds(child, seen);
        }
    }
    return val;
}
apiClient.interceptors.response.use((response) => {
    if (response && response.data) {
        normalizeIds(response.data);
    }
    return response;
}, async (error) => {
    const responseData = error.response?.data;
    if (error.response?.status === 422 && Array.isArray(responseData?.errors)) {
        const fieldErrors = {};
        for (const item of responseData.errors) {
            const key = item?.field || item?.path;
            if (key && item?.message && !fieldErrors[key]) {
                fieldErrors[key] = item.message;
            }
        }
        error.fieldErrors = fieldErrors;
    }
    const firstValidationMsg = Array.isArray(responseData?.errors) && responseData.errors[0]?.message
        ? responseData.errors[0].message
        : null;
    const rawMessage = (error.response?.status === 422 && firstValidationMsg)
        ? firstValidationMsg
        : typeof responseData?.message === 'string'
            ? responseData.message
            : typeof responseData?.error === 'string'
                ? responseData.error
                : error.message;
    const localizedMessage = translateServerMessage(rawMessage);
    if (responseData && typeof responseData === 'object') {
        if (typeof responseData.message === 'string') {
            responseData.message = translateServerMessage(responseData.message);
        }
        if (typeof responseData.error === 'string') {
            responseData.error = translateServerMessage(responseData.error);
        }
    }
    if (typeof error.message === 'string') {
        error.message = localizedMessage;
    }
    const originalRequest = error.config;
    const isPublicAuthUrl = ['/auth/login', '/auth/register', '/auth/forgot-password', '/auth/reset-password']
        .some((path) => originalRequest?.url?.includes(path));
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isPublicAuthUrl) {
        const { refreshToken, setTokens, clearAuth } = useAuthStore.getState();
        if (!refreshToken) {
            await clearAuth();
            return Promise.reject(error);
        }
        if (isRefreshing) {
            return new Promise((resolve, reject) => {
                failedQueue.push({ resolve, reject });
            }).then((token) => {
                if (originalRequest.headers) {
                    originalRequest.headers['Authorization'] = `Bearer ${token}`;
                }
                return apiClient(originalRequest);
            });
        }
        originalRequest._retry = true;
        isRefreshing = true;
        try {
            const response = await axios.post(`${BASE_URL}/api/v1/auth/refresh`, {
                refreshToken,
            });
            const { accessToken: newAccessToken, refreshToken: newRefreshToken } = response.data;
            setTokens(newAccessToken, newRefreshToken ?? refreshToken);
            processQueue(null, newAccessToken);
            if (originalRequest.headers) {
                originalRequest.headers['Authorization'] = `Bearer ${newAccessToken}`;
            }
            return apiClient(originalRequest);
        }
        catch (refreshError) {
            processQueue(refreshError, null);
            await clearAuth();
            return Promise.reject(refreshError);
        }
        finally {
            isRefreshing = false;
        }
    }
    return Promise.reject(error);
});
export default apiClient;
