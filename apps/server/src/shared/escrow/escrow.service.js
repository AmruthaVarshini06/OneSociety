"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hold = hold;
exports.release = release;
exports.refund = refund;
exports.deduct = deduct;
exports.getBalance = getBalance;
const supabase_1 = require("../../config/supabase");
async function createEntry(type, params) {
    const { ownerId, societyId, amountPaise, purpose, referenceId, idempotencyKey } = params;
    if (!Number.isInteger(amountPaise) || amountPaise < 0) {
        throw new Error('amountPaise must be a non-negative integer (paise)');
    }
    const existing = await (0, supabase_1.query)('SELECT * FROM escrow_entries WHERE idempotency_key = $1', [idempotencyKey]);
    if (existing.rows[0]) {
        const row = existing.rows[0];
        return {
            id: row.id,
            _id: row.id,
            type: row.type,
            ownerId: row.owner_id,
            societyId: row.society_id,
            amountPaise: Number(row.amount_paise),
            purpose: row.purpose,
            referenceId: row.reference_id,
            idempotencyKey: row.idempotency_key,
            status: row.status,
            createdAt: row.created_at,
        };
    }
    const res = await (0, supabase_1.query)(`INSERT INTO escrow_entries (
      type, owner_id, society_id, amount_paise, purpose, reference_id, idempotency_key, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'CONFIRMED')
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING *`, [
        type,
        ownerId ? ownerId.toString() : null,
        societyId ? societyId.toString() : null,
        amountPaise,
        purpose,
        referenceId ? referenceId.toString() : null,
        idempotencyKey,
    ]);
    let row = res.rows[0];
    if (!row) {
        const retry = await (0, supabase_1.query)('SELECT * FROM escrow_entries WHERE idempotency_key = $1', [idempotencyKey]);
        row = retry.rows[0];
    }
    return {
        id: row.id,
        _id: row.id,
        type: row.type,
        ownerId: row.owner_id,
        societyId: row.society_id,
        amountPaise: Number(row.amount_paise),
        purpose: row.purpose,
        referenceId: row.reference_id,
        idempotencyKey: row.idempotency_key,
        status: row.status,
        createdAt: row.created_at,
    };
}
async function hold(params) {
    return createEntry('HOLD', params);
}
async function release(params) {
    return createEntry('RELEASE', params);
}
async function refund(params) {
    return createEntry('REFUND', params);
}
async function deduct(params) {
    return createEntry('DEDUCT', params);
}
async function getBalance(ownerId, referenceId) {
    const oId = ownerId ? ownerId.toString() : null;
    let sql = `
    SELECT 
      COALESCE(SUM(CASE WHEN type = 'HOLD' THEN amount_paise ELSE 0 END), 0) as holds,
      COALESCE(SUM(CASE WHEN type IN ('RELEASE', 'REFUND', 'DEDUCT') THEN amount_paise ELSE 0 END), 0) as debits
    FROM escrow_entries
    WHERE owner_id = $1 AND status = 'CONFIRMED'
  `;
    const p = [oId];
    if (referenceId) {
        sql += ` AND reference_id = $2`;
        p.push(referenceId.toString());
    }
    const res = await (0, supabase_1.query)(sql, p);
    const row = res.rows[0];
    if (!row)
        return 0;
    return Number(row.holds) - Number(row.debits);
}
