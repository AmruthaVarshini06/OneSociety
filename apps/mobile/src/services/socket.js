import { Platform } from 'react-native';
import axios from 'axios';
import { io } from 'socket.io-client';
import { useAuthStore } from '../store/auth';

const SOCKET_URL = Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname === 'localhost'
    ? 'http://localhost:3000'
    : (process.env.EXPO_PUBLIC_SOCKET_URL ??
        process.env.EXPO_PUBLIC_API_URL ??
        'http://localhost:3000');

let socket = null;
let isRefreshingSocketToken = false;

async function refreshSocketToken() {
    if (isRefreshingSocketToken)
        return false;
    const { refreshToken, setTokens, clearAuth } = useAuthStore.getState();
    if (!refreshToken) {
        clearAuth();
        return false;
    }
    isRefreshingSocketToken = true;
    try {
        const res = await axios.post(`${SOCKET_URL}/api/v1/auth/refresh`, { refreshToken });
        const { accessToken: newAccessToken, refreshToken: newRefreshToken } = res.data;
        if (!newAccessToken) {
            clearAuth();
            return false;
        }
        setTokens(newAccessToken, newRefreshToken ?? refreshToken);
        return true;
    }
    catch {
        clearAuth();
        return false;
    }
    finally {
        isRefreshingSocketToken = false;
    }
}

export function getSocket() {
    const token = useAuthStore.getState().accessToken;
    if (socket) {
        if (!socket.connected && token) {
            socket.connect();
        }
        return socket;
    }
    socket = io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        auth: (cb) => {
            cb({ token: useAuthStore.getState().accessToken });
        },
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
    });
    socket.on('connect', () => {
        console.log('[Socket] Connected:', socket?.id);
    });
    socket.on('disconnect', (reason) => {
        console.log('[Socket] Disconnected:', reason);
    });
    socket.on('connect_error', async (err) => {
        const msg = err?.message || '';
        console.warn('[Socket] Connection error:', msg);
        if (msg.toLowerCase().includes('token')) {
            const refreshed = await refreshSocketToken();
            if (refreshed && socket) {
                socket.connect();
            }
            else {
                disconnectSocket();
            }
        }
    });
    return socket;
}

export function disconnectSocket() {
    if (socket) {
        socket.disconnect();
        socket = null;
        console.log('[Socket] Disconnected and cleared.');
    }
}

export function joinRoom(room) {
    const s = getSocket();
    s.emit('join_room', { room });
    console.log('[Socket] Joined room:', room);
}

export function leaveRoom(room) {
    if (socket) {
        socket.emit('leave_room', { room });
        console.log('[Socket] Left room:', room);
    }
}
