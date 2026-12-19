"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCommunityEvent = createCommunityEvent;
exports.getEventsDashboard = getEventsDashboard;
exports.addPresidentEventNote = addPresidentEventNote;
const supabase_1 = require("../../../config/supabase");
const gate_pass_service_1 = require("./gate-pass.service");
const audit_service_1 = require("../../../shared/audit/audit.service");
let eventColumnsEnsured = false;
async function ensureCommunityEventsColumns() {
    if (eventColumnsEnsured)
        return;
    await (0, supabase_1.query)(`ALTER TABLE community_events
        ADD COLUMN IF NOT EXISTS host_id UUID,
        ADD COLUMN IF NOT EXISTS loud_sound_type TEXT,
        ADD COLUMN IF NOT EXISTS loud_sound_end_time TEXT,
        ADD COLUMN IF NOT EXISTS expected_vehicles INTEGER DEFAULT 0,
        ADD COLUMN IF NOT EXISTS use_common_areas BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS common_area_name TEXT,
        ADD COLUMN IF NOT EXISTS notes TEXT,
        ADD COLUMN IF NOT EXISTS quiet_hours_warning TEXT`);
    eventColumnsEnsured = true;
}
function isDuringQuietHours(timeStr, quietStart = '22:00', quietEnd = '06:00') {
    if (!timeStr)
        return false;
    return timeStr >= quietStart || timeStr < quietEnd;
}
async function createCommunityEvent(societyId, hostUserId, hostFlatCode, dto) {
    await ensureCommunityEventsColumns();
    const quietStart = '22:00';
    const quietEnd = '06:00';
    let isQuietHoursFlagged = false;
    let quietHoursWarning = null;
    const endTimeToCheck = dto.loudSoundEndTime || dto.dailyTimeTo;
    if (dto.hasLoudSound && isDuringQuietHours(endTimeToCheck, quietStart, quietEnd)) {
        isQuietHoursFlagged = true;
        quietHoursWarning = `Quiet Hours Warning: Society quiet hours start at ${quietStart}. Loud sound (music/DJ/crackers) after ${quietStart} requires prior committee approval and is flagged for the president.`;
    }
    const startDateIso = new Date(dto.startDate).toISOString();
    const endDateIso = new Date(dto.endDate).toISOString();
    const cleanAreaName = dto.commonAreaName ? String(dto.commonAreaName).trim() : '';
    if (dto.useCommonAreas) {
        if (!cleanAreaName) {
            throw new Error('Please specify the exact common area or clubhouse venue.');
        }
        const startDay = startDateIso.slice(0, 10);
        const endDay = endDateIso.slice(0, 10);
        const timeFrom = dto.dailyTimeFrom || '00:00';
        const timeTo = dto.dailyTimeTo || '23:59';
        const conflictRes = await (0, supabase_1.query)(`SELECT title, host_flat_code, daily_time_from, daily_time_to, common_area_name
       FROM community_events
       WHERE society_id = $1
         AND use_common_areas = TRUE
         AND LOWER(COALESCE(common_area_name, '')) = LOWER($2)
         AND start_date <= $4::date
         AND end_date >= $3::date
         AND COALESCE(daily_time_from, '00:00') < $6
         AND COALESCE(daily_time_to, '23:59') > $5
       LIMIT 1`, [societyId, cleanAreaName, startDay, endDay, timeFrom, timeTo]);
        if (conflictRes.rows.length > 0) {
            const c = conflictRes.rows[0];
            throw new Error(`${c.common_area_name || cleanAreaName} is already booked by Flat ${c.host_flat_code} from ${c.daily_time_from} to ${c.daily_time_to} on this date.`);
        }
    }
    const insertRes = await (0, supabase_1.query)(`INSERT INTO community_events (
      society_id, host_id, host_flat_code, title, event_type,
      start_date, end_date, daily_time_from, daily_time_to,
      estimated_visitors, has_loud_sound, loud_sound_type,
      loud_sound_end_time, expected_vehicles, use_common_areas,
      common_area_name, notes, is_quiet_hours_flagged, quiet_hours_warning
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
    RETURNING *`, [
        societyId,
        hostUserId,
        hostFlatCode,
        dto.title.trim(),
        dto.eventType,
        startDateIso,
        endDateIso,
        dto.dailyTimeFrom,
        dto.dailyTimeTo,
        dto.estimatedVisitors || 10,
        dto.hasLoudSound || false,
        dto.loudSoundType || null,
        dto.loudSoundEndTime || null,
        dto.expectedVehicles || 0,
        dto.useCommonAreas || false,
        dto.useCommonAreas ? cleanAreaName : null,
        dto.notes?.trim() || null,
        isQuietHoursFlagged,
        quietHoursWarning,
    ]);
    const event = insertRes.rows[0];
    const guestPass = await (0, gate_pass_service_1.createVisitorPass)(societyId, { userId: hostUserId, role: 'resident' }, hostFlatCode, {
        visitorName: `Guests for ${dto.title}`,
        purpose: `Event: ${dto.title}`,
        validFrom: startDateIso,
        validUntil: endDateIso,
        expectedPeople: dto.estimatedVisitors || 20,
    });
    await (0, supabase_1.query)(`UPDATE community_events SET guest_pass_code = $1 WHERE id = $2`, [guestPass.passCode, event.id]);
    (0, audit_service_1.log)(hostUserId, societyId, 'COMMUNITY_EVENT_ANNOUNCED', event.id, 'CommunityEvent', {
        title: event.title,
        hostFlatCode,
        isQuietHoursFlagged,
    });
    return {
        event: {
            _id: event.id,
            id: event.id,
            title: event.title,
            eventType: event.event_type,
            hostFlatCode: event.host_flat_code,
            startDate: event.start_date,
            endDate: event.end_date,
            dailyTimeFrom: event.daily_time_from,
            dailyTimeTo: event.daily_time_to,
            hasLoudSound: event.has_loud_sound,
            loudSoundType: event.loud_sound_type,
            loudSoundEndTime: event.loud_sound_end_time,
            isQuietHoursFlagged: event.is_quiet_hours_flagged,
            notes: event.notes,
        },
        guestPass,
        quietHoursWarning,
    };
}
async function getEventsDashboard(societyId, userRole, viewer = {}) {
    await ensureCommunityEventsColumns();
    const res = await (0, supabase_1.query)(`SELECT * FROM community_events WHERE society_id = $1 ORDER BY start_date ASC`, [societyId]);
    const events = res.rows;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const todayEvents = [];
    const upcomingEvents = [];
    const pastEvents = [];
    const isStaff = userRole === 'guard' || userRole === 'president';
    for (const ev of events) {
        const isHost = (viewer.userId && ev.host_id === viewer.userId) ||
            (viewer.flatCode && ev.host_flat_code === viewer.flatCode);
        const formatted = {
            _id: ev.id,
            id: ev.id,
            title: ev.title,
            eventType: ev.event_type,
            hostFlatCode: ev.host_flat_code,
            startDate: ev.start_date,
            endDate: ev.end_date,
            dailyTimeFrom: ev.daily_time_from,
            dailyTimeTo: ev.daily_time_to,
            hasLoudSound: ev.has_loud_sound,
            loudSoundType: ev.loud_sound_type,
            loudSoundEndTime: ev.loud_sound_end_time,
            isQuietHoursFlagged: ev.is_quiet_hours_flagged,
            presidentNotes: ev.president_notes,
            useCommonAreas: ev.use_common_areas,
            commonAreaName: ev.common_area_name,
            guestPassCode: (isStaff || isHost) ? ev.guest_pass_code : undefined,
            isHost,
            estimatedVisitors: ev.estimated_visitors ?? 0,
            expectedVehicles: isStaff ? ev.expected_vehicles : undefined,
            notes: isStaff ? ev.notes : undefined,
        };
        const start = new Date(ev.start_date);
        const end = new Date(ev.end_date);
        if (end < startOfToday) {
            pastEvents.push(formatted);
        }
        else if (start <= endOfToday && end >= startOfToday) {
            todayEvents.push(formatted);
        }
        else {
            upcomingEvents.push(formatted);
        }
    }
    return {
        todayEvents,
        upcomingEvents,
        pastEvents,
    };
}
async function addPresidentEventNote(eventId, presidentUserId, societyId, note) {
    const res = await (0, supabase_1.query)(`UPDATE community_events SET president_notes = $1 WHERE id = $2 AND society_id = $3 RETURNING *`, [note.trim(), eventId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Event not found');
    const event = res.rows[0];
    (0, audit_service_1.log)(presidentUserId, societyId, 'EVENT_NOTE_ADDED', event.id, 'CommunityEvent', { note });
    return {
        _id: event.id,
        id: event.id,
        presidentNotes: event.president_notes,
    };
}
