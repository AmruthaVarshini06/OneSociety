"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.io = void 0;
exports.initSocket = initSocket;
const socket_io_1 = require("socket.io");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const supabase_1 = require("./supabase");
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function isAuthorizedChatRoom(requestId, userId, societyId) {
    if (!UUID_REGEX.test(requestId)) {
        return false;
    }
    const reqRes = await (0, supabase_1.query)(`SELECT 1 FROM service_requests
       WHERE id = $1 AND society_id = $2 AND (seeker_id = $3 OR provider_user_id = $3)
       LIMIT 1`, [requestId, societyId, userId]);
    if (reqRes.rows.length > 0) {
        return true;
    }
    const agreeRes = await (0, supabase_1.query)(`SELECT 1 FROM service_agreements
       WHERE id = $1 AND society_id = $2 AND (seeker_id = $3 OR provider_user_id = $3)
       LIMIT 1`, [requestId, societyId, userId]);
    return agreeRes.rows.length > 0;
}
function initSocket(httpServer) {
    exports.io = new socket_io_1.Server(httpServer, {
        cors: {
            origin: '*',
            methods: ['GET', 'POST'],
        },
    });
    exports.io.use((socket, next) => {
        const token = socket.handshake.auth?.token;
        if (!token) {
            return next(new Error('Authentication token missing'));
        }
        const secret = process.env.JWT_ACCESS_SECRET;
        if (!secret) {
            return next(new Error('Server misconfiguration'));
        }
        try {
            const payload = jsonwebtoken_1.default.verify(token, secret);
            socket.data.userId = payload.userId;
            socket.data.societyId = payload.societyId;
            socket.data.role = payload.role;
            next();
        }
        catch {
            next(new Error('Invalid or expired token'));
        }
    });
    exports.io.on('connection', (socket) => {
        const { userId, societyId } = socket.data;
        socket.join(`society:${societyId}`);
        socket.join(`user:${userId}`);
        console.info(`[SOCKET] User ${userId} connected (society: ${societyId})`);
        socket.on('join_room', async ({ room } = {}) => {
            if (typeof room !== 'string') {
                return;
            }
            const trimmed = room.trim();
            if (!trimmed) {
                return;
            }
            // Own user/society rooms are joined automatically on connect; only allow authorized chat rooms.
            if (trimmed === `society:${societyId}` || trimmed === `user:${userId}`) {
                socket.join(trimmed);
                return;
            }
            if (trimmed.startsWith('chat:')) {
                const requestId = trimmed.slice('chat:'.length);
                try {
                    const allowed = await isAuthorizedChatRoom(requestId, userId, societyId);
                    if (allowed) {
                        socket.join(trimmed);
                    }
                    else {
                        console.warn(`[SOCKET] Denied unauthorized room join by ${userId}: ${trimmed}`);
                    }
                }
                catch {
                    console.warn(`[SOCKET] Error verifying room join for ${userId}: ${trimmed}`);
                }
                return;
            }
            console.warn(`[SOCKET] Blocked unauthorized room join by ${userId}: ${trimmed}`);
        });
        socket.on('leave_room', ({ room } = {}) => {
            if (typeof room === 'string' && room.trim()) {
                socket.leave(room.trim());
            }
        });
        socket.on('disconnect', (reason) => {
            console.info(`[SOCKET] User ${userId} disconnected: ${reason}`);
        });
    });
    return exports.io;
}
