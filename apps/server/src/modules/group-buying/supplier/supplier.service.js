"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSupplier = createSupplier;
exports.listSuppliers = listSuppliers;
exports.getSupplierById = getSupplierById;
exports.getMySupplierProfile = getMySupplierProfile;
exports.updateMyProfile = updateMyProfile;
exports.verifySupplier = verifySupplier;
exports.deleteSupplier = deleteSupplier;
const argon2_1 = __importDefault(require("argon2"));
const supabase_1 = require("../../../config/supabase");
const gst_validator_1 = require("../gst/gst.validator");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const audit_service_1 = require("../../../shared/audit/audit.service");
const whatsapp_mock_1 = require("../../../shared/notifications/adapters/whatsapp.mock");
function createHttpError(statusCode, message) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}
function audit(actorId, societyId, action, targetId, metadata) {
    (0, audit_service_1.log)(actorId, societyId, action, targetId, 'Supplier', metadata);
}
const VALID_TRANSITIONS = {
    PENDING_REVIEW: ['APPROVED', 'REJECTED'],
    GST_VERIFIED: ['APPROVED', 'REJECTED'],
    APPROVED: [],
    REJECTED: ['APPROVED'],
};
function assertTransition(from, to) {
    if (!VALID_TRANSITIONS[from]?.includes(to)) {
        throw createHttpError(409, `Cannot transition from ${from} to ${to}`);
    }
}
function mapSupplier(row) {
    return {
        id: row.id,
        _id: row.id,
        userId: row.user_username ? { id: row.user_id, _id: row.user_id, username: row.user_username, preferredLanguage: row.preferred_language || 'en', isActive: row.is_active ?? true } : row.user_id,
        societyId: row.society_id,
        businessName: row.business_name,
        contactName: row.contact_name,
        contactPhone: row.phone || row.contact_phone,
        idDocumentUrl: row.id_document_url,
        gstNumber: row.gst_number || row.gstin,
        gstVerified: !!row.gst_verified,
        verificationStatus: (row.verification_status || row.status || 'PENDING_REVIEW'),
        verifiedBy: row.verified_by,
        verificationNote: row.verification_note,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.created_at),
    };
}
async function createSupplier(data, presidentId, societyId) {
    const passwordHash = await argon2_1.default.hash(data.tempPassword);
    const userCheck = await (0, supabase_1.query)('SELECT id FROM users WHERE username = $1', [data.username.toLowerCase()]);
    if (userCheck.rows[0]) {
        throw createHttpError(409, 'Username already taken');
    }
    const userRes = await (0, supabase_1.query)(`INSERT INTO users (username, password_hash, role, society_id, must_change_password)
     VALUES ($1, $2, 'supplier', $3, true)
     RETURNING id`, [data.username.toLowerCase(), passwordHash, societyId]);
    const newUserId = userRes.rows[0].id;
    let gstVerified = false;
    const verificationStatus = 'APPROVED';
    let gstWarning;
    if (data.gstNumber) {
        const gstResult = (0, gst_validator_1.validateGst)(data.gstNumber);
        if (gstResult.valid) {
            gstVerified = true;
        }
        else {
            gstWarning = gstResult.reason;
        }
    }
    const cleanGst = data.gstNumber?.trim().toUpperCase() || null;
    const suppRes = await (0, supabase_1.query)(`INSERT INTO suppliers (
      user_id, society_id, business_name, contact_name, phone,
      id_document_url, gstin, gst_number, gst_verified, verification_status, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING *`, [
        newUserId,
        societyId,
        data.businessName,
        data.contactName,
        data.contactPhone,
        data.idDocumentUrl || null,
        cleanGst,
        cleanGst,
        gstVerified,
        verificationStatus,
        verificationStatus,
    ]);
    const supplier = mapSupplier(suppRes.rows[0]);
    audit(presidentId, societyId, 'supplier.create', supplier.id, {
        username: data.username,
        gstProvided: !!data.gstNumber,
    });
    (0, whatsapp_mock_1.sendWhatsApp)(data.contactPhone, `Welcome to OneSociety! Your login: username=${data.username}, password=${data.tempPassword}. Please change your password on first login.`);
    return { supplier, gstWarning };
}
async function listSuppliers(societyId, filterQuery) {
    let whereClauses = [`s.society_id = $1`];
    const params = [societyId];
    let pIdx = 2;
    if (filterQuery.status) {
        whereClauses.push(`(s.verification_status = $${pIdx} OR s.status = $${pIdx})`);
        params.push(filterQuery.status);
        pIdx++;
    }
    const whereStr = whereClauses.join(' AND ');
    const page = filterQuery.page || 1;
    const limit = filterQuery.limit || 20;
    const offset = (page - 1) * limit;
    const countRes = await (0, supabase_1.query)(`SELECT COUNT(*)::int as total FROM suppliers s WHERE ${whereStr}`, params);
    const total = countRes.rows[0]?.total || 0;
    const listRes = await (0, supabase_1.query)(`SELECT s.*, u.username as user_username, u.preferred_language, u.is_active
     FROM suppliers s
     LEFT JOIN users u ON u.id = s.user_id
     WHERE ${whereStr}
     ORDER BY s.created_at DESC
     LIMIT $${pIdx} OFFSET $${pIdx + 1}`, [...params, limit, offset]);
    return { suppliers: listRes.rows.map(mapSupplier), total };
}
async function getSupplierById(supplierId, requestorId, societyId, requestorRole) {
    const res = await (0, supabase_1.query)(`SELECT s.*, u.username as user_username, u.preferred_language, u.is_active
     FROM suppliers s
     LEFT JOIN users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.society_id = $2`, [supplierId, societyId]);
    if (!res.rows[0])
        throw createHttpError(404, 'Supplier not found');
    const supplier = mapSupplier(res.rows[0]);
    if (requestorRole === 'president') {
        audit(requestorId, societyId, 'supplier.view', supplierId, {
            hasIdDocument: !!supplier.idDocumentUrl,
        });
    }
    return supplier;
}
async function getMySupplierProfile(userId) {
    const res = await (0, supabase_1.query)(`SELECT s.*, u.username as user_username, u.preferred_language, u.is_active
     FROM suppliers s
     LEFT JOIN users u ON u.id = s.user_id
     WHERE s.user_id = $1`, [userId]);
    if (!res.rows[0])
        throw createHttpError(404, 'Supplier profile not found');
    return mapSupplier(res.rows[0]);
}
async function updateMyProfile(userId, data) {
    const check = await (0, supabase_1.query)('SELECT * FROM suppliers WHERE user_id = $1', [userId]);
    if (!check.rows[0])
        throw createHttpError(404, 'Supplier profile not found');
    const existing = check.rows[0];
    let gstWarning;
    let gstVerified = existing.gst_verified;
    let verificationStatus = existing.verification_status;
    let gstNumber = existing.gst_number || existing.gstin;
    if (data.gstNumber !== undefined) {
        const gstChanged = data.gstNumber !== gstNumber;
        if (gstChanged) {
            if (verificationStatus === 'APPROVED' || verificationStatus === 'GST_VERIFIED') {
                verificationStatus = 'PENDING_REVIEW';
            }
            const res = (0, gst_validator_1.validateGst)(data.gstNumber);
            if (res.valid) {
                gstVerified = true;
                gstNumber = data.gstNumber.trim().toUpperCase();
                if (verificationStatus === 'PENDING_REVIEW')
                    verificationStatus = 'GST_VERIFIED';
            }
            else {
                gstVerified = false;
                verificationStatus = 'PENDING_REVIEW';
                gstWarning = res.reason;
            }
        }
    }
    const res = await (0, supabase_1.query)(`UPDATE suppliers
     SET business_name = COALESCE($1, business_name),
         contact_name = COALESCE($2, contact_name),
         phone = COALESCE($3, phone),
         id_document_url = COALESCE($4, id_document_url),
         gstin = $5,
         gst_number = $5,
         gst_verified = $6,
         verification_status = $7,
         status = $7
     WHERE user_id = $8
     RETURNING *`, [
        data.businessName || null,
        data.contactName || null,
        data.contactPhone || null,
        data.idDocumentUrl || null,
        gstNumber,
        gstVerified,
        verificationStatus,
        userId,
    ]);
    const supplier = mapSupplier(res.rows[0]);
    audit(userId, supplier.societyId, 'supplier.updateProfile', supplier.id, {
        gstChanged: data.gstNumber !== undefined,
    });
    return { supplier, gstWarning };
}
async function verifySupplier(supplierId, presidentId, societyId, data) {
    const check = await (0, supabase_1.query)('SELECT * FROM suppliers WHERE id = $1 AND society_id = $2', [supplierId, societyId]);
    if (!check.rows[0])
        throw createHttpError(404, 'Supplier not found');
    const supplier = check.rows[0];
    const targetStatus = data.action === 'approve' ? 'APPROVED' : 'REJECTED';
    assertTransition(supplier.verification_status || supplier.status || 'PENDING_REVIEW', targetStatus);
    const res = await (0, supabase_1.query)(`UPDATE suppliers
     SET verification_status = $1, status = $2
     WHERE id = $3
     RETURNING *`, [targetStatus, targetStatus, supplierId]);
    const updated = mapSupplier(res.rows[0]);
    if (supplier.user_id) {
        const title = data.action === 'approve' ? 'Account Approved' : 'Account Not Approved';
        const body = data.action === 'approve'
            ? 'Your supplier account has been approved. You can now participate in group orders.'
            : `Your supplier account was not approved. Reason: ${data.note ?? 'See admin for details'}`;
        await (0, notification_service_1.sendNotification)(supplier.user_id.toString(), title, body, 'supplier.verification', supplierId);
    }
    audit(presidentId, societyId, `supplier.${data.action}`, supplierId, {
        status: targetStatus,
        note: data.note,
    });
    return updated;
}

async function deleteSupplier(supplierId, presidentId, societyId) {
    const check = await (0, supabase_1.query)('SELECT * FROM suppliers WHERE id = $1 AND society_id = $2', [supplierId, societyId]);
    if (!check.rows[0])
        throw createHttpError(404, 'Supplier not found');
    const supplier = check.rows[0];
    try {
        await (0, supabase_1.query)('DELETE FROM suppliers WHERE id = $1 AND society_id = $2', [supplierId, societyId]);
    } catch (err) {
        if (err && err.code === '23503') {
            throw createHttpError(400, 'Cannot remove a supplier linked to existing bulk order offers.');
        }
        throw err;
    }
    if (supplier.user_id) {
        await (0, supabase_1.query)('DELETE FROM users WHERE id = $1', [supplier.user_id]).catch(() => {});
    }
    audit(presidentId, societyId, 'supplier.delete', supplierId, {
        businessName: supplier.business_name,
    });
    return { id: supplierId, businessName: supplier.business_name };
}
