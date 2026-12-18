"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createEventHandler = createEventHandler;
exports.getEventsDashboardHandler = getEventsDashboardHandler;
exports.addPresidentNoteHandler = addPresidentNoteHandler;
const supabase_1 = require("../../../config/supabase");
const events_service_1 = require("../services/events.service");
async function createEventHandler(req, res) {
    try {
        const user = req.user;
        const dto = req.body;
        if (!dto.title || !dto.eventType || !dto.startDate || !dto.endDate) {
            res.status(400).json({ error: 'title, eventType, startDate, and endDate are required.' });
            return;
        }
        const uRes = await (0, supabase_1.query)(`SELECT u.*, COALESCE(f.flat_number, f.number) as flat_number, b.name as block_name 
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1`, [user.userId]);
        const dbUser = uRes.rows[0];
        const hostFlatCode = dbUser?.flat_number ? `${dbUser.block_name}-${dbUser.flat_number}` : 'Common';
        const result = await (0, events_service_1.createCommunityEvent)(user.societyId, user.userId, hostFlatCode, {
            title: dto.title,
            eventType: dto.eventType,
            startDate: new Date(dto.startDate),
            endDate: new Date(dto.endDate),
            dailyTimeFrom: dto.dailyTimeFrom || '10:00',
            dailyTimeTo: dto.dailyTimeTo || '20:00',
            estimatedVisitors: Number(dto.estimatedVisitors || 10),
            hasLoudSound: Boolean(dto.hasLoudSound),
            loudSoundType: dto.loudSoundType,
            loudSoundEndTime: dto.loudSoundEndTime,
            expectedVehicles: Number(dto.expectedVehicles || 0),
            useCommonAreas: Boolean(dto.useCommonAreas),
            commonAreaName: dto.commonAreaName,
            notes: dto.notes,
        });
        res.status(201).json({
            ...result.event,
            guestPassCode: result.guestPass.passCode,
            quietHoursWarning: result.quietHoursWarning,
        });
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to create event.' });
    }
}
async function getEventsDashboardHandler(req, res) {
    try {
        const user = req.user;
        const uRes = await (0, supabase_1.query)(`SELECT COALESCE(f.flat_number, f.number) as flat_number, b.name as block_name
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1`, [user.userId]);
        const row = uRes.rows[0];
        const userFlatCode = row?.flat_number && row?.block_name ? `${row.block_name}-${row.flat_number}` : null;
        const data = await (0, events_service_1.getEventsDashboard)(user.societyId, user.role, {
            userId: user.userId,
            flatCode: userFlatCode,
        });
        res.json(data);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to fetch events.' });
    }
}
async function addPresidentNoteHandler(req, res) {
    try {
        const user = req.user;
        if (user.role !== 'president') {
            res.status(403).json({ error: 'Only the president can add official event notes.' });
            return;
        }
        const { eventId } = req.params;
        const { note } = req.body;
        if (!note) {
            res.status(400).json({ error: 'note is required.' });
            return;
        }
        const event = await (0, events_service_1.addPresidentEventNote)(eventId, user.userId, user.societyId, note);
        res.json(event);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to add note.' });
    }
}
