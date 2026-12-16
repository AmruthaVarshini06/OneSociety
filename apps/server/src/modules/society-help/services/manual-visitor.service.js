"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logManualVisitor = logManualVisitor;
exports.markManualVisitorExit = markManualVisitorExit;
exports.getCurrentlyInsideManualVisitors = getCurrentlyInsideManualVisitors;
exports.recordShiftHandover = recordShiftHandover;
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const audit_service_1 = require("../../../shared/audit/audit.service");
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
    const guardRes = await (0, supabase_1.query)('SELECT username, full_name FROM users WHERE id = $1', [fromGuardId]);
    const guard = guardRes.rows[0];
    const fromGuardName = guard?.full_name || guard?.username || 'Security Guard';
    let toGuardId = null;
    let toGuardName = 'Next Shift Guard';
    if (dto.toGuardId &&
        typeof dto.toGuardId === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dto.toGuardId)) {
        const toGRes = await (0, supabase_1.query)("SELECT id, username, full_name FROM users WHERE id = $1 AND society_id = $2 AND role = 'guard' AND is_active = true", [dto.toGuardId, societyId]);
        if (toGRes.rows[0]) {
            toGuardId = toGRes.rows[0].id;
            toGuardName = toGRes.rows[0].full_name || toGRes.rows[0].username;
        }
    }
    const countRes = await (0, supabase_1.query)(`SELECT COUNT(*) as count FROM manual_visitor_logs
     WHERE society_id = $1 AND status = 'ALLOWED' AND out_time IS NULL`, [societyId]);
    const activeInsideCount = parseInt(countRes.rows[0].count, 10);
    return {
        societyId,
        fromGuardId,
        fromGuardName,
        toGuardId,
        toGuardName,
        handoverTime: new Date(),
        notes: dto.notes,
        activeInsideCount,
    };
}
