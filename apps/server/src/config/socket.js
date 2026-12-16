"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.io = void 0;
exports.initSocket = initSocket;
const socket_io_1 = require("socket.io");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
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
        socket.on('join_room', ({ room } = {}) => {
            if (typeof room === 'string' && room.trim()) {
                socket.join(room.trim());
            }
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
