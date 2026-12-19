"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.triggerEmergencyHandler = triggerEmergencyHandler;
exports.acknowledgeEmergencyHandler = acknowledgeEmergencyHandler;
exports.cancelEmergencyHandler = cancelEmergencyHandler;
exports.getActiveAlertsHandler = getActiveAlertsHandler;
exports.getAlertHistoryHandler = getAlertHistoryHandler;
const supabase_1 = require("../../../config/supabase");
const emergency_service_1 = require("../services/emergency.service");
async function triggerEmergencyHandler(req, res) {
    try {
        const user = req.user;
        const { notes } = req.body;
        const uRes = await (0, supabase_1.query)(`SELECT u.*, f.flat_number, b.name as block_name 
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1`, [user.userId]);
        const dbUser = uRes.rows[0];
        const flatCode = dbUser?.flat_number ? `${dbUser.block_name}-${dbUser.flat_number}` : 'A-101';
        const block = dbUser?.block_name || 'A';
        const alert = await (0, emergency_service_1.triggerEmergencyAlert)({
            societyId: user.societyId,
            residentUserId: user.userId,
            flatCode,
            block,
            notes,
        });
        res.status(201).json(alert);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to trigger emergency alert.' });
    }
}
async function acknowledgeEmergencyHandler(req, res) {
    try {
        const user = req.user;
        const { alertId } = req.params;
        const { notes } = req.body;
        const uRes = await (0, supabase_1.query)('SELECT username, full_name FROM users WHERE id = $1', [user.userId]);
        const dbUser = uRes.rows[0];
        const guardName = dbUser?.full_name || dbUser?.username || 'Security Guard';
        const alert = await (0, emergency_service_1.acknowledgeEmergencyAlert)({
            alertId,
            societyId: user.societyId,
            guardUserId: user.userId,
            guardName,
            notes,
        });
        res.json(alert);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to acknowledge alert.' });
    }
}
async function cancelEmergencyHandler(req, res) {
    try {
        const user = req.user;
        const { alertId } = req.params;
        const { reason } = req.body;
        const alert = await (0, emergency_service_1.cancelEmergencyAlert)({
            alertId,
            societyId: user.societyId,
            residentUserId: user.userId,
            reason,
        });
        res.json(alert);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to cancel alert.' });
    }
}
async function getActiveAlertsHandler(req, res) {
    try {
        const user = req.user;
        const alerts = await (0, emergency_service_1.getActiveEmergencyAlerts)(user.societyId);
        res.json(alerts);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to fetch emergency alerts.' });
    }
}
async function getAlertHistoryHandler(req, res) {
    try {
        const user = req.user;
        const { limit } = req.query;
        const alerts = await (0, emergency_service_1.getEmergencyAlertHistory)(user.societyId, limit ? Number(limit) : 20);
        res.json(alerts);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to fetch alert history.' });
    }
}
