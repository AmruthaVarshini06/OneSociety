import axios from 'axios';
import { Platform } from 'react-native';
import { useAuthStore } from '../store/auth';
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
    if (accessToken && config.headers) {
        config.headers['Authorization'] = `Bearer ${accessToken}`;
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
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
        const { refreshToken, setTokens, clearAuth } = useAuthStore.getState();
        if (!refreshToken) {
            clearAuth();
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
            setTokens(newAccessToken, newRefreshToken);
            processQueue(null, newAccessToken);
            if (originalRequest.headers) {
                originalRequest.headers['Authorization'] = `Bearer ${newAccessToken}`;
            }
            return apiClient(originalRequest);
        }
        catch (refreshError) {
            processQueue(refreshError, null);
            clearAuth();
            return Promise.reject(refreshError);
        }
        finally {
            isRefreshing = false;
        }
    }
    return Promise.reject(error);
});
export default apiClient;
