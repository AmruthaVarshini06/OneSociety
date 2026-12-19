"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTodayVisits = getTodayVisits;
exports.getUpcomingVisits = getUpcomingVisits;
exports.confirmByProvider = confirmByProvider;
exports.confirmBySeeker = confirmBySeeker;
exports.markNoShow = markNoShow;
const supabase_1 = require("../../../config/supabase");
async function getTodayVisits(providerUserId) {
    const res = await (0, supabase_1.query)(`SELECT * FROM service_visits WHERE provider_user_id = $1 AND scheduled_date = CURRENT_DATE ORDER BY created_at ASC`, [providerUserId]);
    return res.rows;
}
async function getUpcomingVisits(providerUserId) {
    const res = await (0, supabase_1.query)(`SELECT * FROM service_visits WHERE provider_user_id = $1 AND scheduled_date >= CURRENT_DATE ORDER BY scheduled_date ASC`, [providerUserId]);
    return res.rows;
}
async function confirmByProvider(visitId, providerUserId, notes) {
    const res = await (0, supabase_1.query)(`UPDATE service_visits SET status = 'CONFIRMED_PROVIDER' WHERE id = $1 AND provider_user_id = $2 RETURNING *`, [visitId, providerUserId]);
    return res.rows[0];
}
async function confirmBySeeker(visitId, seekerId, notes) {
    const res = await (0, supabase_1.query)(`UPDATE service_visits SET status = 'COMPLETED', completed_at = NOW() WHERE id = $1 AND seeker_id = $2 RETURNING *`, [visitId, seekerId]);
    return res.rows[0];
}
async function markNoShow(visitId, userId) {
    const res = await (0, supabase_1.query)(`UPDATE service_visits SET status = 'NO_SHOW' WHERE id = $1 AND (provider_user_id = $2 OR seeker_id = $2) RETURNING *`, [visitId, userId]);
    return res.rows[0];
}
