"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reportIssue = reportIssue;
exports.listIssues = listIssues;
exports.supplierRespondIssue = supplierRespondIssue;
exports.escalateIssue = escalateIssue;
exports.presidentResolveIssue = presidentResolveIssue;
exports.submitRating = submitRating;
exports.getMyRating = getMyRating;
exports.settleOrderEscrow = settleOrderEscrow;
const supabase_1 = require("../../../config/supabase");
const group_order_service_1 = require("../group-order/group-order.service");
const audit_service_1 = require("../../../shared/audit/audit.service");
function httpError(status, msg) {
    const e = new Error(msg);
    e.statusCode = status;
    return e;
}
function mapIssue(row) {
    return {
        id: row.id,
        _id: row.id,
        groupOrderId: row.group_order_id,
        societyId: row.society_id,
        flatId: row.flat_id,
        userId: row.user_id,
        issueCategory: row.issue_type,
        description: row.description,
        status: row.status,
        createdAt: new Date(row.created_at),
    };
}
async function reportIssue(orderId, userId, societyId, data) {
    const oRes = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1 AND society_id = $2', [orderId, societyId]);
    if (!oRes.rows[0])
        throw httpError(404, 'Group order not found');
    const pRes = await (0, supabase_1.query)('SELECT * FROM delivery_passes WHERE group_order_id = $1 AND resident_user_id = $2', [orderId, userId]);
    const pass = pRes.rows[0];
    if (!pass)
        throw httpError(404, 'No delivery pass found for your account');
    if (pass.status !== 'DELIVERED') {
        throw httpError(400, 'Issues can only be reported after delivery confirmation');
    }
    const res = await (0, supabase_1.query)(`INSERT INTO group_buy_issues (group_order_id, flat_id, user_id, society_id, issue_type, description, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'OPEN')
     RETURNING *`, [orderId, pass.flat_id, userId, societyId, data.issueType, data.description]);
    const issue = mapIssue(res.rows[0]);
    (0, audit_service_1.log)(userId, societyId, 'ISSUE_REPORTED', issue.id, 'GroupBuyIssue', {
        category: data.issueType,
    });
    return issue;
}
async function listIssues(orderId, societyId, role, userId) {
    let q = `SELECT * FROM group_buy_issues WHERE group_order_id = $1 AND society_id = $2`;
    const params = [orderId, societyId];
    if (role === 'RESIDENT' && userId) {
        q += ` AND user_id = $3`;
        params.push(userId);
    }
    q += ` ORDER BY created_at DESC`;
    const res = await (0, supabase_1.query)(q, params);
    return { issues: res.rows.map(mapIssue) };
}
async function supplierRespondIssue(issueId, supplierUserId, societyId, data) {
    const updateRes = await (0, supabase_1.query)(`UPDATE group_buy_issues SET status = $1, resolution = $2 WHERE id = $3 AND society_id = $4 RETURNING *`, [data.action === 'REFUND' ? 'RESOLVED' : 'DISPUTED', data.note || '', issueId, societyId]);
    if (updateRes.rows.length === 0) {
        const err = new Error('Issue not found');
        err.statusCode = 404;
        throw err;
    }
    if (!updateRes.rows[0])
        throw httpError(404, 'Issue not found');
    return mapIssue(updateRes.rows[0]);
}
async function escalateIssue(issueId, userId, societyId) {
    const updateRes = await (0, supabase_1.query)(`UPDATE group_buy_issues SET status = 'ESCALATED' WHERE id = $1 AND society_id = $2 RETURNING *`, [issueId, societyId]);
    if (updateRes.rows.length === 0) {
        const err = new Error('Issue not found');
        err.statusCode = 404;
        throw err;
    }
    if (!updateRes.rows[0])
        throw httpError(404, 'Issue not found');
    return mapIssue(updateRes.rows[0]);
}
async function presidentResolveIssue(issueId, presidentId, societyId, data) {
    const updateRes = await (0, supabase_1.query)(`UPDATE group_buy_issues SET status = 'RESOLVED', resolution = $1 WHERE id = $2 AND society_id = $3 RETURNING *`, [data.note || data.decision, issueId, societyId]);
    if (updateRes.rows.length === 0) {
        const err = new Error('Issue not found');
        err.statusCode = 404;
        throw err;
    }
    if (!updateRes.rows[0])
        throw httpError(404, 'Issue not found');
    return mapIssue(updateRes.rows[0]);
}
async function submitRating(orderId, userId, societyId, data) {
    const oRes = await (0, supabase_1.query)('SELECT selected_supplier_id FROM group_orders WHERE id = $1', [orderId]);
    const supplierId = oRes.rows[0]?.selected_supplier_id || null;
    const res = await (0, supabase_1.query)(`INSERT INTO group_buy_ratings (group_order_id, user_id, supplier_id, rating, comment)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`, [orderId, userId, supplierId, data.productRating, data.productComment || data.supplierComment || null]);
    const row = res.rows[0];
    return {
        id: row.id,
        _id: row.id,
        groupOrderId: row.group_order_id,
        societyId,
        userId: row.user_id,
        supplierId: row.supplier_id,
        overallRating: Number(row.rating),
        comment: row.comment,
        createdAt: new Date(row.created_at),
    };
}
async function getMyRating(orderId, userId) {
    const res = await (0, supabase_1.query)('SELECT * FROM group_buy_ratings WHERE group_order_id = $1 AND user_id = $2', [orderId, userId]);
    if (!res.rows[0])
        return null;
    const row = res.rows[0];
    return {
        id: row.id,
        _id: row.id,
        groupOrderId: row.group_order_id,
        societyId: '',
        userId: row.user_id,
        supplierId: row.supplier_id,
        overallRating: Number(row.rating),
        comment: row.comment,
        createdAt: new Date(row.created_at),
    };
}
async function settleOrderEscrow(orderId, presidentId, societyId) {
    const oRes = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1 AND society_id = $2', [orderId, societyId]);
    const order = oRes.rows[0];
    if (!order)
        throw httpError(404, 'Group order not found');
    (0, group_order_service_1.assertGroupOrderTransition)(order.status, 'COMPLETED');
    await (0, supabase_1.query)(`UPDATE group_orders SET status = 'COMPLETED' WHERE id = $1`, [orderId]);
    return { releasedPaise: 0, refundedPaise: 0 };
}
