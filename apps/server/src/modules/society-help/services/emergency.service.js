"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.triggerEmergencyAlert = triggerEmergencyAlert;
exports.acknowledgeEmergencyAlert = acknowledgeEmergencyAlert;
exports.cancelEmergencyAlert = cancelEmergencyAlert;
exports.getActiveEmergencyAlerts = getActiveEmergencyAlerts;
exports.getEmergencyAlertHistory = getEmergencyAlertHistory;
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const socket_1 = require("../../../config/socket");
async function triggerEmergencyAlert(params) {
    const insertRes = await (0, supabase_1.query)(`INSERT INTO emergency_alerts (
      society_id, resident_id, flat_code, block, status, triggered_at, notes
    ) VALUES ($1, $2, $3, $4, 'TRIGGERED', NOW(), $5)
    RETURNING *`, [params.societyId, params.residentUserId, params.flatCode, params.block, params.notes || null]);
    const alert = insertRes.rows[0];
    const respondersRes = await (0, supabase_1.query)(`SELECT id, username, role FROM users WHERE society_id = $1 AND role IN ('guard', 'president')`, [params.societyId]);
    const title = `🚨 EMERGENCY ALERT: Flat ${params.flatCode} (Block ${params.block})`;
    const body = `Emergency SOS triggered from Flat ${params.flatCode}. Immediate response required!`;
    for (const responder of respondersRes.rows) {
        await (0, notification_service_1.sendNotification)(responder.id, title, body, 'EMERGENCY_ALERT', alert.id, {
            alertId: alert.id,
            flatCode: params.flatCode,
            block: params.block,
            status: 'TRIGGERED',
            isEmergency: true,
        });
    }
    if (socket_1.io) {
        socket_1.io.to(`society:${params.societyId}`).emit('emergency:triggered', {
            alertId: alert.id,
            flatCode: params.flatCode,
            block: params.block,
            triggeredAt: alert.triggered_at,
        });
    }
    return {
        _id: alert.id,
        id: alert.id,
        societyId: alert.society_id,
        residentUserId: alert.resident_id,
        flatCode: alert.flat_code,
        block: alert.block,
        status: alert.status,
        triggeredAt: alert.triggered_at,
        notes: alert.notes,
    };
}
async function acknowledgeEmergencyAlert(params) {
    const alertRes = await (0, supabase_1.query)('SELECT * FROM emergency_alerts WHERE id = $1 AND society_id = $2', [params.alertId, params.societyId]);
    if (alertRes.rows.length === 0) {
        throw new Error('Emergency alert not found');
    }
    const alert = alertRes.rows[0];
    if (alert.status === 'CANCELLED') {
        throw new Error('This emergency alert was already cancelled by the resident');
    }
    const updateRes = await (0, supabase_1.query)(`UPDATE emergency_alerts
     SET status = 'ACKNOWLEDGED', acknowledged_by_guard_id = $1, acknowledged_by_guard_name = $2, acknowledged_at = NOW(), notes = COALESCE($3, notes)
     WHERE id = $4 AND society_id = $5
     RETURNING *`, [params.guardUserId, params.guardName, params.notes || null, params.alertId, params.societyId]);
    const updated = updateRes.rows[0];
    await (0, notification_service_1.sendNotification)(updated.resident_id, '🛡️ Guard is on the way!', `Security guard ${params.guardName} has acknowledged your emergency and is heading to Flat ${updated.flat_code}.`, 'EMERGENCY_ACKNOWLEDGED', updated.id, {
        alertId: updated.id,
        guardName: params.guardName,
        status: 'ACKNOWLEDGED',
    });
    if (socket_1.io) {
        socket_1.io.to(`society:${updated.society_id}`).emit('emergency:acknowledged', {
            alertId: updated.id,
            guardName: params.guardName,
            acknowledgedAt: updated.acknowledged_at,
            status: 'ACKNOWLEDGED',
        });
    }
    return {
        _id: updated.id,
        id: updated.id,
        status: updated.status,
        acknowledgedByGuardName: updated.acknowledged_by_guard_name,
        acknowledgedAt: updated.acknowledged_at,
    };
}
async function cancelEmergencyAlert(params) {
    const alertRes = await (0, supabase_1.query)('SELECT * FROM emergency_alerts WHERE id = $1 AND society_id = $2', [params.alertId, params.societyId]);
    if (alertRes.rows.length === 0) {
        throw new Error('Emergency alert not found');
    }
    const alert = alertRes.rows[0];
    if (alert.resident_id !== params.residentUserId) {
        throw new Error('Only the resident who triggered this alert can cancel it');
    }
    const updateRes = await (0, supabase_1.query)(`UPDATE emergency_alerts
     SET status = 'CANCELLED', cancelled_at = NOW(), cancel_reason = $1
     WHERE id = $2 AND society_id = $3
     RETURNING *`, [params.reason || 'Resident cancelled alert', params.alertId, params.societyId]);
    const updated = updateRes.rows[0];
    if (socket_1.io) {
        socket_1.io.to(`society:${updated.society_id}`).emit('emergency:cancelled', {
            alertId: updated.id,
            cancelledAt: updated.cancelled_at,
            cancelReason: updated.cancel_reason,
        });
    }
    return {
        _id: updated.id,
        id: updated.id,
        status: updated.status,
        cancelledAt: updated.cancelled_at,
        cancelReason: updated.cancel_reason,
    };
}
async function getActiveEmergencyAlerts(societyId) {
    const res = await (0, supabase_1.query)(`SELECT * FROM emergency_alerts 
     WHERE society_id = $1 AND status IN ('TRIGGERED', 'ACKNOWLEDGED')
     ORDER BY triggered_at DESC`, [societyId]);
    return res.rows.map(r => ({
        _id: r.id,
        id: r.id,
        societyId: r.society_id,
        residentUserId: r.resident_id,
        flatCode: r.flat_code,
        block: r.block,
        status: r.status,
        triggeredAt: r.triggered_at,
        acknowledgedByGuardName: r.acknowledged_by_guard_name,
        acknowledgedAt: r.acknowledged_at,
        notes: r.notes,
    }));
}
async function getEmergencyAlertHistory(societyId, limit = 20) {
    const res = await (0, supabase_1.query)(`SELECT * FROM emergency_alerts 
     WHERE society_id = $1
     ORDER BY triggered_at DESC
     LIMIT $2`, [societyId, limit]);
    return res.rows.map(r => ({
        _id: r.id,
        id: r.id,
        societyId: r.society_id,
        residentUserId: r.resident_id,
        flatCode: r.flat_code,
        block: r.block,
        status: r.status,
        triggeredAt: r.triggered_at,
        acknowledgedByGuardName: r.acknowledged_by_guard_name,
        acknowledgedAt: r.acknowledged_at,
        cancelledAt: r.cancelled_at,
        cancelReason: r.cancel_reason,
        notes: r.notes,
    }));
}
