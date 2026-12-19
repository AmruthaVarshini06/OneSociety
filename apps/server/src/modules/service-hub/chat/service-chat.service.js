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
exports.getChatMessages = getChatMessages;
exports.sendMessage = sendMessage;
exports.sendPriceOffer = sendPriceOffer;
exports.respondToPriceOffer = respondToPriceOffer;
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const socket_1 = require("../../../config/socket");
function mapChat(row) {
    return {
        id: row.id,
        _id: row.id,
        requestId: row.request_id,
        senderId: row.sender_id,
        senderRole: row.sender_role,
        text: row.text,
        type: row.type,
        priceOffer: row.price_offer,
        isRead: Boolean(row.is_read),
        createdAt: row.created_at,
    };
}
async function getRequestById(requestId) {
    const res = await (0, supabase_1.query)('SELECT * FROM service_requests WHERE id = $1', [requestId]);
    if (!res.rows[0]) {
        const agreeRes = await (0, supabase_1.query)('SELECT * FROM service_agreements WHERE id = $1', [requestId]);
        if (agreeRes.rows[0]) {
            const a = agreeRes.rows[0];
            return {
                id: a.id,
                seekerId: a.seeker_id,
                providerUserId: a.provider_user_id,
                status: a.status,
            };
        }
        return null;
    }
    const r = res.rows[0];
    return {
        id: r.id,
        seekerId: r.seeker_id,
        providerUserId: r.provider_user_id,
        status: r.status,
    };
}
function assertRequestAccess(request, userId) {
    if (request.seekerId?.toString() === userId)
        return 'seeker';
    if (request.providerUserId?.toString() === userId)
        return 'provider';
    throw Object.assign(new Error('Forbidden: not a party to this request'), { statusCode: 403 });
}
async function getChatMessages(requestId, userId) {
    const request = await getRequestById(requestId);
    if (!request)
        throw Object.assign(new Error('Request not found'), { statusCode: 404 });
    assertRequestAccess(request, userId);
    await (0, supabase_1.query)('UPDATE service_chats SET is_read = true WHERE request_id = $1 AND sender_id <> $2 AND COALESCE(is_read, false) = false', [requestId, userId]);
    const res = await (0, supabase_1.query)('SELECT * FROM service_chats WHERE request_id = $1 ORDER BY created_at ASC', [requestId]);
    return res.rows.map(mapChat);
}
async function sendMessage(requestId, senderId, senderRole, text) {
    const request = await getRequestById(requestId);
    if (!request)
        throw Object.assign(new Error('Request not found'), { statusCode: 404 });
    const partyRole = assertRequestAccess(request, senderId);
    const status = String(request.status || '').toUpperCase();
    if (['REJECTED', 'DECLINED', 'CANCELLED'].includes(status)) {
        throw Object.assign(new Error(`Chat is closed because the request was ${status.toLowerCase()}`), { statusCode: 400 });
    }
    if (status === 'PENDING' || status === 'REQUESTED') {
        await (0, supabase_1.query)(`UPDATE service_agreements SET status = 'NEGOTIATING', updated_at = NOW() WHERE id = $1`, [requestId]);
    }
    const res = await (0, supabase_1.query)(`INSERT INTO service_chats (request_id, sender_id, sender_role, text, type, is_read)
     VALUES ($1, $2, $3, $4, 'TEXT', false)
     RETURNING *`, [requestId, senderId, partyRole.toUpperCase(), text]);
    const mapped = mapChat(res.rows[0]);
    const recipientId = partyRole === 'seeker'
        ? request.providerUserId?.toString()
        : request.seekerId?.toString();
    if (socket_1.io) {
        socket_1.io.to(`chat:${requestId}`).emit('service:chat:message', mapped);
        if (recipientId)
            socket_1.io.to(`user:${recipientId}`).emit('service:chat:message', mapped);
    }
    if (recipientId) {
        await (0, notification_service_1.sendNotification)(recipientId, 'New message', text.slice(0, 80), 'SERVICE_CHAT_MESSAGE', requestId, { requestId });
    }
    return mapped;
}
async function sendPriceOffer(requestId, senderId, offer) {
    const request = await getRequestById(requestId);
    if (!request)
        throw Object.assign(new Error('Request not found'), { statusCode: 404 });
    const senderRole = assertRequestAccess(request, senderId);
    await (0, supabase_1.query)(`UPDATE service_chats 
     SET price_offer = jsonb_set(price_offer, '{status}', '"DECLINED"')
     WHERE request_id = $1 AND type = 'PRICE_OFFER' AND price_offer->>'status' = 'PENDING'`, [requestId]);
    const amountRs = (offer.amountPaise / 100).toFixed(2);
    const fullOffer = { ...offer, status: 'PENDING' };
    const res = await (0, supabase_1.query)(`INSERT INTO service_chats (request_id, sender_id, sender_role, text, type, price_offer)
     VALUES ($1, $2, $3, $4, 'PRICE_OFFER', $5)
     RETURNING *`, [
        requestId,
        senderId,
        senderRole.toUpperCase(),
        `Price offer: ₹${amountRs} per ${offer.billingUnit.toLowerCase()}`,
        JSON.stringify(fullOffer),
    ]);
    const recipientId = senderRole === 'seeker'
        ? request.providerUserId.toString()
        : request.seekerId.toString();
    await (0, notification_service_1.sendNotification)(recipientId, 'New price offer', `₹${amountRs} per ${offer.billingUnit.toLowerCase()} — tap to respond`, 'SERVICE_PRICE_OFFER', requestId, { requestId });
    return mapChat(res.rows[0]);
}
async function respondToPriceOffer(requestId, offerId, userId, action, counterOffer) {
    const request = await getRequestById(requestId);
    if (!request)
        throw Object.assign(new Error('Request not found'), { statusCode: 404 });
    const userRole = assertRequestAccess(request, userId);
    const res = await (0, supabase_1.query)('SELECT * FROM service_chats WHERE id = $1 AND request_id = $2', [offerId, requestId]);
    const msg = res.rows[0];
    if (!msg || !msg.price_offer)
        throw Object.assign(new Error('Offer not found'), { statusCode: 404 });
    if (msg.price_offer.status !== 'PENDING')
        throw Object.assign(new Error('Offer already responded'), { statusCode: 400 });
    if (msg.sender_id.toString() === userId)
        throw Object.assign(new Error('Cannot respond to your own offer'), { statusCode: 400 });
    const updatedOffer = {
        ...msg.price_offer,
        status: action === 'ACCEPT' ? 'ACCEPTED' : action === 'COUNTER' ? 'COUNTERED' : 'DECLINED',
        respondedAt: new Date().toISOString(),
    };
    await (0, supabase_1.query)('UPDATE service_chats SET price_offer = $1 WHERE id = $2', [JSON.stringify(updatedOffer), offerId]);
    if (action === 'ACCEPT') {
        const { lockAgreement } = await Promise.resolve().then(() => __importStar(require('../agreements/service-agreement.service')));
        await lockAgreement(requestId, msg.price_offer.amountPaise, msg.price_offer.billingUnit, msg.price_offer.paymentWindow, msg.price_offer.noticePeriodDays);
    }
    else if (action === 'COUNTER' && counterOffer) {
        await sendPriceOffer(requestId, userId, counterOffer);
    }
    const recipientId = userRole === 'seeker'
        ? request.providerUserId.toString()
        : request.seekerId.toString();
    await (0, notification_service_1.sendNotification)(recipientId, `Price offer ${action.toLowerCase()}ed`, action === 'ACCEPT' ? 'Agreement is now locked!' : `Your price offer was ${action.toLowerCase()}ed`, 'SERVICE_OFFER_RESPONSE', requestId, { requestId, action });
}
