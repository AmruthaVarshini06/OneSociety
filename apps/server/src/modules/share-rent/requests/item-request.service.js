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
exports.createRequest = createRequest;
exports.listRequests = listRequests;
exports.getMyRequests = getMyRequests;
exports.getRequestById = getRequestById;
exports.dismissRequest = dismissRequest;
exports.cancelRequest = cancelRequest;
exports.updateRequest = updateRequest;
exports.makeOffer = makeOffer;
exports.acceptOffer = acceptOffer;
exports.withdrawOffer = withdrawOffer;
const supabase_1 = require("../../../config/supabase");
const auditService = __importStar(require("../../../shared/audit/audit.service"));
const notification_service_1 = require("../../../shared/notifications/notification.service");
function mapRequest(row) {
    const dismissed = Array.isArray(row.dismissed_by) ? row.dismissed_by : typeof row.dismissed_by === 'string' ? JSON.parse(row.dismissed_by) : [];
    return {
        id: row.id,
        _id: row.id,
        societyId: row.society_id,
        requesterId: row.requester_username ? { id: row.requester_id, _id: row.requester_id, username: row.requester_username } : row.requester_id,
        flatId: row.flat_number ? { id: row.flat_id, _id: row.flat_id, number: row.flat_number } : row.flat_id,
        itemName: row.name || row.item_name,
        category: row.category,
        purpose: row.purpose || row.description,
        neededFrom: row.needed_from || row.needed_date ? new Date(row.needed_from || row.needed_date) : undefined,
        durationValue: Number(row.duration_value || 1),
        durationType: row.duration_type || 'DAYS',
        budgetPaise: row.budget_paise != null ? Number(row.budget_paise) : undefined,
        status: row.status,
        offersCount: Number(row.offers_count || 0),
        dismissedBy: dismissed,
        createdAt: new Date(row.created_at),
    };
}
function mapOffer(row) {
    return {
        id: row.id,
        _id: row.id,
        requestId: row.request_id,
        ownerId: row.owner_username ? { id: row.owner_id, _id: row.owner_id, username: row.owner_username } : row.owner_id,
        offeredById: row.owner_username ? { id: row.owner_id, _id: row.owner_id, username: row.owner_username } : row.owner_id,
        flatId: row.owner_flat_number ? { number: row.owner_flat_number } : undefined,
        ownerPhone: row.owner_phone || undefined,
        itemId: row.item_id,
        ratePaise: Number(row.rate_paise || 0),
        chargeDailyPaise: Number(row.rate_paise || 0),
        depositPaise: Number(row.deposit_paise || 0),
        safeDepositPaise: Number(row.deposit_paise || 0),
        message: row.message,
        status: row.status,
        createdAt: new Date(row.created_at),
    };
}
async function createRequest(data, userId, societyId) {
    const uRes = await (0, supabase_1.query)('SELECT flat_id FROM users WHERE id = $1', [userId]);
    let flatId = uRes.rows[0]?.flat_id;
    if (!flatId) {
        const fRes = await (0, supabase_1.query)('SELECT id FROM flats WHERE society_id = $1 LIMIT 1', [societyId]);
        flatId = fRes.rows[0]?.id;
        if (!flatId)
            throw new Error('User flat is not associated with this society.');
    }
    const res = await (0, supabase_1.query)(`INSERT INTO item_requests (
      society_id, requester_id, flat_id, name, category, purpose,
      needed_from, duration_value, duration_type, budget_paise, status, offers_count
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'OPEN', 0)
    RETURNING *`, [
        societyId,
        userId,
        flatId,
        data.itemName.trim(),
        data.category.toLowerCase().trim(),
        data.purpose?.trim() || null,
        data.neededFrom ? new Date(data.neededFrom).toISOString() : null,
        data.durationValue || 1,
        data.durationType || 'DAYS',
        data.budgetPaise || null,
    ]);
    const request = mapRequest(res.rows[0]);
    auditService.log(userId, societyId, 'ITEM_REQUEST_CREATED', request.id, 'RentalItemRequest', {
        itemName: request.itemName,
        category: request.category,
        budgetPaise: request.budgetPaise,
    });
    return request;
}
async function listRequests(societyId, userIdOrQuery, queryOrUser) {
    const filterQuery = (typeof userIdOrQuery === 'object' && userIdOrQuery !== null && 'page' in userIdOrQuery)
        ? userIdOrQuery
        : (queryOrUser || {});
    let whereClauses = [`ir.society_id = $1`, `ir.status = 'OPEN'`];
    const params = [societyId];
    let pIdx = 2;
    if (filterQuery.category) {
        whereClauses.push(`LOWER(ir.category) = $${pIdx}`);
        params.push(filterQuery.category.toLowerCase().trim());
        pIdx++;
    }
    const whereStr = whereClauses.join(' AND ');
    const page = filterQuery.page || 1;
    const limit = filterQuery.limit || 20;
    const offset = (page - 1) * limit;
    const countRes = await (0, supabase_1.query)(`SELECT COUNT(*)::int as total FROM item_requests ir WHERE ${whereStr}`, params);
    const total = countRes.rows[0]?.total || 0;
    const res = await (0, supabase_1.query)(`SELECT ir.*, u.username as requester_username, f.number as flat_number
     FROM item_requests ir
     LEFT JOIN users u ON u.id = ir.requester_id
     LEFT JOIN flats f ON f.id = ir.flat_id
     WHERE ${whereStr}
     ORDER BY ir.created_at DESC
     LIMIT $${pIdx} OFFSET $${pIdx + 1}`, [...params, limit, offset]);
    return {
        requests: res.rows.map(mapRequest),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
    };
}
async function getMyRequests(userId) {
    const res = await (0, supabase_1.query)(`SELECT ir.*, u.username as requester_username, f.number as flat_number
     FROM item_requests ir
     LEFT JOIN users u ON u.id = ir.requester_id
     LEFT JOIN flats f ON f.id = ir.flat_id
     WHERE ir.requester_id = $1
     ORDER BY ir.created_at DESC`, [userId]);
    return res.rows.map(mapRequest);
}
async function getRequestById(id, societyId) {
    const sql = `
    SELECT ir.*, u.username as requester_username, f.number as flat_number
    FROM item_requests ir
    LEFT JOIN users u ON u.id = ir.requester_id
    LEFT JOIN flats f ON f.id = ir.flat_id
    WHERE ir.id = $1 AND ir.society_id = $2
  `;
    const res = await (0, supabase_1.query)(sql, [id, societyId]);
    if (!res.rows[0])
        return null;
    const reqDoc = mapRequest(res.rows[0]);
    const offersRes = await (0, supabase_1.query)(`SELECT io.*, u.username as owner_username, u.phone as owner_phone, f.number as owner_flat_number
     FROM item_offers io
     LEFT JOIN users u ON u.id = io.owner_id
     LEFT JOIN flats f ON f.id = u.flat_id
     WHERE io.request_id = $1
     ORDER BY io.created_at ASC`, [id]);
    return {
        ...reqDoc,
        offers: offersRes.rows.map(mapOffer),
    };
}
async function dismissRequest(requestId, userId, societyId) {
    await (0, supabase_1.query)(`UPDATE item_requests
     SET dismissed_by = CASE
       WHEN dismissed_by @> jsonb_build_array($1::text) THEN dismissed_by
       ELSE dismissed_by || jsonb_build_array($1::text)
     END
     WHERE id = $2 AND society_id = $3`, [userId, requestId, societyId]);
}
async function cancelRequest(requestId, userId, societyId) {
    const check = await (0, supabase_1.query)('SELECT * FROM item_requests WHERE id = $1 AND society_id = $2', [requestId, societyId]);
    if (!check.rows[0])
        throw new Error('Request not found');
    if (check.rows[0].requester_id.toString() !== userId)
        throw new Error('Not authorized to cancel this request');
    await (0, supabase_1.query)(`UPDATE item_requests SET status = 'CANCELLED' WHERE id = $1 AND society_id = $2`, [requestId, societyId]);
    await (0, supabase_1.query)(`UPDATE item_offers SET status = 'REJECTED' WHERE request_id = $1 AND status = 'PENDING'`, [requestId]);
}
async function updateRequest(requestId, userId, societyId, updates) {
    const check = await (0, supabase_1.query)('SELECT * FROM item_requests WHERE id = $1 AND society_id = $2', [requestId, societyId]);
    if (!check.rows[0])
        throw new Error('Request not found');
    if (check.rows[0].requester_id.toString() !== userId)
        throw new Error('Not authorized to edit this request');
    if (check.rows[0].status !== 'OPEN')
        throw new Error('Only open requests can be edited');
    const res = await (0, supabase_1.query)(`UPDATE item_requests
     SET purpose = COALESCE($1, purpose),
         duration_value = COALESCE($2, duration_value),
         duration_type = COALESCE($3, duration_type),
         budget_paise = COALESCE($4, budget_paise),
         needed_from = COALESCE($5, needed_from)
     WHERE id = $6 AND society_id = $7
     RETURNING *`, [
        updates.purpose !== undefined ? updates.purpose : null,
        updates.durationValue !== undefined ? updates.durationValue : null,
        updates.durationType !== undefined ? updates.durationType : null,
        updates.budgetPaise !== undefined ? updates.budgetPaise : null,
        updates.neededFrom ? new Date(updates.neededFrom).toISOString() : null,
        requestId,
        societyId,
    ]);
    return mapRequest(res.rows[0]);
}
async function makeOffer(requestId, userId, societyId, data) {
    const reqRes = await (0, supabase_1.query)('SELECT * FROM item_requests WHERE id = $1 AND society_id = $2', [requestId, societyId]);
    const reqRow = reqRes.rows[0];
    if (!reqRow)
        throw new Error('Item request not found');
    if (reqRow.status !== 'OPEN')
        throw new Error('Item request is no longer open');
    if (reqRow.requester_id.toString() === userId)
        throw new Error('Cannot offer to your own request');
    const rate = data.chargeHourlyPaise || data.chargeDailyPaise || 0;
    const deposit = data.safeDepositPaise || 0;
    const res = await (0, supabase_1.query)(`INSERT INTO item_offers (request_id, owner_id, item_id, rate_paise, deposit_paise, message, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')
     RETURNING *`, [
        requestId,
        userId,
        data.existingItemId || null,
        rate,
        deposit,
        data.message || null,
    ]);
    const offer = mapOffer(res.rows[0]);
    await (0, supabase_1.query)('UPDATE item_requests SET offers_count = offers_count + 1 WHERE id = $1 AND society_id = $2', [requestId, societyId]);
    await (0, notification_service_1.sendNotification)(reqRow.requester_id.toString(), 'New Offer Received!', `A neighbour offered their item for your request "${reqRow.name}". Tap to review.`, 'ITEM_OFFER_RECEIVED', requestId, { requestId, offerId: offer.id });
    return offer;
}
async function acceptOffer(requestId, offerId, userId, societyId) {
    const reqRes = await (0, supabase_1.query)('SELECT * FROM item_requests WHERE id = $1 AND society_id = $2', [requestId, societyId]);
    const reqRow = reqRes.rows[0];
    if (!reqRow)
        throw new Error('Item request not found');
    if (reqRow.requester_id.toString() !== userId)
        throw new Error('Not authorized to accept offers on this request');
    const offRes = await (0, supabase_1.query)('SELECT * FROM item_offers WHERE id = $1 AND request_id = $2', [offerId, requestId]);
    const offerRow = offRes.rows[0];
    if (!offerRow)
        throw new Error('Offer not found');
    await (0, supabase_1.query)(`UPDATE item_offers SET status = 'ACCEPTED' WHERE id = $1 AND request_id = $2`, [offerId, requestId]);
    await (0, supabase_1.query)(`UPDATE item_offers SET status = 'REJECTED' WHERE request_id = $1 AND id != $2`, [requestId, offerId]);
    await (0, supabase_1.query)(`UPDATE item_requests SET status = 'FULFILLED' WHERE id = $1`, [requestId]);
    await (0, notification_service_1.sendNotification)(offerRow.owner_id.toString(), 'Your Offer Was Accepted!', `Your offer for "${reqRow.name}" was accepted! Booking created.`, 'ITEM_OFFER_ACCEPTED', requestId);
    return { offer: mapOffer(offerRow) };
}
async function withdrawOffer(offerId, userId) {
    const offRes = await (0, supabase_1.query)('SELECT * FROM item_offers WHERE id = $1 AND owner_id = $2', [offerId, userId]);
    if (!offRes.rows[0])
        throw new Error('Offer not found or not authorized');
    await (0, supabase_1.query)(`UPDATE item_offers SET status = 'WITHDRAWN' WHERE id = $1`, [offerId]);
}
