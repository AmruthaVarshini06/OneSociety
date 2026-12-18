"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logManualVisitor = logManualVisitor;
exports.markManualVisitorExit = markManualVisitorExit;
exports.getCurrentlyInsideManualVisitors = getCurrentlyInsideManualVisitors;
exports.recordShiftHandover = recordShiftHandover;
exports.getShiftHandovers = getShiftHandovers;
exports.markShiftHandoverRead = markShiftHandoverRead;
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const audit_service_1 = require("../../../shared/audit/audit.service");
const socket_1 = require("../../../config/socket");
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let shiftHandoversTableReady = false;
async function ensureShiftHandoversTable() {
    if (shiftHandoversTableReady)
        return;
    await (0, supabase_1.query)(`CREATE TABLE IF NOT EXISTS shift_handovers (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      society_id UUID REFERENCES societies(id) ON DELETE CASCADE,
      from_guard_id UUID REFERENCES users(id) ON DELETE SET NULL,
      from_guard_name VARCHAR(255) NOT NULL,
      to_guard_id UUID REFERENCES users(id) ON DELETE SET NULL,
      to_guard_name VARCHAR(255) NOT NULL,
      notes TEXT NOT NULL,
      active_inside_count INTEGER DEFAULT 0,
      is_read BOOLEAN DEFAULT FALSE,
      read_at TIMESTAMP WITH TIME ZONE,
      acknowledged_by_guard_id UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    )`);
    shiftHandoversTableReady = true;
}
function mapHandoverRow(row) {
    return {
        _id: row.id,
        id: row.id,
        societyId: row.society_id,
        fromGuardId: row.from_guard_id,
        fromGuardName: row.from_guard_name,
        toGuardId: row.to_guard_id,
        toGuardName: row.to_guard_name,
        notes: row.notes,
        activeInsideCount: Number(row.active_inside_count || 0),
        isRead: Boolean(row.is_read),
        readAt: row.read_at,
        acknowledgedByGuardId: row.acknowledged_by_guard_id,
        handoverTime: row.created_at,
        createdAt: row.created_at,
    };
}
async function logManualVisitor(societyId, guardUserId, dto) {
    const guardRes = await (0, supabase_1.query)('SELECT username, full_name FROM users WHERE id = $1', [guardUserId]);
    const guard = guardRes.rows[0];
    const guardName = guard?.full_name || guard?.username || 'Security Guard';
    const flatCode = dto.flatCode.trim();
    const status = 'ALLOWED';
    const insertRes = await (0, supabase_1.query)(`INSERT INTO manual_visitor_logs (
      society_id, visitor_type, visitor_name, phone, vehicle_number, 
      flat_code, purpose, delivery_company, in_time, people_count, 
      status, accepted_parcel_at_gate, guard_name
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING *`, [
        societyId,
        dto.visitorType,
        dto.visitorName.trim(),
        dto.phone?.trim() || null,
        dto.vehicleNumber?.trim() || null,
        flatCode,
        dto.purpose.trim(),
        dto.deliveryCompany?.trim() || null,
        dto.inTime ? dto.inTime.toISOString() : new Date().toISOString(),
        dto.peopleCount || 1,
        status,
        dto.acceptedParcelAtGate || false,
        guardName,
    ]);
    const logRecord = insertRes.rows[0];
    (0, audit_service_1.log)(guardUserId, societyId, 'MANUAL_VISITOR_LOGGED', logRecord.id, 'ManualVisitorLog', {
        flatCode,
        visitorName: dto.visitorName,
        status,
    });
    const parts = flatCode.split('-');
    let residentRes;
    if (parts.length === 2) {
        residentRes = await (0, supabase_1.query)(`SELECT u.id as resident_id FROM users u
       JOIN flats f ON u.flat_id = f.id
       JOIN blocks b ON f.block_id = b.id
       WHERE u.society_id = $1 AND b.name ILIKE $2 AND f.flat_number ILIKE $3
       LIMIT 1`, [societyId, parts[0], parts[1]]);
    }
    else {
        residentRes = await (0, supabase_1.query)(`SELECT u.id as resident_id FROM users u
       JOIN flats f ON u.flat_id = f.id
       WHERE u.society_id = $1 AND f.flat_number ILIKE $2
       LIMIT 1`, [societyId, flatCode]);
    }
    if (residentRes.rows.length > 0) {
        const residentUserId = residentRes.rows[0].resident_id;
        await (0, notification_service_1.sendNotification)(residentUserId, 'Visitor Logged at Gate', `${dto.visitorName} (${dto.visitorType.toLowerCase()}${dto.deliveryCompany ? `, ${dto.deliveryCompany}` : ''}) was logged entering for your flat.`, 'GATE_VISITOR_LOGGED', logRecord.id);
    }
    return {
        _id: logRecord.id,
        id: logRecord.id,
        visitorType: logRecord.visitor_type,
        visitorName: logRecord.visitor_name,
        phone: logRecord.phone,
        vehicleNumber: logRecord.vehicle_number,
        flatCode: logRecord.flat_code,
        purpose: logRecord.purpose,
        deliveryCompany: logRecord.delivery_company,
        inTime: logRecord.in_time,
        outTime: logRecord.out_time,
        peopleCount: logRecord.people_count,
        status: logRecord.status,
        acceptedParcelAtGate: logRecord.accepted_parcel_at_gate,
        guardName: logRecord.guard_name,
    };
}
async function markManualVisitorExit(logId, societyId) {
    const updateRes = await (0, supabase_1.query)(`UPDATE manual_visitor_logs
     SET out_time = NOW(), status = 'EXITED'
     WHERE id = $1 AND society_id = $2
     RETURNING *`, [logId, societyId]);
    if (updateRes.rows.length === 0) {
        throw new Error('Visitor log entry not found');
    }
    const logRecord = updateRes.rows[0];
    return {
        _id: logRecord.id,
        id: logRecord.id,
        visitorType: logRecord.visitor_type,
        visitorName: logRecord.visitor_name,
        outTime: logRecord.out_time,
        status: logRecord.status,
    };
}
async function getCurrentlyInsideManualVisitors(societyId) {
    const res = await (0, supabase_1.query)(`SELECT * FROM manual_visitor_logs
     WHERE society_id = $1 AND status = 'ALLOWED' AND out_time IS NULL
     ORDER BY in_time DESC`, [societyId]);
    return res.rows.map(r => ({
        _id: r.id,
        id: r.id,
        visitorType: r.visitor_type,
        visitorName: r.visitor_name,
        phone: r.phone,
        vehicleNumber: r.vehicle_number,
        flatCode: r.flat_code,
        purpose: r.purpose,
        deliveryCompany: r.delivery_company,
        inTime: r.in_time,
        outTime: r.out_time,
        peopleCount: r.people_count,
        status: r.status,
        acceptedParcelAtGate: r.accepted_parcel_at_gate,
        guardName: r.guard_name,
    }));
}
async function recordShiftHandover(societyId, fromGuardId, dto) {
    await ensureShiftHandoversTable();
    const notes = typeof dto.notes === 'string' ? dto.notes.trim() : '';
    if (!notes) {
        throw new Error('Handover notes are required.');
    }
    const guardRes = await (0, supabase_1.query)('SELECT username, full_name FROM users WHERE id = $1', [fromGuardId]);
    const guard = guardRes.rows[0];
    const fromGuardName = guard?.full_name || guard?.username || 'Security Guard';
    let toGuardId = null;
    let toGuardName = 'Next Shift Guard';
    if (dto.toGuardId && typeof dto.toGuardId === 'string' && UUID_REGEX.test(dto.toGuardId)) {
        const toGRes = await (0, supabase_1.query)("SELECT id, username, full_name FROM users WHERE id = $1 AND society_id = $2 AND role = 'guard' AND is_active = true", [dto.toGuardId, societyId]);
        if (toGRes.rows[0]) {
            toGuardId = toGRes.rows[0].id;
            toGuardName = toGRes.rows[0].full_name || toGRes.rows[0].username;
        }
    }
    const [manualCountRes, passCountRes] = await Promise.all([
        (0, supabase_1.query)(`SELECT COALESCE(SUM(COALESCE(people_count, 1)), 0) as count FROM manual_visitor_logs
       WHERE society_id = $1 AND status = 'ALLOWED' AND out_time IS NULL`, [societyId]),
        (0, supabase_1.query)(`SELECT COALESCE(SUM(people_currently_inside), 0) as count FROM qr_passes
       WHERE society_id = $1 AND people_currently_inside > 0`, [societyId]),
    ]);
    const activeInsideCount = parseInt(manualCountRes.rows[0].count, 10) + parseInt(passCountRes.rows[0].count, 10);
    const insertRes = await (0, supabase_1.query)(`INSERT INTO shift_handovers (
      society_id, from_guard_id, from_guard_name, to_guard_id, to_guard_name, notes, active_inside_count, is_read
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)
    RETURNING *`, [societyId, fromGuardId, fromGuardName, toGuardId, toGuardName, notes, activeInsideCount]);
    const handover = mapHandoverRow(insertRes.rows[0]);
    (0, audit_service_1.log)(fromGuardId, societyId, 'SHIFT_HANDOVER_CREATED', handover.id, 'ShiftHandover', {
        toGuardId,
        toGuardName,
        activeInsideCount,
    });
    const recipientIds = [];
    if (toGuardId) {
        recipientIds.push(toGuardId);
    }
    else {
        const otherGuardsRes = await (0, supabase_1.query)(`SELECT id FROM users WHERE society_id = $1 AND role = 'guard' AND is_active = true AND id <> $2`, [societyId, fromGuardId]);
        for (const row of otherGuardsRes.rows) {
            recipientIds.push(row.id);
        }
    }
    const preview = notes.length > 140 ? `${notes.slice(0, 137)}...` : notes;
    for (const recipientId of recipientIds) {
        await (0, notification_service_1.sendNotification)(recipientId, `Shift Handover from ${fromGuardName}`, `${preview} (${activeInsideCount} inside)`, 'SHIFT_HANDOVER', handover.id, {
            handoverId: handover.id,
            fromGuardId,
            fromGuardName,
            toGuardId,
            activeInsideCount,
        });
        if (socket_1.io) {
            socket_1.io.to(`user:${recipientId}`).emit('guard:handover:new', handover);
        }
    }
    return handover;
}
async function getShiftHandovers(societyId, guardUserId, role) {
    await ensureShiftHandoversTable();
    const inboxSql = role === 'president'
        ? `SELECT * FROM shift_handovers WHERE society_id = $1 ORDER BY created_at DESC LIMIT 30`
        : `SELECT * FROM shift_handovers
       WHERE society_id = $1
         AND (to_guard_id = $2 OR (to_guard_id IS NULL AND (from_guard_id IS NULL OR from_guard_id <> $2)))
       ORDER BY created_at DESC
       LIMIT 30`;
    const inboxParams = role === 'president' ? [societyId] : [societyId, guardUserId];
    const [inboxRes, sentRes] = await Promise.all([
        (0, supabase_1.query)(inboxSql, inboxParams),
        (0, supabase_1.query)(`SELECT * FROM shift_handovers
       WHERE society_id = $1 AND from_guard_id = $2
       ORDER BY created_at DESC
       LIMIT 20`, [societyId, guardUserId]),
    ]);
    const inbox = inboxRes.rows.map(mapHandoverRow);
    const sent = sentRes.rows.map(mapHandoverRow);
    const unreadCount = inbox.filter(item => !item.isRead).length;
    return {
        inbox,
        sent,
        unreadCount,
    };
}
async function markShiftHandoverRead(handoverId, societyId, guardUserId) {
    await ensureShiftHandoversTable();
    if (!handoverId || !UUID_REGEX.test(handoverId)) {
        throw new Error('Invalid handover ID.');
    }
    const res = await (0, supabase_1.query)(`UPDATE shift_handovers
     SET is_read = TRUE,
         read_at = COALESCE(read_at, NOW()),
         acknowledged_by_guard_id = COALESCE(acknowledged_by_guard_id, $3)
     WHERE id = $1
       AND society_id = $2
       AND (to_guard_id = $3 OR (to_guard_id IS NULL AND (from_guard_id IS NULL OR from_guard_id <> $3)))
     RETURNING *`, [handoverId, societyId, guardUserId]);
    if (res.rows.length === 0) {
        throw new Error('Shift handover message not found.');
    }
    return mapHandoverRow(res.rows[0]);
}
