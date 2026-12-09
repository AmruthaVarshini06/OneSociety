"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.upsertDemand = upsertDemand;
exports.retractDemand = retractDemand;
exports.getMyDemand = getMyDemand;
const supabase_1 = require("../../../config/supabase");
const group_order_service_1 = require("../group-order/group-order.service");
function httpError(status, msg) {
    const e = new Error(msg);
    e.statusCode = status;
    return e;
}
async function assertDemandOpen(orderId, societyId) {
    const res = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1 AND society_id = $2', [orderId, societyId]);
    const order = res.rows[0];
    if (!order)
        throw httpError(404, 'Group order not found');
    if (order.status !== 'DEMAND_OPEN') {
        throw httpError(409, `Demand window is closed (status: ${order.status})`);
    }
    if (order.demand_close_at && new Date() > new Date(order.demand_close_at)) {
        throw httpError(409, 'Demand window deadline has passed');
    }
    return order;
}
async function upsertDemand(orderId, societyId, userId, flatId, data) {
    const order = await assertDemandOpen(orderId, societyId);
    const insertRes = await (0, supabase_1.query)(`INSERT INTO demand_items (group_order_id, flat_id, user_id, quantity)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (group_order_id, flat_id)
     DO UPDATE SET quantity = EXCLUDED.quantity, user_id = EXCLUDED.user_id
     RETURNING *`, [orderId, flatId, userId, data.quantityWanted]);
    const item = insertRes.rows[0];
    const totalRes = await (0, supabase_1.query)(`SELECT COALESCE(SUM(quantity), 0) as total FROM demand_items WHERE group_order_id = $1`, [orderId]);
    const newTotal = Number(totalRes.rows[0]?.total || 0);
    await (0, supabase_1.query)('UPDATE group_orders SET total_demanded_quantity = $1 WHERE id = $2', [newTotal, orderId]);
    (0, group_order_service_1.emitDemandUpdate)(societyId, orderId, newTotal, order.minimum_quantity || 1);
    return {
        item: {
            id: item.id,
            _id: item.id,
            groupOrderId: item.group_order_id,
            flatId: item.flat_id,
            userId: item.user_id,
            quantityWanted: Number(item.quantity),
            createdAt: item.created_at,
        },
        totalDemandedQuantity: newTotal,
    };
}
async function retractDemand(orderId, societyId, flatId) {
    const order = await assertDemandOpen(orderId, societyId);
    await (0, supabase_1.query)('DELETE FROM demand_items WHERE group_order_id = $1 AND flat_id = $2', [orderId, flatId]);
    const totalRes = await (0, supabase_1.query)(`SELECT COALESCE(SUM(quantity), 0) as total FROM demand_items WHERE group_order_id = $1`, [orderId]);
    const newTotal = Number(totalRes.rows[0]?.total || 0);
    await (0, supabase_1.query)('UPDATE group_orders SET total_demanded_quantity = $1 WHERE id = $2', [newTotal, orderId]);
    (0, group_order_service_1.emitDemandUpdate)(societyId, orderId, newTotal, order.minimum_quantity || 1);
    return { totalDemandedQuantity: newTotal };
}
async function getMyDemand(orderId, flatId) {
    const res = await (0, supabase_1.query)('SELECT * FROM demand_items WHERE group_order_id = $1 AND flat_id = $2', [orderId, flatId]);
    if (!res.rows[0])
        return null;
    const item = res.rows[0];
    return {
        id: item.id,
        _id: item.id,
        groupOrderId: item.group_order_id,
        flatId: item.flat_id,
        userId: item.user_id,
        quantityWanted: Number(item.quantity),
        createdAt: item.created_at,
    };
}
