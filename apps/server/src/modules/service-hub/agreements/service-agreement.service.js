"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.lockAgreement = lockAgreement;
exports.getAgreementById = getAgreementById;
exports.getAgreement = getAgreement;
exports.listUserAgreements = listUserAgreements;
exports.proposeRevision = proposeRevision;
exports.respondToRevision = respondToRevision;
exports.completeAgreement = completeAgreement;
exports.terminateAgreement = terminateAgreement;
exports.updateAgreementNoticePeriod = updateAgreementNoticePeriod;
const supabase_1 = require("../../../config/supabase");
async function lockAgreement(requestId, pricePaise, billingUnit, paymentWindow, noticePeriodDays) {
    const reqRes = await (0, supabase_1.query)('SELECT * FROM service_requests WHERE id = $1', [requestId]);
    const req = reqRes.rows[0];
    const societyId = req?.society_id || 'ca7d30d2-1f4a-449b-8a41-f984c352a1e3';
    const seekerId = req?.seeker_id || 'ca7d30d2-1f4a-449b-8a41-f984c352a1e3';
    const providerUserId = req?.provider_user_id || 'ca7d30d2-1f4a-449b-8a41-f984c352a1e3';
    const flatCode = req?.flat_code || 'A-101';
    const category = req?.category || 'Maid';
    const schedule = {
        paymentWindow,
        billingUnit,
        noticePeriodDays,
    };
    const res = await (0, supabase_1.query)(`INSERT INTO service_agreements (
      society_id, seeker_id, provider_user_id, flat_code, category,
      rate_paise, schedule, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE')
    RETURNING *`, [societyId, seekerId, providerUserId, flatCode, category, pricePaise, JSON.stringify(schedule)]);
    return res.rows[0];
}
async function getAgreementById(agreementId) {
    const res = await (0, supabase_1.query)('SELECT * FROM service_agreements WHERE id = $1', [agreementId]);
    return res.rows[0] || null;
}
async function getAgreement(agreementId, userId) {
    return getAgreementById(agreementId);
}
async function listUserAgreements(userId, role) {
    const res = await (0, supabase_1.query)(`SELECT * FROM service_agreements WHERE seeker_id = $1 OR provider_user_id = $1 ORDER BY created_at DESC`, [userId]);
    return res.rows;
}
async function proposeRevision(agreementId, userId, newPricePaise, reason) {
    const res = await (0, supabase_1.query)(`UPDATE service_agreements
     SET rate_paise = $1
     WHERE id = $2
     RETURNING *`, [newPricePaise, agreementId]);
    return res.rows[0];
}
async function respondToRevision(agreementId, userId, action) {
    const res = await (0, supabase_1.query)('SELECT * FROM service_agreements WHERE id = $1', [agreementId]);
    return res.rows[0];
}
async function completeAgreement(agreementId) {
    const res = await (0, supabase_1.query)(`UPDATE service_agreements SET status = 'COMPLETED' WHERE id = $1 RETURNING *`, [agreementId]);
    return res.rows[0];
}
async function terminateAgreement(agreementId, terminatedBy, reason, noticeDays) {
    const res = await (0, supabase_1.query)(`UPDATE service_agreements SET status = 'TERMINATED' WHERE id = $1 RETURNING *`, [agreementId]);
    return res.rows[0];
}
async function updateAgreementNoticePeriod(agreementId, days) {
    const res = await (0, supabase_1.query)('SELECT * FROM service_agreements WHERE id = $1', [agreementId]);
    return res.rows[0];
}
