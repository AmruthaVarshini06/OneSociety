"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertGroupOrderTransition = assertGroupOrderTransition;
exports.createGroupOrder = createGroupOrder;
exports.suggestGroupOrder = suggestGroupOrder;
exports.listSuggestions = listSuggestions;
exports.dismissSuggestion = dismissSuggestion;
exports.listGroupOrders = listGroupOrders;
exports.getGroupOrderById = getGroupOrderById;
exports.cancelGroupOrder = cancelGroupOrder;
exports.closeDemandWindow = closeDemandWindow;
exports.getDemandSummary = getDemandSummary;
exports.emitDemandUpdate = emitDemandUpdate;
const supabase_1 = require("../../../config/supabase");
const agenda_1 = require("../../../config/agenda");
const audit_service_1 = require("../../../shared/audit/audit.service");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const socket_1 = require("../../../config/socket");
function httpError(status, msg) {
    const e = new Error(msg);
    e.statusCode = status;
    return e;
}
const VALID_TRANSITIONS = {
    DEMAND_OPEN: ['OFFERS_OPEN', 'CANCELLED'],
    OFFERS_OPEN: ['SUPPLIER_SELECTED', 'CANCELLED'],
    SUPPLIER_SELECTED: ['GROUP_ORDER_OPEN', 'CANCELLED'],
    GROUP_ORDER_OPEN: ['PAYMENT_WINDOW', 'CANCELLED'],
    PAYMENT_WINDOW: ['DELIVERY_PENDING', 'FAILED', 'CANCELLED'],
    DELIVERY_PENDING: ['DISPATCHED', 'DELIVERED'],
    DISPATCHED: ['DELIVERING', 'DELIVERED'],
    DELIVERING: ['DELIVERED'],
    DELIVERED: ['COMPLETED'],
};
function assertGroupOrderTransition(from, to) {
    const allowed = VALID_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
        throw httpError(409, `Cannot transition group order from ${from} to ${to}`);
    }
}
function emitDemandUpdate(societyId, groupOrderId, totalDemandedQuantity, minimumQuantity) {
    if (!socket_1.io)
        return;
    socket_1.io.to(`society:${societyId}`).emit('grouporder:demand_updated', {
        groupOrderId,
        totalDemandedQuantity,
        minimumQuantity,
    });
}
function mapOrder(row) {
    const rawTiers = Array.isArray(row.pricing_tiers) ? row.pricing_tiers : typeof row.pricing_tiers === 'string' ? JSON.parse(row.pricing_tiers) : [];
    const tiers = rawTiers.map((t) => ({
        ...t,
        minQuantity: Number(t.minQuantity ?? t.minQty ?? 0),
        pricePerUnit: Number(t.pricePerUnit ?? t.pricePaise ?? 0),
    }));
    const bulkPricePaise = row.selected_tier_price_paise
        ? Number(row.selected_tier_price_paise)
        : (tiers[0]?.pricePerUnit || 0);
    const storedIndividual = Number(row.individual_price_paise || 0);
    const individualPricePaise =
        storedIndividual > 0
            ? storedIndividual
            : (bulkPricePaise > 0 ? Math.round(bulkPricePaise * 1.25) : 0);
    const savingsPerUnitPaise =
        bulkPricePaise > 0 ? Math.max(0, individualPricePaise - bulkPricePaise) : 0;
    const savingsPercent =
        individualPricePaise > 0 && savingsPerUnitPaise > 0
            ? Math.round((savingsPerUnitPaise / individualPricePaise) * 100)
            : 0;

    return {
        id: row.id,
        _id: row.id,
        societyId: row.society_id,
        createdBy: row.created_by || row.society_id,
        productName: row.title || row.product_name,
        productCategory: row.category || row.product_category,
        description: row.description || '',
        productImageUrl: row.product_image_url,
        unit: row.unit_name || row.unit || 'kg',
        minimumQuantity: Number(row.minimum_quantity || 1),
        status: (row.status || 'DEMAND_OPEN'),
        demandOpenAt: new Date(row.created_at),
        demandCloseAt: new Date(row.demand_close_at || row.created_at),
        totalDemandedQuantity: Number(row.total_demanded_quantity || 0),
        tiers,
        selectedTierPricePaise: row.selected_tier_price_paise ? Number(row.selected_tier_price_paise) : null,
        individualPricePaise,
        savingsPerUnitPaise,
        savingsPercent,
        supplierId: row.selected_supplier_id,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.created_at),
    };
}
async function createGroupOrder(data, presidentId, societyId) {
    const res = await (0, supabase_1.query)(`INSERT INTO group_orders (
      society_id, title, category, description, unit_name,
      status, demand_close_at, total_demanded_quantity, individual_price_paise
    ) VALUES ($1, $2, $3, $4, $5, 'DEMAND_OPEN', $6, 0, $7)
    RETURNING *`, [
        societyId,
        data.productName,
        data.productCategory,
        data.description || null,
        data.unit,
        new Date(data.demandCloseAt).toISOString(),
        data.individualPricePaise ? Number(data.individualPricePaise) : 0,
    ]);
    const order = mapOrder(res.rows[0]);
    await (0, agenda_1.scheduleJob)('group-buy-demand-close', new Date(data.demandCloseAt), {
        groupOrderId: order.id,
        societyId,
    });
    await (0, notification_service_1.sendSocietyNotification)(societyId, `New Group Buy: ${data.productName}`, `Express your demand by ${new Date(data.demandCloseAt).toLocaleDateString('en-IN')}`, 'grouporder.demand_open');
    (0, audit_service_1.log)(presidentId, societyId, 'grouporder.create', order.id, 'GroupOrder', {
        productName: data.productName,
        minimumQuantity: data.minimumQuantity,
    });
    return order;
}
async function suggestGroupOrder(data, userId, societyId) {
    const title = `Deal Suggestion: ${data.productName}`;
    const body = `${data.productCategory}${data.note ? ` — ${data.note}` : ''}`;
    const userRes = await (0, supabase_1.query)('SELECT username, flat_code FROM users WHERE id = $1', [userId]);
    const resident = userRes.rows[0] || {};
    const payloadData = {
        productName: data.productName,
        productCategory: data.productCategory,
        note: data.note || '',
        suggestedByUserId: userId,
        suggestedByName: resident.username || 'Resident',
        suggestedByFlat: resident.flat_code || '',
    };
    const presRes = await (0, supabase_1.query)(`SELECT id FROM users WHERE society_id = $1 AND role = 'president' AND is_active = true`, [societyId]);
    for (const p of presRes.rows) {
        if (String(p.id) !== String(userId)) {
            await (0, supabase_1.query)(`UPDATE notifications SET is_read = true WHERE user_id = $1 AND society_id = $2 AND type = 'grouporder.suggestion' AND is_read = false AND LOWER(title) = LOWER($3)`, [p.id, societyId, title]);
            await (0, notification_service_1.sendNotification)(p.id, title, body, 'grouporder.suggestion', null, payloadData);
        }
    }
    (0, audit_service_1.log)(userId, societyId, 'grouporder.suggest', societyId, 'GroupOrderSuggestion', payloadData);
    return { message: 'Suggestion sent to Society President' };
}
async function listSuggestions(userId, societyId) {
    const res = await (0, supabase_1.query)(`SELECT id, title, body, data, created_at
     FROM notifications
     WHERE user_id = $1 AND society_id = $2 AND type = 'grouporder.suggestion' AND is_read = false
     ORDER BY created_at DESC
     LIMIT 30`, [userId, societyId]);
    const seen = new Set();
    const out = [];
    for (const row of res.rows) {
        const d = row.data && typeof row.data === 'object' ? row.data : {};
        const fallbackTitle = String(row.title || '').replace(/^Deal Suggestion:\s*/i, '');
        const bodyParts = String(row.body || '').split(' — ');
        const productName = d.productName || fallbackTitle || 'Suggested Deal';
        const productCategory = d.productCategory || bodyParts[0] || 'GROCERY';
        const dedupKey = `${String(productName).trim().toLowerCase()}|${String(productCategory).trim().toUpperCase()}`;
        if (seen.has(dedupKey))
            continue;
        seen.add(dedupKey);
        out.push({
            id: row.id,
            productName,
            productCategory,
            note: d.note !== undefined ? d.note : (bodyParts.slice(1).join(' — ') || ''),
            suggestedByName: d.suggestedByName || 'Resident',
            suggestedByFlat: d.suggestedByFlat || '',
            createdAt: row.created_at,
        });
    }
    return out;
}
async function dismissSuggestion(suggestionId, userId, societyId) {
    const rowRes = await (0, supabase_1.query)(`SELECT title FROM notifications WHERE id = $1 AND user_id = $2 AND society_id = $3 AND type = 'grouporder.suggestion'`, [suggestionId, userId, societyId]);
    const title = rowRes.rows[0]?.title;
    if (title) {
        await (0, supabase_1.query)(`UPDATE notifications
         SET is_read = true
         WHERE user_id = $1 AND society_id = $2 AND type = 'grouporder.suggestion' AND LOWER(title) = LOWER($3)`, [userId, societyId, title]);
    }
    else {
        await (0, supabase_1.query)(`UPDATE notifications
         SET is_read = true
         WHERE id = $1 AND user_id = $2 AND society_id = $3 AND type = 'grouporder.suggestion'`, [suggestionId, userId, societyId]);
    }
    return { message: 'Suggestion dismissed' };
}
async function closeExpiredDemandOrders(societyId) {
    try {
        const expiredRes = await (0, supabase_1.query)(`SELECT id FROM group_orders
         WHERE society_id = $1
           AND status = 'DEMAND_OPEN'
           AND demand_close_at IS NOT NULL
           AND demand_close_at <= NOW()`, [societyId]);
        for (const row of expiredRes.rows || []) {
            await closeDemandWindow(row.id);
        }
    }
    catch (err) {
        console.error('[GROUP_ORDER] closeExpiredDemandOrders failed:', err?.message || err);
    }
}
async function listGroupOrders(societyId, filterQuery, userId) {
    await closeExpiredDemandOrders(societyId);
    let whereClauses = [`society_id = $1`];
    const params = [societyId];
    let pIdx = 2;
    if (filterQuery.status) {
        whereClauses.push(`status = $${pIdx}`);
        params.push(filterQuery.status);
        pIdx++;
        if (filterQuery.status === 'DEMAND_OPEN') {
            whereClauses.push(`(demand_close_at IS NULL OR demand_close_at > NOW())`);
        }
    }
    const whereStr = whereClauses.join(' AND ');
    const page = filterQuery.page || 1;
    const limit = filterQuery.limit || 20;
    const offset = (page - 1) * limit;
    const countRes = await (0, supabase_1.query)(`SELECT COUNT(*)::int as total FROM group_orders WHERE ${whereStr}`, params);
    const total = countRes.rows[0]?.total || 0;
    const listRes = await (0, supabase_1.query)(`SELECT * FROM group_orders
     WHERE ${whereStr}
     ORDER BY demand_close_at ASC
     LIMIT $${pIdx} OFFSET $${pIdx + 1}`, [...params, limit, offset]);
    const orders = listRes.rows.map(mapOrder);
    if (userId && orders.length > 0) {
        const [demandsRes, commitsRes] = await Promise.all([
            (0, supabase_1.query)('SELECT group_order_id, quantity FROM demand_items WHERE user_id = $1', [userId]),
            (0, supabase_1.query)('SELECT group_order_id, quantity, status, total_amount_paise FROM commitments WHERE user_id = $1', [userId]),
        ]);
        const demandMap = new Map();
        for (const row of demandsRes.rows) {
            demandMap.set(row.group_order_id, Number(row.quantity || 0));
        }
        const commitMap = new Map();
        for (const row of commitsRes.rows) {
            commitMap.set(row.group_order_id, {
                quantity: Number(row.quantity || 0),
                status: row.status,
                totalAmountPaise: Number(row.total_amount_paise || 0),
            });
        }
        for (const o of orders) {
            const dq = demandMap.get(o.id) || 0;
            const cm = commitMap.get(o.id) || null;
            o.myDemandQuantity = dq;
            o.myCommitment = cm;
            o.hasMyOrder = dq > 0 || !!cm;
        }
    }
    return { orders, total };
}
async function getGroupOrderById(orderId, societyId) {
    await closeExpiredDemandOrders(societyId);
    const res = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1 AND society_id = $2', [orderId, societyId]);
    if (!res.rows[0])
        throw httpError(404, 'Group order not found');
    return mapOrder(res.rows[0]);
}
async function cancelGroupOrder(orderId, presidentId, societyId, data) {
    const check = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1 AND society_id = $2', [orderId, societyId]);
    const order = check.rows[0];
    if (!order)
        throw httpError(404, 'Group order not found');
    assertGroupOrderTransition(order.status, 'CANCELLED');
    const res = await (0, supabase_1.query)(`UPDATE group_orders SET status = 'CANCELLED' WHERE id = $1 AND society_id = $2 RETURNING *`, [orderId, societyId]);
    const updated = mapOrder(res.rows[0]);
    await (0, notification_service_1.sendSocietyNotification)(societyId, `Group Buy Cancelled: ${updated.productName}`, `Reason: ${data.reason}`, 'grouporder.cancelled', orderId, null, { roles: ['resident', 'president', 'supplier'] });
    (0, audit_service_1.log)(presidentId, societyId, 'grouporder.cancel', orderId, 'GroupOrder', {
        reason: data.reason,
        previousStatus: order.status,
    });
    return updated;
}
async function closeDemandWindow(orderId) {
    const res = await (0, supabase_1.query)(`UPDATE group_orders SET status = 'OFFERS_OPEN' WHERE id = $1 AND status = 'DEMAND_OPEN' RETURNING *`, [orderId]);
    const order = res.rows[0];
    if (!order)
        return;
    const productName = order.title || order.product_name;
    await (0, notification_service_1.sendSocietyNotification)(order.society_id.toString(), `Demand Window Closed: ${productName}`, `Total demand: ${order.total_demanded_quantity} ${order.unit_name}. Waiting for supplier offers.`, 'grouporder.offers_open', orderId, null, { roles: ['resident', 'president', 'supplier'] });
    socket_1.io?.to(`society:${order.society_id}`).emit('grouporder:status_changed', {
        groupOrderId: orderId,
        newStatus: 'OFFERS_OPEN',
        totalDemandedQuantity: Number(order.total_demanded_quantity),
    });
}
async function getDemandSummary(orderId, societyId) {
    const res = await (0, supabase_1.query)(`SELECT di.*, f.number as flat_number, u.username as user_username
     FROM demand_items di
     JOIN group_orders go ON go.id = di.group_order_id AND go.society_id = $2
     LEFT JOIN flats f ON f.id = di.flat_id AND f.society_id = go.society_id
     LEFT JOIN users u ON u.id = di.user_id AND u.society_id = go.society_id
     WHERE di.group_order_id = $1
     ORDER BY di.quantity DESC`, [orderId, societyId]);
    const items = res.rows.map((row) => ({
        id: row.id,
        _id: row.id,
        groupOrderId: row.group_order_id,
        flatId: { number: row.flat_number, id: row.flat_id },
        userId: { username: row.user_username, id: row.user_id },
        quantityWanted: Number(row.quantity),
    }));
    const total = items.reduce((sum, i) => sum + i.quantityWanted, 0);
    return { items, total };
}
