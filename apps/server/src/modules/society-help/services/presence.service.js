"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateFlatPresence = updateFlatPresence;
exports.searchFlatPresence = searchFlatPresence;
exports.isFlatOccupiedNow = isFlatOccupiedNow;
const supabase_1 = require("../../../config/supabase");
const audit_service_1 = require("../../../shared/audit/audit.service");
async function updateFlatPresence(societyId, flatId, userId, isAtHome, awayUntil) {
    const flatRes = await (0, supabase_1.query)(`SELECT f.*, b.name as block_name 
     FROM flats f 
     JOIN blocks b ON f.block_id = b.id 
     WHERE f.id = $1 AND f.society_id = $2`, [flatId, societyId]);
    if (flatRes.rows.length === 0)
        throw new Error('Flat not found');
    const flat = flatRes.rows[0];
    const awayUntilIso = awayUntil ? awayUntil.toISOString() : null;
    await (0, supabase_1.query)(`UPDATE flats 
     SET is_at_home = $1, away_until = $2 
     WHERE id = $3`, [isAtHome, awayUntilIso, flatId]);
    (0, audit_service_1.log)(userId, societyId, 'PRESENCE_STATUS_UPDATED', flat.id, 'Flat', {
        flatNumber: `${flat.block_name}-${flat.flat_number}`,
        isAtHome,
        awayUntil,
    });
    return {
        flatId: flat.id,
        flatCode: `${flat.block_name}-${flat.flat_number}`,
        isAtHome,
        atHomeUpdatedAt: new Date(),
    };
}
async function searchFlatPresence(societyId, flatQuery) {
    const cleanQuery = flatQuery.trim().replace(/\s+/g, '-');
    const flatsRes = await (0, supabase_1.query)(`SELECT f.*, b.name as block_name 
     FROM flats f 
     JOIN blocks b ON f.block_id = b.id 
     WHERE f.society_id = $1 
       AND (f.flat_number ILIKE $2 OR CONCAT(b.name, '-', f.flat_number) ILIKE $2)`, [societyId, `%${cleanQuery}%`]);
    const now = Date.now();
    const staleHours = 24;
    const results = [];
    for (const f of flatsRes.rows) {
        const flatCode = `${f.block_name}-${f.flat_number}`;
        let isPresent = f.is_at_home;
        const eventRes = await (0, supabase_1.query)(`SELECT * FROM community_events 
       WHERE society_id = $1 
         AND host_flat_code = $2 
         AND start_date <= NOW() 
         AND end_date >= NOW() 
       LIMIT 1`, [societyId, flatCode]);
        const activeEvent = eventRes.rows[0];
        if (activeEvent) {
            isPresent = true;
        }
        const lastUpdated = f.away_until || null;
        const isStale = false;
        results.push({
            flatCode,
            status: isPresent ? 'PRESENT' : 'NOT_PRESENT',
            lastUpdated,
            isStale,
            activeEventTitle: activeEvent?.title,
        });
    }
    return results;
}
async function isFlatOccupiedNow(societyId, flatCode) {
    const parts = flatCode.split('-');
    let fRes;
    if (parts.length === 2) {
        fRes = await (0, supabase_1.query)(`SELECT f.* FROM flats f 
       JOIN blocks b ON f.block_id = b.id 
       WHERE f.society_id = $1 AND b.name ILIKE $2 AND f.flat_number ILIKE $3`, [societyId, parts[0], parts[1]]);
    }
    else {
        fRes = await (0, supabase_1.query)(`SELECT f.* FROM flats f 
       WHERE f.society_id = $1 AND f.flat_number ILIKE $2`, [societyId, flatCode]);
    }
    if (fRes.rows.length === 0)
        return { isAtHome: true };
    const eventRes = await (0, supabase_1.query)(`SELECT * FROM community_events 
     WHERE society_id = $1 
       AND host_flat_code = $2 
       AND start_date <= NOW() 
       AND end_date >= NOW() 
     LIMIT 1`, [societyId, flatCode]);
    const activeEvent = eventRes.rows[0];
    if (activeEvent) {
        return { isAtHome: true, activeEventTitle: activeEvent.title };
    }
    return { isAtHome: fRes.rows[0].is_at_home };
}
