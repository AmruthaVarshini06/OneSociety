"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createToken = createToken;
exports.verifyToken = verifyToken;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const supabase_1 = require("../../config/supabase");
function getSecret() {
    const s = process.env.JWT_ACCESS_SECRET;
    if (!s) {
        throw new Error('Server misconfiguration: JWT_ACCESS_SECRET is required');
    }
    return s;
}
async function createToken(type, issuedTo, societyId, ttlSeconds, referenceId, isSingleUse = false) {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const payload = {
        typ: 'qr',
        type,
        issuedTo,
        societyId,
        referenceId: referenceId ?? null,
    };
    const token = jsonwebtoken_1.default.sign(payload, getSecret(), { expiresIn: ttlSeconds });
    await (0, supabase_1.query)(`INSERT INTO qr_passes (society_id, created_by, pass_type, visitor_name, qr_token, valid_from, valid_until, is_used, status)
     VALUES ($1, $2, $3, $4, $5, NOW(), $6, false, 'active')
     ON CONFLICT (qr_token) DO NOTHING`, [societyId, issuedTo, type, `Pass for ${type}`, token, expiresAt.toISOString()]);
    return token;
}
async function verifyToken(token, societyId) {
    let payload;
    try {
        payload = jsonwebtoken_1.default.verify(token, getSecret());
    }
    catch {
        throw Object.assign(new Error('Invalid or expired QR token'), { statusCode: 401 });
    }
    if (societyId && payload && payload.societyId && String(payload.societyId) !== String(societyId)) {
        throw Object.assign(new Error('QR token does not belong to this society'), { statusCode: 403 });
    }
    const res = societyId
        ? await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE qr_token = $1 AND society_id = $2`, [token, societyId])
        : await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE qr_token = $1`, [token]);
    if (res.rows.length === 0) {
        throw Object.assign(new Error('QR token not found'), { statusCode: 404 });
    }
    const record = res.rows[0];
    if (new Date(record.valid_until) < new Date()) {
        throw Object.assign(new Error('QR token expired'), { statusCode: 401 });
    }
    if (record.is_used) {
        throw Object.assign(new Error('QR token already used'), { statusCode: 409 });
    }
    const updateRes = await (0, supabase_1.query)(`UPDATE qr_passes SET is_used = true, used_at = NOW(), status = 'used' WHERE id = $1 AND is_used = false RETURNING used_at`, [record.id]);
    if (updateRes.rows.length === 0) {
        throw Object.assign(new Error('QR token already used'), { statusCode: 409 });
    }
    return {
        id: record.id,
        token: record.qr_token,
        type: record.pass_type,
        societyId: record.society_id,
        visitorName: record.visitor_name,
        expiresAt: record.valid_until,
        isSingleUse: true,
        usedAt: updateRes.rows[0]?.used_at ? new Date(updateRes.rows[0].used_at).toISOString() : new Date().toISOString(),
    };
}
