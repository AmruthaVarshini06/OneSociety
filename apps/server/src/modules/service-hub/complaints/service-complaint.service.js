"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fileComplaint = fileComplaint;
exports.getAllComplaints = getAllComplaints;
exports.resolveComplaint = resolveComplaint;
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");
let tableEnsured = false;
async function ensureServiceComplaintsTable() {
    if (tableEnsured)
        return;
    await (0, supabase_1.query)(`CREATE TABLE IF NOT EXISTS service_complaints (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        society_id UUID NOT NULL,
        filed_by UUID NOT NULL,
        against_provider_id UUID NOT NULL,
        against_provider_user_id UUID,
        request_id UUID,
        agreement_id UUID,
        category TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'OPEN',
        resolution_notes TEXT,
        resolved_by UUID,
        resolved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
    )`);
    tableEnsured = true;
}
function mapComplaint(row) {
    return {
        id: row.id,
        _id: row.id,
        societyId: row.society_id,
        filedBy: row.filed_by_username ? { id: row.filed_by, username: row.filed_by_username, displayName: row.filed_by_username } : row.filed_by,
        againstProviderId: row.provider_name ? { id: row.against_provider_id, name: row.provider_name, displayName: row.provider_name } : row.against_provider_id,
        againstProviderUserId: row.against_provider_user_id,
        requestId: row.request_id,
        agreementId: row.agreement_id,
        category: row.category,
        description: row.description,
        status: row.status,
        resolutionNotes: row.resolution_notes,
        resolvedBy: row.resolved_by,
        resolvedAt: row.resolved_at,
        createdAt: row.created_at,
    };
}
async function fileComplaint(seekerId, societyId, providerProfileId, category, description, requestId, agreementId) {
    await ensureServiceComplaintsTable();
    const provRes = await (0, supabase_1.query)('SELECT * FROM service_providers WHERE id = $1', [providerProfileId]);
    const profile = provRes.rows[0];
    if (!profile)
        throw Object.assign(new Error('Provider not found'), { statusCode: 404 });
    const res = await (0, supabase_1.query)(`INSERT INTO service_complaints (
      society_id, filed_by, against_provider_id, against_provider_user_id,
      request_id, agreement_id, category, description, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'OPEN')
    RETURNING *`, [
        societyId,
        seekerId,
        providerProfileId,
        profile.user_id,
        requestId || null,
        agreementId || null,
        category,
        description,
    ]);
    const complaint = res.rows[0];
    const presRes = await (0, supabase_1.query)('SELECT id FROM users WHERE society_id = $1 AND role = $2 LIMIT 1', [societyId, 'president']);
    const president = presRes.rows[0];
    if (president) {
        await (0, notification_service_1.sendNotification)(president.id.toString(), 'New service complaint', `A complaint has been filed against provider ${profile.name}. Category: ${category}`, 'SERVICE_COMPLAINT_NEW', complaint.id.toString(), { complaintId: complaint.id.toString() });
    }
    return mapComplaint(complaint);
}
async function getAllComplaints(societyId, status) {
    await ensureServiceComplaintsTable();
    let sql = `
    SELECT sc.*, u.username as filed_by_username, sp.name as provider_name
    FROM service_complaints sc
    LEFT JOIN users u ON u.id = sc.filed_by
    LEFT JOIN service_providers sp ON sp.id = sc.against_provider_id
    WHERE sc.society_id = $1
  `;
    const params = [societyId];
    if (status) {
        params.push(status);
        sql += ` AND sc.status = $2`;
    }
    sql += ` ORDER BY sc.created_at DESC`;
    const res = await (0, supabase_1.query)(sql, params);
    return res.rows.map(mapComplaint);
}
async function resolveComplaint(complaintId, presidentId, notes, status) {
    await ensureServiceComplaintsTable();
    const res = await (0, supabase_1.query)(`UPDATE service_complaints
     SET status = $1, resolution_notes = $2, resolved_by = $3, resolved_at = NOW()
     WHERE id = $4
     RETURNING *`, [status, notes, presidentId, complaintId]);
    const complaint = res.rows[0];
    if (!complaint)
        throw Object.assign(new Error('Complaint not found'), { statusCode: 404 });
    await (0, notification_service_1.sendNotification)(complaint.filed_by.toString(), `Complaint ${status.toLowerCase()}`, `Your complaint has been ${status.toLowerCase()}. ${notes}`, 'SERVICE_COMPLAINT_RESOLVED', complaintId, { complaintId });
    return mapComplaint(complaint);
}
