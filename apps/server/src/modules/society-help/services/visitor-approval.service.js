"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createVisitorApprovalRequest = createVisitorApprovalRequest;
exports.listVisitorRequests = listVisitorRequests;
exports.getVisitorRequestDetail = getVisitorRequestDetail;
exports.decideVisitorRequest = decideVisitorRequest;
exports.confirmVisitorEntry = confirmVisitorEntry;
exports.confirmVisitorExit = confirmVisitorExit;
exports.emergencyOverrideEntry = emergencyOverrideEntry;
exports.processVisitorEscalation = processVisitorEscalation;
exports.processDueVisitorEscalations = processDueVisitorEscalations;
exports.ensureVisitorManagementSchema = ensureVisitorManagementSchema;
exports.normalizeFlatCode = normalizeFlatCode;

const crypto_1 = __importDefault(require("crypto"));
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const audit_service_1 = require("../../../shared/audit/audit.service");
const upload_service_1 = require("../../../shared/uploads/upload.service");
const socket_1 = require("../../../config/socket");
const agenda_1 = require("../../../config/agenda");

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getPrimaryEscalationMs() {
    const val = Number(process.env.VISITOR_PRIMARY_ESCALATION_MS);
    return Number.isFinite(val) && val > 0 ? val : 2 * 60 * 1000;
}

function getSecondaryEscalationMs() {
    const val = Number(process.env.VISITOR_SECONDARY_ESCALATION_MS);
    return Number.isFinite(val) && val > 0 ? val : 2 * 60 * 1000;
}

function getCommitteeExpiryMs() {
    const val = Number(process.env.VISITOR_COMMITTEE_EXPIRY_MS);
    return Number.isFinite(val) && val > 0 ? val : 10 * 60 * 1000;
}

