"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendNotification = sendNotification;
exports.sendSocietyNotification = sendSocietyNotification;
exports.getUserNotifications = getUserNotifications;
exports.markNotificationRead = markNotificationRead;
exports.markAllNotificationsRead = markAllNotificationsRead;
const supabase_1 = require("../../config/supabase");
const whatsapp_mock_1 = require("./adapters/whatsapp.mock");
const expo_push_1 = require("./adapters/expo.push");
const auth_service_1 = require("../auth/auth.service");
const socket_1 = require("../../config/socket");
function mapRow(row) {
    return {
        id: row.id,
        userId: row.user_id,
        societyId: row.society_id,
        title: row.title,
        body: row.body,
        type: row.type,
        referenceId: row.reference_id,
        data: row.data || {},
        isRead: row.is_read,
        createdAt: row.created_at,
    };
}
async function sendNotification(userId, title, body, type, referenceId, data) {
    try {
        const uid = userId ? userId.toString() : '';
        const refId = referenceId ? referenceId.toString() : null;
        const userRes = await (0, supabase_1.query)('SELECT id, society_id, username, phone FROM users WHERE id = $1', [uid]);
        if (userRes.rows.length === 0) {
            console.warn(`[NOTIFICATION] User not found: ${uid}`);
            return null;
        }
        const user = userRes.rows[0];
        const insertRes = await (0, supabase_1.query)(`INSERT INTO notifications (user_id, society_id, title, body, type, reference_id, data, is_read)
       VALUES ($1, $2, $3, $4, $5, $6, $7, false)
       RETURNING *`, [uid, user.society_id, title, body, type, refId, JSON.stringify(data || {})]);
        const notif = mapRow(insertRes.rows[0]);
        if (socket_1.io) {
            socket_1.io.to(`user:${uid}`).emit('notification:new', notif);
        }
        (0, whatsapp_mock_1.sendWhatsApp)(user.phone || user.username, `[OneSociety] ${title}: ${body}`);
        if (user.phone) {
            (0, whatsapp_mock_1.sendSms)(user.phone, `[OneSociety] ${title}: ${body}`);
        }
        const pushToken = await (0, auth_service_1.getUserPushToken)(uid);
        if (pushToken) {
            await (0, expo_push_1.sendExpoPush)(pushToken, title, body, { type, referenceId: refId, ...(data || {}) });
        }
        return notif;
    }
    catch (err) {
        console.error('[NOTIFICATION] Failed to send notification:', err);
        return null;
    }
}
async function sendSocietyNotification(societyId, title, body, type, referenceId, data) {
    try {
        const socId = societyId ? societyId.toString() : '';
        const refId = referenceId ? referenceId.toString() : null;
        const usersRes = await (0, supabase_1.query)('SELECT id, username FROM users WHERE society_id = $1 AND is_active = true', [socId]);
        for (const u of usersRes.rows) {
            await (0, supabase_1.query)(`INSERT INTO notifications (user_id, society_id, title, body, type, reference_id, data, is_read)
         VALUES ($1, $2, $3, $4, $5, $6, $7, false)`, [u.id, socId, title, body, type, refId, JSON.stringify(data || {})]);
        }
        if (socket_1.io) {
            socket_1.io.to(`society:${socId}`).emit('notification:society', {
                title,
                body,
                type,
                referenceId: refId,
                data,
            });
        }
        (0, whatsapp_mock_1.sendWhatsApp)(`Society Group (${socId})`, `[OneSociety Broadcast] ${title}: ${body}`);
        const tokens = [];
        for (const u of usersRes.rows) {
            const t = await (0, auth_service_1.getUserPushToken)(u.id);
            if (t)
                tokens.push(t);
        }
        if (tokens.length > 0) {
            await (0, expo_push_1.sendExpoPush)(tokens, title, body, { type, referenceId: refId, ...(data || {}) });
        }
    }
    catch (err) {
        console.error('[NOTIFICATION] Failed to broadcast society notification:', err);
    }
}
async function getUserNotifications(userId, options) {
    const page = options?.page ?? 1;
    const limit = options?.limit ?? 30;
    const offset = (page - 1) * limit;
    let queryText = 'SELECT * FROM notifications WHERE user_id = $1';
    const queryParams = [userId];
    if (options?.isRead !== undefined) {
        queryParams.push(options.isRead);
        queryText += ` AND is_read = $${queryParams.length}`;
    }
    queryText += ` ORDER BY created_at DESC LIMIT $${queryParams.length + 1} OFFSET $${queryParams.length + 2}`;
    queryParams.push(limit, offset);
    const [itemsRes, totalRes, unreadRes] = await Promise.all([
        (0, supabase_1.query)(queryText, queryParams),
        (0, supabase_1.query)('SELECT COUNT(*) as count FROM notifications WHERE user_id = $1', [userId]),
        (0, supabase_1.query)('SELECT COUNT(*) as count FROM notifications WHERE user_id = $1 AND is_read = false', [userId]),
    ]);
    return {
        notifications: itemsRes.rows.map(mapRow),
        unreadCount: parseInt(unreadRes.rows[0].count, 10),
        total: parseInt(totalRes.rows[0].count, 10),
        page,
        limit,
    };
}
async function markNotificationRead(notificationId, userId) {
    const res = await (0, supabase_1.query)(`UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2 RETURNING *`, [notificationId, userId]);
    return res.rows[0] ? mapRow(res.rows[0]) : null;
}
async function markAllNotificationsRead(userId) {
    const res = await (0, supabase_1.query)(`UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false`, [userId]);
    return res.rowCount || 0;
}
