"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMyFamilyPassHandler = getMyFamilyPassHandler;
exports.generateResidentQrHandler = generateResidentQrHandler;
exports.getMyPresidentPassHandler = getMyPresidentPassHandler;
exports.getMyProviderPassHandler = getMyProviderPassHandler;
exports.createVisitorPassHandler = createVisitorPassHandler;
exports.getVisitorPassByCodeHandler = getVisitorPassByCodeHandler;
exports.listMyPassesHandler = listMyPassesHandler;
exports.revokePassHandler = revokePassHandler;
exports.scanPassHandler = scanPassHandler;
exports.confirmScanHandler = confirmScanHandler;
exports.getGateScanLogsHandler = getGateScanLogsHandler;
exports.getLiveDashboardHandler = getLiveDashboardHandler;
exports.logManualVisitorHandler = logManualVisitorHandler;
exports.markManualVisitorExitHandler = markManualVisitorExitHandler;
exports.getCurrentlyInsideHandler = getCurrentlyInsideHandler;
exports.recordHandoverHandler = recordHandoverHandler;
exports.getHandoversHandler = getHandoversHandler;
exports.markHandoverReadHandler = markHandoverReadHandler;
const supabase_1 = require("../../../config/supabase");
const gate_pass_service_1 = require("../services/gate-pass.service");
const manual_visitor_service_1 = require("../services/manual-visitor.service");
async function getMyFamilyPassHandler(req, res) {
    try {
        const user = req.user;
        const uRes = await (0, supabase_1.query)(`SELECT u.*, COALESCE(f.flat_number, f.number) as flat_number, b.name as block_name 
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1`, [user.userId]);
        const dbUser = uRes.rows[0];
        if (!dbUser?.flat_id) {
            res.status(400).json({ error: 'User is not linked to any flat.' });
            return;
        }
        const flatCode = `${dbUser.block_name}-${dbUser.flat_number}`;
        const pass = await (0, gate_pass_service_1.getOrCreateFamilyPass)(user.societyId, user.userId, dbUser.flat_id, flatCode, dbUser.full_name || dbUser.username);
        res.json(pass);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to retrieve family pass.' });
    }
}
async function generateResidentQrHandler(req, res) {
    try {
        const user = req.user;
        if (user.role === 'guard') {
            res.status(403).json({ error: 'Security guards cannot generate resident entry QR codes.' });
            return;
        }
        const ttlSeconds = req.body?.ttlSeconds;
        const result = await (0, gate_pass_service_1.generateResidentEntryQr)(user.societyId, user.userId, { ttlSeconds });
        res.status(201).json(result);
    }
    catch (err) {
        const status = err.statusCode || 400;
        res.status(status).json({ error: err.message || 'Failed to generate resident QR code.' });
    }
}
async function getMyPresidentPassHandler(req, res) {
    try {
        const user = req.user;
        if (user.role !== 'president') {
            res.status(403).json({ error: 'Only the society president can access this pass.' });
            return;
        }
        const uRes = await (0, supabase_1.query)('SELECT username, full_name FROM users WHERE id = $1', [user.userId]);
        const dbUser = uRes.rows[0];
        const pass = await (0, gate_pass_service_1.getOrCreatePresidentPass)(user.societyId, user.userId, dbUser?.full_name || dbUser?.username || 'Society President');
        res.json(pass);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to retrieve president pass.' });
    }
}
async function getMyProviderPassHandler(req, res) {
    try {
        const user = req.user;
        const pass = await (0, gate_pass_service_1.getOrCreateProviderPass)(user.societyId, user.userId);
        res.json(pass);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to retrieve provider pass.' });
    }
}
async function createVisitorPassHandler(req, res) {
    try {
        const user = req.user;
        const { visitorName, visitorPhone, purpose, validFrom, validUntil, expectedPeople } = req.body;
        if (!visitorName) {
            res.status(400).json({ error: 'Visitor name is required.' });
            return;
        }
        const uRes = await (0, supabase_1.query)(`SELECT u.*, COALESCE(f.flat_number, f.number) as flat_number, b.name as block_name 
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1`, [user.userId]);
        const dbUser = uRes.rows[0];
        const flatCode = dbUser?.flat_number ? `${dbUser.block_name}-${dbUser.flat_number}` : 'Common';
        const pass = await (0, gate_pass_service_1.createVisitorPass)(user.societyId, {
            userId: user.userId,
            role: user.role,
        }, flatCode, {
            visitorName,
            visitorPhone,
            purpose: purpose || 'Visit',
            validFrom: validFrom ? new Date(validFrom) : new Date(),
            validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 24 * 60 * 60 * 1000),
            expectedPeople: expectedPeople || 1,
        });
        res.status(201).json(pass);
    }
    catch (err) {
        if (err instanceof gate_pass_service_1.GuardPassCreationForbiddenError) {
            res.status(403).json({ error: err.message });
            return;
        }
        res.status(500).json({ error: err.message || 'Failed to create visitor pass.' });
    }
}
async function getVisitorPassByCodeHandler(req, res) {
    try {
        const { passCode } = req.params;
        const resPass = await (0, supabase_1.query)('SELECT * FROM qr_passes WHERE pass_code = $1', [passCode]);
        if (resPass.rows.length === 0) {
            res.status(404).json({ error: 'Pass not found.' });
            return;
        }
        const r = resPass.rows[0];
        res.json({
            _id: r.id,
            id: r.id,
            passCode: r.pass_code,
            passType: r.pass_type,
            ownerName: r.owner_name,
            flatCode: r.flat_code,
            visitorName: r.visitor_name,
            visitorPhone: r.visitor_phone,
            purpose: r.purpose,
            expectedPeople: r.expected_people ?? 1,
            validFrom: r.valid_from,
            validUntil: r.valid_until,
            status: r.status,
            peopleCurrentlyInside: r.people_currently_inside ?? 0,
            peopleEnteredTotal: r.people_entered_total ?? 0,
            peopleExitedTotal: r.people_exited_total ?? 0,
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to fetch pass.' });
    }
}
async function listMyPassesHandler(req, res) {
    try {
        const user = req.user;
        const uRes = await (0, supabase_1.query)(`SELECT u.*, COALESCE(f.flat_number, f.number) as flat_number, b.name as block_name 
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1`, [user.userId]);
        const dbUser = uRes.rows[0];
        const flatCode = dbUser?.flat_number ? `${dbUser.block_name}-${dbUser.flat_number}` : null;
        let passesRes;
        if (flatCode) {
            passesRes = await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE society_id = $1 AND (flat_code = $2 OR owner_name ILIKE $3) ORDER BY created_at DESC`, [user.societyId, flatCode, `%${dbUser.full_name || dbUser.username}%`]);
        }
        else {
            passesRes = await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE society_id = $1 AND owner_name ILIKE $2 ORDER BY created_at DESC`, [user.societyId, `%${dbUser.full_name || dbUser.username}%`]);
        }
        res.json(passesRes.rows.map(r => ({
            _id: r.id,
            id: r.id,
            passCode: r.pass_code,
            passType: r.pass_type,
            ownerName: r.owner_name,
            flatCode: r.flat_code,
            visitorName: r.visitor_name,
            visitorPhone: r.visitor_phone,
            purpose: r.purpose,
            expectedPeople: r.expected_people ?? 1,
            validFrom: r.valid_from,
            validUntil: r.valid_until,
            status: r.status,
            peopleCurrentlyInside: r.people_currently_inside ?? 0,
            peopleEnteredTotal: r.people_entered_total ?? 0,
            peopleExitedTotal: r.people_exited_total ?? 0,
        })));
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to list passes.' });
    }
}
async function revokePassHandler(req, res) {
    try {
        const user = req.user;
        const { passId } = req.params;
        const { reason } = req.body;
        const pass = await (0, gate_pass_service_1.revokePass)(passId, user.userId, user.societyId, reason);
        res.json({ message: 'Pass revoked successfully', pass });
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to revoke pass.' });
    }
}
async function scanPassHandler(req, res) {
    try {
        const user = req.user;
        const rawCode = req.body?.qrToken ?? req.body?.token ?? req.body?.passCode;
        if (!rawCode || typeof rawCode !== 'string' || !rawCode.trim()) {
            res.status(400).json({
                valid: false,
                verificationStatus: 'INVALID',
                error: 'passCode or qrToken is required.',
            });
            return;
        }
        const result = await (0, gate_pass_service_1.scanPassByGuard)(rawCode.trim(), user.userId, user.societyId);
        res.json(result);
    }
    catch (err) {
        const status = err.statusCode || 400;
        res.status(status).json({
            valid: false,
            verificationStatus: err.verificationStatus || 'INVALID',
            error: err.message || 'Pass scan failed.',
            pass: err.pass || null,
            resident: err.resident || null,
            alertLogged: Boolean(err.alertLogged),
        });
    }
}
async function confirmScanHandler(req, res) {
    try {
        const user = req.user;
        const { passId, direction, count, notes } = req.body;
        if (!passId || !direction || count === undefined) {
            res.status(400).json({
                admitted: false,
                verificationStatus: 'INVALID',
                error: 'passId, direction (ENTRY|EXIT), and count are required.',
            });
            return;
        }
        const result = await (0, gate_pass_service_1.confirmPassScan)(passId, user.userId, user.societyId, direction, Number(count), notes);
        res.json(result);
    }
    catch (err) {
        const status = err.statusCode || 400;
        res.status(status).json({
            admitted: false,
            verificationStatus: err.verificationStatus || 'INVALID',
            error: err.message || 'Scan confirmation failed.',
            pass: err.pass || null,
            alertLogged: Boolean(err.alertLogged),
        });
    }
}
async function getGateScanLogsHandler(req, res) {
    try {
        const user = req.user;
        const { status, limit } = req.query;
        const logs = await (0, gate_pass_service_1.getGateScanLogs)(user.societyId, typeof status === 'string' ? status : 'ALL', limit);
        res.json({ logs });
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to load gate scan logs.' });
    }
}
async function getLiveDashboardHandler(req, res) {
    try {
        const user = req.user;
        const data = await (0, gate_pass_service_1.getLiveGateDashboard)(user.societyId);
        res.json(data);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to load gate dashboard.' });
    }
}
async function logManualVisitorHandler(req, res) {
    try {
        const user = req.user;
        const dto = req.body;
        if (!dto.visitorName || !dto.flatCode || !dto.purpose || !dto.visitorType) {
            res.status(400).json({ error: 'visitorType, visitorName, flatCode, and purpose are required.' });
            return;
        }
        const result = await (0, manual_visitor_service_1.logManualVisitor)(user.societyId, user.userId, dto);
        res.status(201).json(result);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to log visitor.' });
    }
}
async function markManualVisitorExitHandler(req, res) {
    try {
        const user = req.user;
        const { logId } = req.params;
        const result = await (0, manual_visitor_service_1.markManualVisitorExit)(logId, user.societyId);
        res.json(result);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to mark exit.' });
    }
}
async function getCurrentlyInsideHandler(req, res) {
    try {
        const user = req.user;
        const manualVisitors = await (0, manual_visitor_service_1.getCurrentlyInsideManualVisitors)(user.societyId);
        const passesRes = await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE society_id = $1 AND people_currently_inside > 0`, [user.societyId]);
        const passesInside = passesRes.rows.map(r => ({
            _id: r.id,
            id: r.id,
            passCode: r.pass_code,
            passType: r.pass_type,
            ownerName: r.owner_name,
            visitorName: r.visitor_name,
            flatCode: r.flat_code,
            peopleCurrentlyInside: r.people_currently_inside,
            validUntil: r.valid_until,
        }));
        res.json({
            manualVisitors,
            passesInside,
            totalInsideManual: manualVisitors.reduce((sum, v) => sum + (v.peopleCount || 1), 0),
            totalInsidePasses: passesInside.reduce((sum, p) => sum + p.peopleCurrentlyInside, 0),
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to load inside visitors.' });
    }
}
async function recordHandoverHandler(req, res) {
    try {
        const user = req.user;
        const { notes, toGuardId } = req.body;
        if (!notes || !String(notes).trim()) {
            res.status(400).json({ error: 'Handover notes are required.' });
            return;
        }
        const handover = await (0, manual_visitor_service_1.recordShiftHandover)(user.societyId, user.userId, {
            notes: String(notes).trim(),
            toGuardId,
        });
        res.status(201).json(handover);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to record shift handover.' });
    }
}
async function getHandoversHandler(req, res) {
    try {
        const user = req.user;
        const data = await (0, manual_visitor_service_1.getShiftHandovers)(user.societyId, user.userId, user.role);
        res.json(data);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to load shift handovers.' });
    }
}
async function markHandoverReadHandler(req, res) {
    try {
        const user = req.user;
        const { handoverId } = req.params;
        const updated = await (0, manual_visitor_service_1.markShiftHandoverRead)(handoverId, user.societyId, user.userId);
        res.json(updated);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to mark handover as read.' });
    }
}