let schemaReady = false;
async function ensureVisitorManagementSchema() {
    if (schemaReady)
        return;
    await (0, supabase_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS primary_resident_id UUID REFERENCES users(id) ON DELETE CASCADE`);
    await (0, supabase_1.query)(`CREATE TABLE IF NOT EXISTS visitor_requests (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      request_code VARCHAR(50) UNIQUE NOT NULL,
      society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      flat_id UUID REFERENCES flats(id) ON DELETE SET NULL,
      flat_code VARCHAR(50) NOT NULL,
      visitor_name VARCHAR(255) NOT NULL,
      visitor_phone VARCHAR(50) NOT NULL,
      purpose VARCHAR(255) NOT NULL,
      visitor_photo_url TEXT NOT NULL,
      people_count INTEGER NOT NULL DEFAULT 1,
      vehicle_number VARCHAR(50),
      guard_notes TEXT,
      guard_id UUID REFERENCES users(id) ON DELETE SET NULL,
      guard_name VARCHAR(255) NOT NULL,
      primary_resident_id UUID REFERENCES users(id) ON DELETE SET NULL,
      primary_resident_name VARCHAR(255),
      secondary_member_id UUID REFERENCES users(id) ON DELETE SET NULL,
      committee_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'PENDING_APPROVAL',
      escalation_stage VARCHAR(30) NOT NULL DEFAULT 'PRIMARY',
      current_approver_role VARCHAR(30) DEFAULT 'resident',
      request_submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      primary_notified_at TIMESTAMP WITH TIME ZONE,
      escalate_to_secondary_at TIMESTAMP WITH TIME ZONE,
      escalated_to_secondary_at TIMESTAMP WITH TIME ZONE,
      escalate_to_committee_at TIMESTAMP WITH TIME ZONE,
      escalated_to_committee_at TIMESTAMP WITH TIME ZONE,
      expires_at TIMESTAMP WITH TIME ZONE,
      decision_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      decision_by_name VARCHAR(255),
      decision_by_role VARCHAR(50),
      decision_at TIMESTAMP WITH TIME ZONE,
      decision_notes TEXT,
      entry_confirmed_at TIMESTAMP WITH TIME ZONE,
      entry_confirmed_by_guard_id UUID REFERENCES users(id) ON DELETE SET NULL,
      exit_confirmed_at TIMESTAMP WITH TIME ZONE,
      exit_confirmed_by_guard_id UUID REFERENCES users(id) ON DELETE SET NULL,
      is_emergency_override BOOLEAN DEFAULT FALSE,
      override_reason TEXT,
      qr_pass_id UUID REFERENCES qr_passes(id) ON DELETE SET NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    )`);
    await (0, supabase_1.query)(`CREATE TABLE IF NOT EXISTS visitor_request_history (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      visitor_request_id UUID NOT NULL REFERENCES visitor_requests(id) ON DELETE CASCADE,
      society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      event_type VARCHAR(50) NOT NULL,
      from_status VARCHAR(50),
      to_status VARCHAR(50),
      actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      actor_name VARCHAR(255),
      actor_role VARCHAR(50),
      target_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      target_role VARCHAR(50),
      notes TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    )`);
    schemaReady = true;
}

function createHttpError(statusCode, message) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}

function normalizeFlatCode(flatCode) {
    return String(flatCode || '').trim().replace(/\s+/g, '').toUpperCase();
}

function generateRequestCode() {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const rand = crypto_1.default.randomBytes(3).toString('hex').toUpperCase();
    return `VIS-${y}${m}${d}-${rand}`;
}

function formatDisplayStatus(status) {
    switch (status) {
        case 'PENDING_APPROVAL': return 'Pending Approval';
        case 'ESCALATED': return 'Escalated';
        case 'APPROVED': return 'Approved';
        case 'REJECTED': return 'Rejected';
        case 'CURRENTLY_INSIDE': return 'Currently Inside';
        case 'EXITED': return 'Entry Completed';
        case 'EXPIRED': return 'Expired';
        default: return status;
    }
}

function mapVisitorRequestRow(row) {
    if (!row)
        return null;
    return {
        _id: row.id,
        id: row.id,
        requestCode: row.request_code,
        societyId: row.society_id,
        flatId: row.flat_id || null,
        flatCode: row.flat_code,
        visitorName: row.visitor_name,
        visitorPhone: row.visitor_phone,
        purpose: row.purpose,
        visitorPhotoUrl: row.visitor_photo_url,
        peopleCount: Number(row.people_count || 1),
        vehicleNumber: row.vehicle_number || null,
        guardNotes: row.guard_notes || null,
        guardId: row.guard_id || null,
        guardName: row.guard_name,
        primaryResidentId: row.primary_resident_id || null,
        primaryResidentName: row.primary_resident_name || null,
        secondaryMemberId: row.secondary_member_id || null,
        committeeUserId: row.committee_user_id || null,
        status: row.status,
        statusLabel: formatDisplayStatus(row.status),
        escalationStage: row.escalation_stage,
        currentApproverRole: row.current_approver_role,
        requestSubmittedAt: row.request_submitted_at,
        primaryNotifiedAt: row.primary_notified_at || null,
        escalateToSecondaryAt: row.escalate_to_secondary_at || null,
        escalatedToSecondaryAt: row.escalated_to_secondary_at || null,
        escalateToCommitteeAt: row.escalate_to_committee_at || null,
        escalatedToCommitteeAt: row.escalated_to_committee_at || null,
        expiresAt: row.expires_at || null,
        decisionByUserId: row.decision_by_user_id || null,
        decisionByName: row.decision_by_name || null,
        decisionByRole: row.decision_by_role || null,
        decisionAt: row.decision_at || null,
        decisionNotes: row.decision_notes || null,
        entryConfirmedAt: row.entry_confirmed_at || null,
        entryConfirmedByGuardId: row.entry_confirmed_by_guard_id || null,
        exitConfirmedAt: row.exit_confirmed_at || null,
        exitConfirmedByGuardId: row.exit_confirmed_by_guard_id || null,
        isEmergencyOverride: Boolean(row.is_emergency_override),
        overrideReason: row.override_reason || null,
        qrPassId: row.qr_pass_id || null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

function mapHistoryRow(row) {
    return {
        id: row.id,
        visitorRequestId: row.visitor_request_id,
        eventType: row.event_type,
        fromStatus: row.from_status || null,
        toStatus: row.to_status || null,
        actorUserId: row.actor_user_id || null,
        actorName: row.actor_name || null,
        actorRole: row.actor_role || null,
        targetUserId: row.target_user_id || null,
        targetRole: row.target_role || null,
        notes: row.notes || null,
        createdAt: row.created_at,
    };
}

async function addHistoryEvent({ visitorRequestId, societyId, eventType, fromStatus = null, toStatus = null, actorUserId = null, actorName = null, actorRole = null, targetUserId = null, targetRole = null, notes = null }) {
    try {
        await (0, supabase_1.query)(`INSERT INTO visitor_request_history (
         visitor_request_id, society_id, event_type, from_status, to_status,
         actor_user_id, actor_name, actor_role, target_user_id, target_role, notes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`, [
            visitorRequestId,
            societyId,
            eventType,
            fromStatus,
            toStatus,
            actorUserId,
            actorName,
            actorRole,
            targetUserId,
            targetRole,
            notes,
        ]);
    }
    catch (err) {
        console.warn('[VISITOR] Failed to write history event:', err?.message);
    }
}

async function sendNotificationSafe(userId, title, body, type, referenceId, data) {
    if (!userId)
        return null;
    try {
        return await (0, notification_service_1.sendNotification)(userId, title, body, type, referenceId, data);
    }
    catch {
        return null;
    }
}

async function emitVisitorSocketToTargets(eventName, payload, targetUserIds) {
    if (!socket_1.io || !Array.isArray(targetUserIds))
        return;
    const unique = [...new Set(targetUserIds.filter(Boolean).map(String))];
    for (const uid of unique) {
        socket_1.io.to(`user:${uid}`).emit(eventName, payload);
    }
}

async function getSocietyGuardIds(societyId) {
    const res = await (0, supabase_1.query)(`SELECT id FROM users WHERE society_id = $1 AND role = 'guard' AND is_active = TRUE`, [societyId]);
    return res.rows.map(r => r.id);
}

async function getSocietyPresident(societyId) {
    const res = await (0, supabase_1.query)(`SELECT id, username, full_name FROM users WHERE society_id = $1 AND role = 'president' AND is_active = TRUE ORDER BY created_at ASC LIMIT 1`, [societyId]);
    return res.rows[0] || null;
}

async function getSecondaryMembersForFamily(societyId, primaryResidentId, flatId) {
    if (!primaryResidentId && !flatId)
        return [];
    const res = await (0, supabase_1.query)(`SELECT id, username, full_name, phone, flat_id, primary_resident_id
       FROM users
       WHERE society_id = $1
         AND role = 'secondary_member'
         AND is_active = TRUE
         AND (
           ($2::uuid IS NOT NULL AND primary_resident_id = $2)
           OR ($3::uuid IS NOT NULL AND flat_id = $3)
         )
       ORDER BY created_at ASC`, [societyId, primaryResidentId || null, flatId || null]);
    return res.rows;
}

async function resolveFlatAndPrimaryResident(societyId, rawFlatCode) {
    const normalized = normalizeFlatCode(rawFlatCode);
    const compactCode = normalized.replace(/[^A-Z0-9]/g, '');
    if (!normalized || !compactCode) {
        throw createHttpError(400, 'Flat number is required.');
    }
    const flatRes = await (0, supabase_1.query)(`SELECT f.id AS flat_id, b.name AS block_name, f.number AS flat_num
       FROM flats f
       JOIN blocks b ON f.block_id = b.id
       WHERE f.society_id = $1
         AND (
           UPPER(btrim(b.name || '-' || f.number)) = $2
           OR REGEXP_REPLACE(UPPER(COALESCE(b.name || '-' || f.number, '')), '[^A-Z0-9]', '', 'g') = $3
           OR (POSITION('-' IN $2) = 0 AND UPPER(btrim(f.number)) = $2)
         )
       LIMIT 1`, [societyId, normalized, compactCode]);
    const flatRow = flatRes.rows[0] || null;
    const resolvedFlatCode = flatRow ? `${flatRow.block_name}-${flatRow.flat_num}`.toUpperCase() : normalized;
    const resolvedCompactCode = resolvedFlatCode.replace(/[^A-Z0-9]/g, '');

    const residentRes = await (0, supabase_1.query)(`SELECT u.id, u.username, u.full_name, u.phone, u.role, u.flat_id, u.requested_flat_number
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.society_id = $1
         AND u.role IN ('resident', 'president')
         AND COALESCE(u.approval_status, 'APPROVED') = 'APPROVED'
         AND u.is_active = TRUE
         AND (
           ($2::uuid IS NOT NULL AND u.flat_id = $2)
           OR UPPER(btrim(COALESCE(u.requested_flat_number, ''))) = $3
           OR REGEXP_REPLACE(UPPER(COALESCE(u.requested_flat_number, '')), '[^A-Z0-9]', '', 'g') = $4
           OR UPPER(btrim(COALESCE(b.name || '-' || f.number, ''))) = $3
           OR REGEXP_REPLACE(UPPER(COALESCE(b.name || '-' || f.number, '')), '[^A-Z0-9]', '', 'g') = $4
           OR (POSITION('-' IN $3) = 0 AND UPPER(btrim(COALESCE(f.number, ''))) = $3)
         )
       ORDER BY CASE WHEN u.role = 'resident' THEN 0 ELSE 1 END, u.created_at ASC
       LIMIT 10`, [societyId, flatRow?.flat_id || null, resolvedFlatCode, resolvedCompactCode]);

    const primaryResident = residentRes.rows[0] || null;
    if (!primaryResident) {
        throw createHttpError(404, `No active primary resident found for flat ${resolvedFlatCode}.`);
    }
    return {
        flatId: flatRow?.flat_id || primaryResident.flat_id || null,
        flatCode: resolvedFlatCode,
        primaryResident,
        flatResidents: residentRes.rows,
    };
}

function scheduleEscalationCheck(requestId, targetStage, whenDate) {
    try {
        if (agenda_1.agenda && typeof agenda_1.agenda.schedule === 'function') {
            agenda_1.agenda.schedule(whenDate, 'society-help-visitor-escalation', {
                requestId,
                targetStage,
            }).catch(() => undefined);
        }
    }
    catch {
    }
}

async function createVisitorApprovalRequest(societyId, guardUserId, dto) {
    await ensureVisitorManagementSchema();

    const visitorName = String(dto.visitorName || '').trim();
    const visitorPhone = String(dto.visitorPhone || '').trim();
    const purpose = String(dto.purpose || '').trim();
    const flatInput = String(dto.flatCode || dto.flatNumber || '').trim();
    const peopleCount = Math.max(1, parseInt(dto.peopleCount ?? 1, 10) || 1);
    const vehicleNumber = dto.vehicleNumber ? String(dto.vehicleNumber).trim().toUpperCase() : null;
    const guardNotes = dto.guardNotes || dto.notes ? String(dto.guardNotes || dto.notes).trim() : null;

    if (visitorName.length < 2) {
        throw createHttpError(400, 'Visitor full name is required.');
    }
    if (!/^\+?[0-9\s()-]{10,18}$/.test(visitorPhone)) {
        throw createHttpError(400, 'Valid visitor mobile number is required (10-15 digits).');
    }
    if (!flatInput) {
        throw createHttpError(400, 'Flat number is required.');
    }
    if (purpose.length < 2) {
        throw createHttpError(400, 'Purpose of visit is required.');
    }
    const rawPhoto = dto.visitorPhoto || dto.visitorPhotoUrl || dto.photo;
    if (!rawPhoto) {
        throw createHttpError(400, 'Visitor photograph captured via camera is required before submitting.');
    }

    const guardRes = await (0, supabase_1.query)('SELECT id, username, full_name, phone, role FROM users WHERE id = $1 AND society_id = $2', [guardUserId, societyId]);
    const guard = guardRes.rows[0];
    if (!guard) {
        throw createHttpError(404, 'Guard account not found in this society.');
    }
    const guardName = guard.full_name || guard.username || 'Security Guard';

    const { flatId, flatCode, primaryResident, flatResidents = [] } = await resolveFlatAndPrimaryResident(societyId, flatInput);
    const storedPhoto = await (0, upload_service_1.saveDataUrlImage)(rawPhoto, { folder: 'visitors' });
    const primaryResidentName = primaryResident.full_name || primaryResident.username || `Flat ${flatCode} Resident`;

    const primaryEscMs = getPrimaryEscalationMs();
    const escalateToSecondaryAt = new Date(Date.now() + primaryEscMs);
    const requestCode = generateRequestCode();

    const insertRes = await (0, supabase_1.query)(`INSERT INTO visitor_requests (
         request_code, society_id, flat_id, flat_code,
         visitor_name, visitor_phone, purpose, visitor_photo_url,
         people_count, vehicle_number, guard_notes,
         guard_id, guard_name,
         primary_resident_id, primary_resident_name,
         status, escalation_stage, current_approver_role,
         request_submitted_at, primary_notified_at, escalate_to_secondary_at
       ) VALUES (
         $1, $2, $3, $4,
         $5, $6, $7, $8,
         $9, $10, $11,
         $12, $13,
         $14, $15,
         'PENDING_APPROVAL', 'PRIMARY', 'resident',
         NOW(), NOW(), $16
       ) RETURNING *`, [
        requestCode,
        societyId,
        flatId,
        flatCode,
        visitorName,
        visitorPhone,
        purpose,
        storedPhoto.url,
        peopleCount,
        vehicleNumber,
        guardNotes,
        guardUserId,
        guardName,
        primaryResident.id,
        primaryResidentName,
        escalateToSecondaryAt.toISOString(),
    ]);
    const request = mapVisitorRequestRow(insertRes.rows[0]);

    await addHistoryEvent({
        visitorRequestId: request.id,
        societyId,
        eventType: 'SUBMITTED',
        fromStatus: null,
        toStatus: 'PENDING_APPROVAL',
        actorUserId: guardUserId,
        actorName: guardName,
        actorRole: guard.role,
        targetUserId: primaryResident.id,
        targetRole: 'resident',
        notes: `Visitor ${visitorName} (${peopleCount} person${peopleCount > 1 ? 's' : ''}) registered at gate for Flat ${flatCode}.`,
    });

    const flatResidentIds = [...new Set([primaryResident.id, ...flatResidents.map(r => r.id)].filter(Boolean).map(String))];
    for (const resId of flatResidentIds) {
        await sendNotificationSafe(
            resId,
            `Visitor Waiting at Gate (${flatCode})`,
            `${visitorName} (${visitorPhone}) wants to visit Flat ${flatCode} for "${purpose}". Registered by ${guardName}.`,
            'VISITOR_APPROVAL_REQUEST',
            request.id,
            {
                requestId: request.id,
                requestCode: request.requestCode,
                flatCode,
                visitorName,
                visitorPhone,
                purpose,
                visitorPhotoUrl: request.visitorPhotoUrl,
                peopleCount,
                guardName,
                stage: 'PRIMARY',
            }
        );
    }

    const secondaryMembers = await getSecondaryMembersForFamily(societyId, primaryResident.id, flatId);
    for (const sm of secondaryMembers) {
        if (flatResidentIds.includes(String(sm.id)))
            continue;
        await sendNotificationSafe(
            sm.id,
            `Visitor Waiting at Gate (${flatCode})`,
            `${visitorName} (${visitorPhone}) wants to visit Flat ${flatCode} for "${purpose}". Registered by ${guardName}.`,
            'VISITOR_APPROVAL_REQUEST',
            request.id,
            {
                requestId: request.id,
                requestCode: request.requestCode,
                flatCode,
                visitorName,
                visitorPhone,
                purpose,
                visitorPhotoUrl: request.visitorPhotoUrl,
                peopleCount,
                guardName,
                stage: 'PRIMARY',
            }
        );
    }

    const guardIds = await getSocietyGuardIds(societyId);
    await emitVisitorSocketToTargets('visitor:request:new', request, [
        ...flatResidentIds,
        ...secondaryMembers.map(m => m.id),
        ...guardIds,
    ]);

    (0, audit_service_1.log)(guardUserId, societyId, 'VISITOR_APPROVAL_REQUESTED', request.id, 'VisitorRequest', {
        requestCode,
        flatCode,
        primaryResidentId: primaryResident.id,
    });

    scheduleEscalationCheck(request.id, 'SECONDARY', escalateToSecondaryAt);
    return request;
}

async function escalateToCommitteeInternal(row, reasonNote) {
    const societyId = row.society_id;
    const president = await getSocietyPresident(societyId);
    const committeeUserId = president?.id || null;
    const expiresAt = new Date(Date.now() + getCommitteeExpiryMs());

    const updateRes = await (0, supabase_1.query)(`UPDATE visitor_requests
       SET status = 'ESCALATED',
           escalation_stage = 'COMMITTEE',
           current_approver_role = 'president',
           committee_user_id = $1,
           escalated_to_committee_at = NOW(),
           expires_at = $2,
           updated_at = NOW()
       WHERE id = $3
         AND status IN ('PENDING_APPROVAL', 'ESCALATED')
         AND escalation_stage = $4
       RETURNING *`, [committeeUserId, expiresAt.toISOString(), row.id, row.escalation_stage]);
    if (updateRes.rows.length === 0)
        return null;

    const updated = mapVisitorRequestRow(updateRes.rows[0]);
    await addHistoryEvent({
        visitorRequestId: updated.id,
        societyId,
        eventType: 'ESCALATED_TO_COMMITTEE',
        fromStatus: row.status,
        toStatus: 'ESCALATED',
        actorUserId: null,
        actorName: 'System Escalation',
        actorRole: 'system',
        targetUserId: committeeUserId,
        targetRole: 'president',
        notes: reasonNote || `Escalated to Society Committee/President for Flat ${updated.flatCode}.`,
    });

    if (committeeUserId) {
        await sendNotificationSafe(
            committeeUserId,
            `Escalated Visitor Request (${updated.flatCode})`,
            `${updated.visitorName} for Flat ${updated.flatCode} had no family response and was escalated to Society Committee.`,
            'VISITOR_ESCALATED_COMMITTEE',
            updated.id,
            {
                requestId: updated.id,
                requestCode: updated.requestCode,
                flatCode: updated.flatCode,
                visitorName: updated.visitorName,
                visitorPhotoUrl: updated.visitorPhotoUrl,
                stage: 'COMMITTEE',
            }
        );
    }

    const guardIds = await getSocietyGuardIds(societyId);
    for (const gid of guardIds) {
        await sendNotificationSafe(
            gid,
            `Visitor Escalated to Committee (${updated.flatCode})`,
            `No response from Flat ${updated.flatCode}. Request ${updated.requestCode} escalated to Society Committee/President.`,
            'VISITOR_ESCALATED_GUARD',
            updated.id,
            {
                requestId: updated.id,
                flatCode: updated.flatCode,
                status: 'ESCALATED',
                stage: 'COMMITTEE',
            }
        );
    }

    await emitVisitorSocketToTargets('visitor:request:updated', updated, [
        updated.primaryResidentId,
        committeeUserId,
        ...guardIds,
    ]);
    scheduleEscalationCheck(updated.id, 'EXPIRE', expiresAt);
    return updated;
}

async function processVisitorEscalation(requestId, targetStage) {
    await ensureVisitorManagementSchema();
    const res = await (0, supabase_1.query)('SELECT * FROM visitor_requests WHERE id = $1 LIMIT 1', [requestId]);
    const row = res.rows[0];
    if (!row)
        return null;
    if (row.status !== 'PENDING_APPROVAL' && row.status !== 'ESCALATED') {
        return null;
    }

    if (targetStage === 'SECONDARY' && row.escalation_stage === 'PRIMARY' && row.status === 'PENDING_APPROVAL') {
        const secondaryMembers = await getSecondaryMembersForFamily(row.society_id, row.primary_resident_id, row.flat_id);
        if (secondaryMembers.length === 0) {
            return escalateToCommitteeInternal(
                row,
                `Primary resident did not respond within 2 minutes and no secondary family member is registered; escalated directly to Committee.`
            );
        }
        const firstSecondaryId = secondaryMembers[0].id;
        const escalateToCommitteeAt = new Date(Date.now() + getSecondaryEscalationMs());
        const updateRes = await (0, supabase_1.query)(`UPDATE visitor_requests
           SET status = 'ESCALATED',
               escalation_stage = 'SECONDARY',
               current_approver_role = 'secondary_member',
               secondary_member_id = $1,
               escalated_to_secondary_at = NOW(),
               escalate_to_committee_at = $2,
               updated_at = NOW()
           WHERE id = $3
             AND status = 'PENDING_APPROVAL'
             AND escalation_stage = 'PRIMARY'
           RETURNING *`, [firstSecondaryId, escalateToCommitteeAt.toISOString(), row.id]);
        if (updateRes.rows.length === 0)
            return null;

        const updated = mapVisitorRequestRow(updateRes.rows[0]);
        await addHistoryEvent({
            visitorRequestId: updated.id,
            societyId: updated.societyId,
            eventType: 'ESCALATED_TO_SECONDARY',
            fromStatus: 'PENDING_APPROVAL',
            toStatus: 'ESCALATED',
            actorName: 'System Escalation',
            actorRole: 'system',
            targetUserId: firstSecondaryId,
            targetRole: 'secondary_member',
            notes: `Primary resident did not respond within 2 minutes; escalated to ${secondaryMembers.length} secondary family member(s).`,
        });

        for (const member of secondaryMembers) {
            await sendNotificationSafe(
                member.id,
                `Escalated Visitor Request (${updated.flatCode})`,
                `${updated.visitorName} (${updated.visitorPhone}) is waiting at the gate for Flat ${updated.flatCode}. Primary resident did not respond.`,
                'VISITOR_ESCALATED_SECONDARY',
                updated.id,
                {
                    requestId: updated.id,
                    requestCode: updated.requestCode,
                    flatCode: updated.flatCode,
                    visitorName: updated.visitorName,
                    visitorPhone: updated.visitorPhone,
                    purpose: updated.purpose,
                    visitorPhotoUrl: updated.visitorPhotoUrl,
                    stage: 'SECONDARY',
                }
            );
        }

        const guardIds = await getSocietyGuardIds(updated.societyId);
        for (const gid of guardIds) {
            await sendNotificationSafe(
                gid,
                `Escalated to Secondary Member (${updated.flatCode})`,
                `Primary resident did not respond for ${updated.visitorName}. Request escalated to secondary family member.`,
                'VISITOR_ESCALATED_GUARD',
                updated.id,
                {
                    requestId: updated.id,
                    flatCode: updated.flatCode,
                    status: 'ESCALATED',
                    stage: 'SECONDARY',
                }
            );
        }

        await emitVisitorSocketToTargets('visitor:request:updated', updated, [
            updated.primaryResidentId,
            ...secondaryMembers.map(m => m.id),
            ...guardIds,
        ]);
        scheduleEscalationCheck(updated.id, 'COMMITTEE', escalateToCommitteeAt);
        return updated;
    }

    if (targetStage === 'COMMITTEE' && row.escalation_stage === 'SECONDARY' && row.status === 'ESCALATED') {
        return escalateToCommitteeInternal(
            row,
            `Secondary family member did not respond within escalation period; escalated to Society Committee/President.`
        );
    }

    if (targetStage === 'EXPIRE' && row.escalation_stage === 'COMMITTEE' && (row.status === 'ESCALATED' || row.status === 'PENDING_APPROVAL')) {
        const expRes = await (0, supabase_1.query)(`UPDATE visitor_requests
           SET status = 'EXPIRED',
               escalation_stage = 'RESOLVED',
               updated_at = NOW()
           WHERE id = $1
             AND status IN ('PENDING_APPROVAL', 'ESCALATED')
             AND escalation_stage = 'COMMITTEE'
           RETURNING *`, [row.id]);
        if (expRes.rows.length === 0)
            return null;
        const updated = mapVisitorRequestRow(expRes.rows[0]);
        await addHistoryEvent({
            visitorRequestId: updated.id,
            societyId: updated.societyId,
            eventType: 'EXPIRED',
            fromStatus: row.status,
            toStatus: 'EXPIRED',
            actorName: 'System Expiry',
            actorRole: 'system',
            notes: 'Visitor approval request expired without response.',
        });
        const guardIds = await getSocietyGuardIds(updated.societyId);
        await emitVisitorSocketToTargets('visitor:request:updated', updated, [
            updated.primaryResidentId,
            updated.committeeUserId,
            ...guardIds,
        ]);
        return updated;
    }

    return null;
}

async function processDueVisitorEscalations() {
    await ensureVisitorManagementSchema();
    const duePrimary = await (0, supabase_1.query)(`SELECT id FROM visitor_requests
       WHERE status = 'PENDING_APPROVAL'
         AND escalation_stage = 'PRIMARY'
         AND escalate_to_secondary_at IS NOT NULL
         AND escalate_to_secondary_at <= NOW()
       LIMIT 25`);
    for (const row of duePrimary.rows) {
        await processVisitorEscalation(row.id, 'SECONDARY');
    }

    const dueSecondary = await (0, supabase_1.query)(`SELECT id FROM visitor_requests
       WHERE status = 'ESCALATED'
         AND escalation_stage = 'SECONDARY'
         AND escalate_to_committee_at IS NOT NULL
         AND escalate_to_committee_at <= NOW()
       LIMIT 25`);
    for (const row of dueSecondary.rows) {
        await processVisitorEscalation(row.id, 'COMMITTEE');
    }

    const dueExpire = await (0, supabase_1.query)(`SELECT id FROM visitor_requests
       WHERE status IN ('PENDING_APPROVAL', 'ESCALATED')
         AND escalation_stage = 'COMMITTEE'
         AND expires_at IS NOT NULL
         AND expires_at <= NOW()
       LIMIT 25`);
    for (const row of dueExpire.rows) {
        await processVisitorEscalation(row.id, 'EXPIRE');
    }
}

async function getUserFamilyScope(userId, societyId) {
    const res = await (0, supabase_1.query)(`SELECT u.id, u.role, u.society_id, u.flat_id, u.primary_resident_id,
              u.requested_flat_number, u.full_name, u.username, u.is_active,
              b.name AS block_name, f.number AS flat_num
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1 AND u.society_id = $2
       LIMIT 1`, [userId, societyId]);
    const u = res.rows[0];
    if (!u || u.is_active === false)
        return null;
    const flatCode = normalizeFlatCode(
        u.requested_flat_number || (u.block_name && u.flat_num ? `${u.block_name}-${u.flat_num}` : u.flat_num || '')
    );
    return {
        ...u,
        flatCode: flatCode || null,
        displayName: u.full_name || u.username || 'Member',
    };
}

function buildStatusFilterSql(statusFilter, params) {
    const status = String(statusFilter || 'ALL').toUpperCase();
    if (!status || status === 'ALL')
        return '';
    if (status === 'PENDING') {
        return ` AND vr.status IN ('PENDING_APPROVAL', 'ESCALATED')`;
    }
    if (status === 'ENTRY_COMPLETED') {
        return ` AND vr.status IN ('CURRENTLY_INSIDE', 'EXITED')`;
    }
    if (status === 'HISTORY') {
        return ` AND vr.status IN ('APPROVED', 'REJECTED', 'CURRENTLY_INSIDE', 'EXITED', 'EXPIRED')`;
    }
    params.push(status);
    return ` AND vr.status = $${params.length}`;
}

async function listVisitorRequests(societyId, actorUser, filters = {}) {
    await ensureVisitorManagementSchema();
    // Opportunistically process any due escalations so real-time status is always accurate
    await processDueVisitorEscalations().catch(() => undefined);

    const params = [societyId];
    let whereSql = `vr.society_id = $1`;

    if (actorUser.role === 'resident') {
        const scope = await getUserFamilyScope(actorUser.userId, societyId);
        if (!scope) {
            throw createHttpError(403, 'Resident account not found in this society');
        }
        params.push(actorUser.userId);
        const uidIdx = params.length;
        const compactScopeFlat = scope.flatCode ? scope.flatCode.replace(/[^A-Z0-9]/g, '') : null;
        if (scope.flat_id && compactScopeFlat) {
            params.push(scope.flat_id, compactScopeFlat);
            whereSql += ` AND (vr.primary_resident_id = $${uidIdx} OR vr.flat_id = $${uidIdx + 1} OR REGEXP_REPLACE(UPPER(COALESCE(vr.flat_code, '')), '[^A-Z0-9]', '', 'g') = $${uidIdx + 2})`;
        }
        else if (compactScopeFlat) {
            params.push(compactScopeFlat);
            whereSql += ` AND (vr.primary_resident_id = $${uidIdx} OR REGEXP_REPLACE(UPPER(COALESCE(vr.flat_code, '')), '[^A-Z0-9]', '', 'g') = $${uidIdx + 1})`;
        }
        else {
            whereSql += ` AND vr.primary_resident_id = $${uidIdx}`;
        }
    }
    else if (actorUser.role === 'secondary_member') {
        const scope = await getUserFamilyScope(actorUser.userId, societyId);
        if (!scope || !scope.primary_resident_id || !scope.flat_id) {
            throw createHttpError(403, 'Secondary member is not linked to an active family flat');
        }
        params.push(scope.primary_resident_id, scope.flat_id);
        whereSql += ` AND vr.primary_resident_id = $${params.length - 1} AND vr.flat_id = $${params.length}`;
    }
    else if (actorUser.role === 'president') {
        const presScope = String(filters.scope || 'ALL').toUpperCase();
        if (presScope === 'ESCALATED') {
            whereSql += ` AND vr.escalation_stage = 'COMMITTEE'`;
        }
    }
    else if (actorUser.role !== 'guard') {
        throw createHttpError(403, 'Forbidden: role cannot access visitor gate records');
    }

    whereSql += buildStatusFilterSql(filters.status, params);

    if (filters.flatCode && String(filters.flatCode).trim() && (actorUser.role === 'guard' || actorUser.role === 'president')) {
        params.push(`%${normalizeFlatCode(filters.flatCode)}%`);
        whereSql += ` AND UPPER(vr.flat_code) LIKE $${params.length}`;
    }
    const searchVal = String(filters.search || filters.visitorName || '').trim();
    if (searchVal) {
        params.push(`%${searchVal}%`);
        const idx = params.length;
        whereSql += ` AND (vr.visitor_name ILIKE $${idx} OR vr.visitor_phone ILIKE $${idx} OR vr.request_code ILIKE $${idx} OR vr.purpose ILIKE $${idx} OR vr.flat_code ILIKE $${idx})`;
    }
    if (filters.date && /^\d{4}-\d{2}-\d{2}$/.test(String(filters.date).trim())) {
        params.push(String(filters.date).trim());
        whereSql += ` AND DATE(vr.request_submitted_at) = $${params.length}::date`;
    }

    const limit = Math.min(Math.max(1, parseInt(filters.limit || 100, 10) || 100), 200);
    params.push(limit);

    const res = await (0, supabase_1.query)(`SELECT vr.*
       FROM visitor_requests vr
       WHERE ${whereSql}
       ORDER BY vr.request_submitted_at DESC
       LIMIT $${params.length}`, params);

    return {
        requests: res.rows.map(mapVisitorRequestRow),
    };
}

async function assertActorCanViewRequest(row, actorUser) {
    if (row.society_id !== actorUser.societyId) {
        throw createHttpError(403, 'Forbidden: cross-society access denied');
    }
    if (actorUser.role === 'guard' || actorUser.role === 'president') {
        return;
    }
    if (actorUser.role === 'resident') {
        const scope = await getUserFamilyScope(actorUser.userId, actorUser.societyId);
        const matches = row.primary_resident_id === actorUser.userId ||
            (scope?.flat_id && row.flat_id === scope.flat_id) ||
            (scope?.flatCode && row.flat_code === scope.flatCode);
        if (!matches) {
            throw createHttpError(403, 'Forbidden: you can only view visitor requests for your own flat');
        }
        return;
    }
    if (actorUser.role === 'secondary_member') {
        const scope = await getUserFamilyScope(actorUser.userId, actorUser.societyId);
        const matches = scope?.primary_resident_id &&
            scope?.flat_id &&
            row.primary_resident_id === scope.primary_resident_id &&
            row.flat_id === scope.flat_id;
        if (!matches) {
            throw createHttpError(403, 'Forbidden: secondary member can only access their linked family visitor requests');
        }
        return;
    }
    throw createHttpError(403, 'Forbidden');
}

async function getVisitorRequestDetail(requestId, actorUser) {
    await ensureVisitorManagementSchema();
    if (!UUID_REGEX.test(String(requestId || ''))) {
        throw createHttpError(400, 'Invalid visitor request ID');
    }
    await processDueVisitorEscalations().catch(() => undefined);
    const reqRes = await (0, supabase_1.query)('SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2 LIMIT 1', [requestId, actorUser.societyId]);
    const row = reqRes.rows[0];
    if (!row) {
        throw createHttpError(404, 'Visitor request not found');
    }
    await assertActorCanViewRequest(row, actorUser);
    const histRes = await (0, supabase_1.query)('SELECT * FROM visitor_request_history WHERE visitor_request_id = $1 ORDER BY created_at ASC', [requestId]);
    return {
        request: mapVisitorRequestRow(row),
        history: histRes.rows.map(mapHistoryRow),
    };
}

async function decideVisitorRequest(requestId, actorUser, decision, notes) {
    await ensureVisitorManagementSchema();
    if (!UUID_REGEX.test(String(requestId || ''))) {
        throw createHttpError(400, 'Invalid visitor request ID');
    }
    const normalizedDecision = String(decision || '').toUpperCase();
    if (normalizedDecision !== 'APPROVED' && normalizedDecision !== 'REJECTED') {
        throw createHttpError(400, 'Decision must be APPROVED or REJECTED');
    }

    const reqRes = await (0, supabase_1.query)('SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2 LIMIT 1', [requestId, actorUser.societyId]);
    const row = reqRes.rows[0];
    if (!row) {
        throw createHttpError(404, 'Visitor request not found');
    }

    const actorScope = await getUserFamilyScope(actorUser.userId, actorUser.societyId);
    if (!actorScope) {
        throw createHttpError(403, 'User account not found in this society');
    }

    if (actorUser.role === 'resident') {
        const ownsFlat = row.primary_resident_id === actorUser.userId ||
            (actorScope.flat_id && row.flat_id === actorScope.flat_id);
        if (!ownsFlat) {
            throw createHttpError(403, 'You are not authorized to approve or reject requests for another flat.');
        }
    }
    else if (actorUser.role === 'secondary_member') {
        const belongsToFamily = actorScope.primary_resident_id &&
            actorScope.flat_id &&
            row.primary_resident_id === actorScope.primary_resident_id &&
            row.flat_id === actorScope.flat_id;
        if (!belongsToFamily) {
            throw createHttpError(403, 'You are not authorized to approve or reject requests for another family.');
        }
    }
    else if (actorUser.role === 'president') {
        const isOwnFlat = row.primary_resident_id === actorUser.userId;
        if (!isOwnFlat && row.escalation_stage !== 'COMMITTEE') {
            throw createHttpError(403, 'Committee/President can only decide requests escalated to the committee or for their own flat.');
        }
    }
    else {
        throw createHttpError(403, 'Only authorized residents, secondary family members, or society committee can decide visitor requests.');
    }

    if (row.status !== 'PENDING_APPROVAL' && row.status !== 'ESCALATED') {
        throw createHttpError(409, `This visitor request has already been resolved (${formatDisplayStatus(row.status)}).`);
    }

    const cleanNotes = typeof notes === 'string' && notes.trim() ? notes.trim() : null;
    const updateRes = await (0, supabase_1.query)(`UPDATE visitor_requests
       SET status = $1,
           escalation_stage = 'RESOLVED',
           decision_by_user_id = $2,
           decision_by_name = $3,
           decision_by_role = $4,
           decision_at = NOW(),
           decision_notes = $5,
           updated_at = NOW()
       WHERE id = $6
         AND society_id = $7
         AND status IN ('PENDING_APPROVAL', 'ESCALATED')
       RETURNING *`, [
        normalizedDecision,
        actorUser.userId,
        actorScope.displayName,
        actorUser.role,
        cleanNotes,
        requestId,
        actorUser.societyId,
    ]);

    if (updateRes.rows.length === 0) {
        throw createHttpError(409, 'This visitor request was already decided by another approver.');
    }

    const updated = mapVisitorRequestRow(updateRes.rows[0]);
    await addHistoryEvent({
        visitorRequestId: updated.id,
        societyId: updated.societyId,
        eventType: normalizedDecision,
        fromStatus: row.status,
        toStatus: normalizedDecision,
        actorUserId: actorUser.userId,
        actorName: actorScope.displayName,
        actorRole: actorUser.role,
        notes: cleanNotes || `${normalizedDecision === 'APPROVED' ? 'Approved' : 'Rejected'} by ${actorScope.displayName} (${actorUser.role}).`,
    });

    const guardIds = await getSocietyGuardIds(updated.societyId);
    const notifTitle = normalizedDecision === 'APPROVED'
        ? `Visitor Approved (${updated.flatCode})`
        : `Visitor Rejected (${updated.flatCode})`;
    const notifBody = normalizedDecision === 'APPROVED'
        ? `${updated.visitorName} was APPROVED by ${actorScope.displayName} for Flat ${updated.flatCode}. You may confirm entry.`
        : `${updated.visitorName} was REJECTED by ${actorScope.displayName} for Flat ${updated.flatCode}. Do not allow entry.`;
    const notifType = normalizedDecision === 'APPROVED' ? 'VISITOR_REQUEST_APPROVED' : 'VISITOR_REQUEST_REJECTED';

    for (const gid of guardIds) {
        await sendNotificationSafe(gid, notifTitle, notifBody, notifType, updated.id, {
            requestId: updated.id,
            requestCode: updated.requestCode,
            flatCode: updated.flatCode,
            status: normalizedDecision,
            decisionByName: actorScope.displayName,
        });
    }

    const secondaryMembers = await getSecondaryMembersForFamily(updated.societyId, updated.primaryResidentId, updated.flatId);
    const otherFamilyTargets = [
        updated.primaryResidentId,
        ...secondaryMembers.map(m => m.id),
        updated.committeeUserId,
    ].filter(id => id && String(id) !== String(actorUser.userId));

    const actorRoleLabel = actorUser.role === 'secondary_member'
        ? 'Secondary Family Member'
        : actorUser.role === 'president'
            ? 'Society Committee'
            : 'Primary Resident';
    const familyNotifTitle = normalizedDecision === 'APPROVED'
        ? `Family Visitor Approved (${updated.flatCode})`
        : `Family Visitor Rejected (${updated.flatCode})`;
    const familyNotifBody = normalizedDecision === 'APPROVED'
        ? `${updated.visitorName} was approved by ${actorScope.displayName} (${actorRoleLabel}) for Flat ${updated.flatCode}.`
        : `${updated.visitorName} was rejected by ${actorScope.displayName} (${actorRoleLabel}) for Flat ${updated.flatCode}.`;
    const uniqueFamilyNotifyIds = [...new Set([
        updated.primaryResidentId,
        ...secondaryMembers.map(m => m.id),
    ].filter(id => id && String(id) !== String(actorUser.userId)).map(String))];
    for (const famUserId of uniqueFamilyNotifyIds) {
        await sendNotificationSafe(famUserId, familyNotifTitle, familyNotifBody, 'VISITOR_FAMILY_DECISION', updated.id, {
            requestId: updated.id,
            requestCode: updated.requestCode,
            flatCode: updated.flatCode,
            status: normalizedDecision,
            decisionByUserId: actorUser.userId,
            decisionByName: actorScope.displayName,
            decisionByRole: actorUser.role,
        });
    }

    await emitVisitorSocketToTargets('visitor:request:updated', updated, [
        actorUser.userId,
        ...otherFamilyTargets,
        ...guardIds,
    ]);

    (0, audit_service_1.log)(actorUser.userId, updated.societyId, `VISITOR_REQUEST_${normalizedDecision}`, updated.id, 'VisitorRequest', {
        flatCode: updated.flatCode,
        decisionByRole: actorUser.role,
    });

    return updated;
}

async function confirmVisitorEntry(requestId, guardUserId, societyId) {
    await ensureVisitorManagementSchema();
    if (!UUID_REGEX.test(String(requestId || ''))) {
        throw createHttpError(400, 'Invalid visitor request ID');
    }
    const checkRes = await (0, supabase_1.query)('SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2 LIMIT 1', [requestId, societyId]);
    const existing = checkRes.rows[0];
    if (!existing) {
        throw createHttpError(404, 'Visitor request not found');
    }
    if (existing.status !== 'APPROVED') {
        throw createHttpError(400, `Visitor entry not allowed: current status is ${formatDisplayStatus(existing.status)}. Resident approval or authorized emergency override is required.`);
    }

    const guardRes = await (0, supabase_1.query)('SELECT username, full_name, role FROM users WHERE id = $1', [guardUserId]);
    const guardName = guardRes.rows[0]?.full_name || guardRes.rows[0]?.username || 'Security Guard';

    const updateRes = await (0, supabase_1.query)(`UPDATE visitor_requests
       SET status = 'CURRENTLY_INSIDE',
           entry_confirmed_at = NOW(),
           entry_confirmed_by_guard_id = $1,
           updated_at = NOW()
       WHERE id = $2 AND society_id = $3 AND status = 'APPROVED'
       RETURNING *`, [guardUserId, requestId, societyId]);
    if (updateRes.rows.length === 0) {
        throw createHttpError(409, 'Visitor entry could not be confirmed because status changed.');
    }

    const updated = mapVisitorRequestRow(updateRes.rows[0]);
    await addHistoryEvent({
        visitorRequestId: updated.id,
        societyId,
        eventType: 'ENTRY_CONFIRMED',
        fromStatus: 'APPROVED',
        toStatus: 'CURRENTLY_INSIDE',
        actorUserId: guardUserId,
        actorName: guardName,
        actorRole: guardRes.rows[0]?.role || 'guard',
        notes: `Visitor ${updated.visitorName} entered society for Flat ${updated.flatCode}.`,
    });

    const secondaryMembers = await getSecondaryMembersForFamily(societyId, updated.primaryResidentId, updated.flatId);
    const notifyUsers = [updated.primaryResidentId, ...secondaryMembers.map(m => m.id)].filter(Boolean);
    for (const uid of notifyUsers) {
        await sendNotificationSafe(
            uid,
            `Visitor Entered (${updated.flatCode})`,
            `${updated.visitorName} has entered the society for Flat ${updated.flatCode} (checked in by ${guardName}).`,
            'VISITOR_ENTRY_CONFIRMED',
            updated.id,
            { requestId: updated.id, flatCode: updated.flatCode, status: 'CURRENTLY_INSIDE' }
        );
    }

    const guardIds = await getSocietyGuardIds(societyId);
    await emitVisitorSocketToTargets('visitor:request:updated', updated, [
        ...notifyUsers,
        updated.committeeUserId,
        ...guardIds,
    ]);

    return updated;
}

async function confirmVisitorExit(requestId, guardUserId, societyId) {
    await ensureVisitorManagementSchema();
    if (!UUID_REGEX.test(String(requestId || ''))) {
        throw createHttpError(400, 'Invalid visitor request ID');
    }
    const checkRes = await (0, supabase_1.query)('SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2 LIMIT 1', [requestId, societyId]);
    const existing = checkRes.rows[0];
    if (!existing) {
        throw createHttpError(404, 'Visitor request not found');
    }
    if (existing.status !== 'CURRENTLY_INSIDE') {
        throw createHttpError(400, `Cannot record exit: visitor is not currently inside (status: ${formatDisplayStatus(existing.status)}).`);
    }

    const guardRes = await (0, supabase_1.query)('SELECT username, full_name, role FROM users WHERE id = $1', [guardUserId]);
    const guardName = guardRes.rows[0]?.full_name || guardRes.rows[0]?.username || 'Security Guard';

    const updateRes = await (0, supabase_1.query)(`UPDATE visitor_requests
       SET status = 'EXITED',
           exit_confirmed_at = NOW(),
           exit_confirmed_by_guard_id = $1,
           updated_at = NOW()
       WHERE id = $2 AND society_id = $3 AND status = 'CURRENTLY_INSIDE'
       RETURNING *`, [guardUserId, requestId, societyId]);
    if (updateRes.rows.length === 0) {
        throw createHttpError(409, 'Visitor exit could not be confirmed because status changed.');
    }

    const updated = mapVisitorRequestRow(updateRes.rows[0]);
    await addHistoryEvent({
        visitorRequestId: updated.id,
        societyId,
        eventType: 'EXIT_CONFIRMED',
        fromStatus: 'CURRENTLY_INSIDE',
        toStatus: 'EXITED',
        actorUserId: guardUserId,
        actorName: guardName,
        actorRole: guardRes.rows[0]?.role || 'guard',
        notes: `Visitor ${updated.visitorName} exited the society.`,
    });

    const secondaryMembers = await getSecondaryMembersForFamily(societyId, updated.primaryResidentId, updated.flatId);
    const notifyUsers = [updated.primaryResidentId, ...secondaryMembers.map(m => m.id)].filter(Boolean);
    for (const uid of notifyUsers) {
        await sendNotificationSafe(
            uid,
            `Visitor Exited (${updated.flatCode})`,
            `${updated.visitorName} has exited the society (recorded by ${guardName}).`,
            'VISITOR_EXIT_CONFIRMED',
            updated.id,
            { requestId: updated.id, flatCode: updated.flatCode, status: 'EXITED' }
        );
    }

    const guardIds = await getSocietyGuardIds(societyId);
    await emitVisitorSocketToTargets('visitor:request:updated', updated, [
        ...notifyUsers,
        updated.committeeUserId,
        ...guardIds,
    ]);

    return updated;
}

async function emergencyOverrideEntry(requestId, guardUserId, societyId, reason) {
    await ensureVisitorManagementSchema();
    if (!UUID_REGEX.test(String(requestId || ''))) {
        throw createHttpError(400, 'Invalid visitor request ID');
    }
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 5) {
        throw createHttpError(400, 'An emergency or authorized override reason (min 5 characters) is required.');
    }
    const guardRes = await (0, supabase_1.query)('SELECT username, full_name, role FROM users WHERE id = $1', [guardUserId]);
    const guardName = guardRes.rows[0]?.full_name || guardRes.rows[0]?.username || 'Security Guard';
    const actorRole = guardRes.rows[0]?.role || 'guard';

    const updateRes = await (0, supabase_1.query)(`UPDATE visitor_requests
       SET status = 'CURRENTLY_INSIDE',
           escalation_stage = 'RESOLVED',
           is_emergency_override = TRUE,
           override_reason = $1,
           decision_by_user_id = $2,
           decision_by_name = $3,
           decision_by_role = $4,
           decision_at = NOW(),
           entry_confirmed_at = NOW(),
           entry_confirmed_by_guard_id = $2,
           updated_at = NOW()
       WHERE id = $5 AND society_id = $6 AND status IN ('PENDING_APPROVAL', 'ESCALATED')
       RETURNING *`, [cleanReason, guardUserId, guardName, actorRole, requestId, societyId]);

    if (updateRes.rows.length === 0) {
        throw createHttpError(409, 'Emergency override is only allowed on pending or escalated requests.');
    }

    const updated = mapVisitorRequestRow(updateRes.rows[0]);
    await addHistoryEvent({
        visitorRequestId: updated.id,
        societyId,
        eventType: 'EMERGENCY_OVERRIDE',
        fromStatus: 'PENDING_APPROVAL',
        toStatus: 'CURRENTLY_INSIDE',
        actorUserId: guardUserId,
        actorName: guardName,
        actorRole,
        notes: `Emergency / authorized override entry: ${cleanReason}`,
    });

    const president = await getSocietyPresident(societyId);
    const secondaryMembers = await getSecondaryMembersForFamily(societyId, updated.primaryResidentId, updated.flatId);
    const notifyUsers = [updated.primaryResidentId, ...secondaryMembers.map(m => m.id), president?.id].filter(Boolean);
    for (const uid of [...new Set(notifyUsers.map(String))]) {
        await sendNotificationSafe(
            uid,
            `Emergency Gate Override (${updated.flatCode})`,
            `${guardName} admitted ${updated.visitorName} for Flat ${updated.flatCode} via emergency override: ${cleanReason}`,
            'VISITOR_EMERGENCY_OVERRIDE',
            updated.id,
            { requestId: updated.id, flatCode: updated.flatCode, status: 'CURRENTLY_INSIDE', overrideReason: cleanReason }
        );
    }

    const guardIds = await getSocietyGuardIds(societyId);
    await emitVisitorSocketToTargets('visitor:request:updated', updated, [...notifyUsers, ...guardIds]);
    (0, audit_service_1.log)(guardUserId, societyId, 'VISITOR_EMERGENCY_OVERRIDE', updated.id, 'VisitorRequest', {
        flatCode: updated.flatCode,
        reason: cleanReason,
    });

    return updated;
}
