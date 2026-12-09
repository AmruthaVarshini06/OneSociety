"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getProviderRequests = exports.getSeekerRequests = void 0;
exports.timeSlotsOverlap = timeSlotsOverlap;
exports.daysOverlap = daysOverlap;
exports.dateRangesOverlap = dateRangesOverlap;
exports.checkProviderScheduleOverlap = checkProviderScheduleOverlap;
exports.createServiceRequest = createServiceRequest;
exports.listSeekerRequests = listSeekerRequests;
exports.listProviderRequests = listProviderRequests;
exports.getRequestById = getRequestById;
exports.respondToRequest = respondToRequest;
exports.cancelRequest = cancelRequest;
const supabase_1 = require("../../../config/supabase");
function timeSlotsOverlap(slotA, slotB) {
    return slotA.from < slotB.to && slotA.to > slotB.from;
}
function daysOverlap(daysA, daysB) {
    return daysA.some((d) => daysB.includes(d));
}
function dateRangesOverlap(startA, endA, isOngoingA, startB, endB, isOngoingB) {
    const effectiveEndA = isOngoingA || !endA ? new Date('2099-12-31') : endA;
    const effectiveEndB = isOngoingB || !endB ? new Date('2099-12-31') : endB;
    return startA <= effectiveEndB && effectiveEndA >= startB;
}
async function checkProviderScheduleOverlap(providerUserId, startDate, endDate, isOngoing, daysOfWeek, dailyTimeSlot) {
    return { hasConflict: false };
}
async function createServiceRequest(input) {
    const res = await (0, supabase_1.query)(`INSERT INTO service_agreements (society_id, seeker_id, provider_user_id, flat_code, category, rate_paise, status)
     VALUES ($1, $2, $3, $4, $5, 50000, 'REQUESTED')
     RETURNING *`, [input.societyId, input.seekerId, input.providerUserId, input.seekerFlatCode || 'A-101', input.categorySlug || 'Service']);
    return res.rows[0];
}
async function listSeekerRequests(seekerId, societyId) {
    const res = await (0, supabase_1.query)(`SELECT * FROM service_agreements WHERE seeker_id = $1 ORDER BY created_at DESC`, [seekerId]);
    return res.rows;
}
exports.getSeekerRequests = listSeekerRequests;
async function listProviderRequests(providerUserId, societyId) {
    const res = await (0, supabase_1.query)(`SELECT * FROM service_agreements WHERE provider_user_id = $1 ORDER BY created_at DESC`, [providerUserId]);
    return res.rows;
}
exports.getProviderRequests = listProviderRequests;
async function getRequestById(requestId, userId) {
    const res = await (0, supabase_1.query)('SELECT * FROM service_agreements WHERE id = $1', [requestId]);
    return res.rows[0] || null;
}
async function respondToRequest(requestId, providerUserId, actionOrBody, reason) {
    const action = typeof actionOrBody === 'string' ? actionOrBody : actionOrBody?.action;
    const newStatus = action === 'ACCEPT' ? 'ACTIVE' : 'DECLINED';
    const res = await (0, supabase_1.query)(`UPDATE service_agreements SET status = $1 WHERE id = $2 RETURNING *`, [newStatus, requestId]);
    return res.rows[0];
}
async function cancelRequest(requestId, userId, reason) {
    const res = await (0, supabase_1.query)(`UPDATE service_agreements SET status = 'CANCELLED' WHERE id = $1 RETURNING *`, [requestId]);
    return res.rows[0];
}
