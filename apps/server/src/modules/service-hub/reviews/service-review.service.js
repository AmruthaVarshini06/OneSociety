"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitMidServiceReview = submitMidServiceReview;
exports.submitFinalReview = submitFinalReview;
exports.reportAbuse = reportAbuse;
exports.removeReview = removeReview;
exports.getProviderReviews = getProviderReviews;
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");
function mapReview(row) {
    return {
        id: row.id,
        _id: row.id,
        agreementId: row.agreement_id,
        requestId: row.request_id,
        seekerId: row.seeker_id,
        providerProfileId: row.provider_profile_id,
        providerUserId: row.provider_user_id,
        societyId: row.society_id,
        reviewType: row.review_type,
        cyclePeriod: row.cycle_period,
        overallRating: Number(row.overall_rating),
        punctualityRating: row.punctuality_rating != null ? Number(row.punctuality_rating) : undefined,
        qualityRating: row.quality_rating != null ? Number(row.quality_rating) : undefined,
        behaviourRating: row.behaviour_rating != null ? Number(row.behaviour_rating) : undefined,
        comment: row.comment,
        wouldHireAgain: row.would_hire_again,
        reportedAbuse: !!row.reported_abuse,
        abuseReason: row.abuse_reason,
        isRemovedByPresident: !!row.is_removed_by_president,
        createdAt: new Date(row.created_at),
    };
}
async function submitMidServiceReview(agreementId, visitId, seekerId, ratings, comment) {
    const agRes = await (0, supabase_1.query)('SELECT * FROM service_agreements WHERE id = $1', [agreementId]);
    const ag = agRes.rows[0];
    if (!ag)
        throw Object.assign(new Error('Agreement not found'), { statusCode: 404 });
    if (ag.seeker_id.toString() !== seekerId)
        throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
    const provRes = await (0, supabase_1.query)('SELECT id FROM service_providers WHERE user_id = $1 LIMIT 1', [ag.provider_user_id]);
    const providerProfileId = provRes.rows[0]?.id || ag.provider_user_id;
    const res = await (0, supabase_1.query)(`INSERT INTO service_reviews (
      agreement_id, request_id, seeker_id, provider_profile_id, provider_user_id, society_id,
      review_type, cycle_period, overall_rating, punctuality_rating, quality_rating,
      behaviour_rating, comment, reported_abuse, is_removed_by_president
    ) VALUES ($1, $2, $3, $4, $5, $6, 'MID_SERVICE', $7, $8, $9, $10, $11, $12, FALSE, FALSE)
    RETURNING *`, [
        ag.id,
        ag.request_id || ag.id,
        ag.seeker_id,
        providerProfileId,
        ag.provider_user_id,
        ag.society_id,
        visitId,
        ratings.overallRating,
        ratings.punctualityRating || null,
        ratings.qualityRating || null,
        ratings.behaviourRating || null,
        comment || null,
    ]);
    const review = res.rows[0];
    await (0, notification_service_1.sendNotification)(ag.provider_user_id.toString(), 'New mid-service review', `You received a ${ratings.overallRating}-star review.`, 'SERVICE_REVIEW_RECEIVED', review.id.toString(), { reviewId: review.id.toString() });
    return mapReview(review);
}
async function submitFinalReview(agreementId, seekerId, ratings, comment, wouldHireAgain) {
    const agRes = await (0, supabase_1.query)('SELECT * FROM service_agreements WHERE id = $1', [agreementId]);
    const ag = agRes.rows[0];
    if (!ag)
        throw Object.assign(new Error('Agreement not found'), { statusCode: 404 });
    if (ag.seeker_id.toString() !== seekerId)
        throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
    const provRes = await (0, supabase_1.query)('SELECT id FROM service_providers WHERE user_id = $1 LIMIT 1', [ag.provider_user_id]);
    const providerProfileId = provRes.rows[0]?.id || ag.provider_user_id;
    const res = await (0, supabase_1.query)(`INSERT INTO service_reviews (
      agreement_id, request_id, seeker_id, provider_profile_id, provider_user_id, society_id,
      review_type, overall_rating, punctuality_rating, quality_rating,
      behaviour_rating, comment, would_hire_again, reported_abuse, is_removed_by_president
    ) VALUES ($1, $2, $3, $4, $5, $6, 'FINAL', $7, $8, $9, $10, $11, $12, FALSE, FALSE)
    RETURNING *`, [
        ag.id,
        ag.request_id || ag.id,
        ag.seeker_id,
        providerProfileId,
        ag.provider_user_id,
        ag.society_id,
        ratings.overallRating,
        ratings.punctualityRating || null,
        ratings.qualityRating || null,
        ratings.behaviourRating || null,
        comment || null,
        wouldHireAgain ?? true,
    ]);
    const review = res.rows[0];
    const allFinal = await (0, supabase_1.query)(`SELECT overall_rating FROM service_reviews WHERE provider_profile_id = $1 AND review_type = 'FINAL' AND is_removed_by_president = FALSE`, [providerProfileId]);
    if (allFinal.rows.length > 0) {
        const avg = allFinal.rows.reduce((s, r) => s + Number(r.overall_rating), 0) / allFinal.rows.length;
        await (0, supabase_1.query)(`UPDATE service_providers SET rating = $1 WHERE id = $2`, [Math.round(avg * 10) / 10, providerProfileId]).catch(() => { });
    }
    await (0, notification_service_1.sendNotification)(ag.provider_user_id.toString(), 'Final review received', `You received a final ${ratings.overallRating}-star review.`, 'SERVICE_REVIEW_FINAL', review.id.toString(), { reviewId: review.id.toString() });
    return mapReview(review);
}
async function reportAbuse(reviewId, reportedBy, reason) {
    const res = await (0, supabase_1.query)(`UPDATE service_reviews SET reported_abuse = TRUE, abuse_reason = $1 WHERE id = $2 RETURNING *`, [reason, reviewId]);
    const review = res.rows[0];
    if (!review)
        throw Object.assign(new Error('Review not found'), { statusCode: 404 });
    const presRes = await (0, supabase_1.query)(`SELECT id FROM users WHERE role = 'president' LIMIT 1`);
    const president = presRes.rows[0];
    if (president) {
        await (0, notification_service_1.sendNotification)(president.id.toString(), 'Review abuse reported', `A review has been reported for abuse. Reason: ${reason}`, 'SERVICE_REVIEW_ABUSE', reviewId, { reviewId });
    }
}
async function removeReview(reviewId, presidentUserId) {
    const res = await (0, supabase_1.query)(`UPDATE service_reviews SET is_removed_by_president = TRUE WHERE id = $1`, [reviewId]);
    if (res.rowCount === 0)
        throw Object.assign(new Error('Review not found'), { statusCode: 404 });
}
async function getProviderReviews(providerProfileId) {
    const res = await (0, supabase_1.query)(`SELECT * FROM service_reviews WHERE provider_profile_id = $1 AND is_removed_by_president = FALSE ORDER BY created_at DESC`, [providerProfileId]);
    return res.rows.map(mapReview);
}
