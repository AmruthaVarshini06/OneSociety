"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNotifications = getNotifications;
exports.markAsRead = markAsRead;
exports.markAllAsRead = markAllAsRead;
exports.deleteOne = deleteOne;
exports.clearAll = clearAll;
const svc = __importStar(require("./notification.service"));
async function getNotifications(req, res) {
    const isRead = req.query.isRead !== undefined ? req.query.isRead === 'true' : undefined;
    const page = req.query.page ? parseInt(req.query.page, 10) : 1;
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 30;
    const result = await svc.getUserNotifications(req.user.userId, { isRead, page, limit });
    res.json(result);
}
async function markAsRead(req, res) {
    const notification = await svc.markNotificationRead(req.params.id, req.user.userId);
    if (!notification) {
        res.status(404).json({ message: 'Notification not found' });
        return;
    }
    res.json({ message: 'Marked as read', notification });
}
async function markAllAsRead(req, res) {
    const count = await svc.markAllNotificationsRead(req.user.userId);
    res.json({ message: 'All notifications marked as read', modifiedCount: count });
}
async function deleteOne(req, res) {
    const deleted = await svc.deleteNotification(req.params.id, req.user.userId);
    if (!deleted) {
        res.status(404).json({ message: 'Notification not found' });
        return;
    }
    res.json({ message: 'Notification cleared' });
}
async function clearAll(req, res) {
    const count = await svc.clearAllNotifications(req.user.userId);
    res.json({ message: 'All notifications cleared', deletedCount: count });
}
