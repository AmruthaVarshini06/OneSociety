"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitRating = submitRating;
exports.getRatingsForBooking = getRatingsForBooking;
exports.getRatingsForItem = getRatingsForItem;
const supabase_1 = require("../../../config/supabase");
const auditService = __importStar(require("../../../shared/audit/audit.service"));
function mapRating(row) {
    return {
        id: row.id,
        _id: row.id,
        bookingId: row.booking_id,
        itemId: row.item_id,
        societyId: row.society_id,
        raterId: row.rater_username ? { id: row.rater_id, _id: row.rater_id, username: row.rater_username } : row.rater_id,
        rateeId: row.ratee_username ? { id: row.target_user_id, _id: row.target_user_id, username: row.ratee_username } : row.target_user_id,
        raterRole: row.rater_role || 'RENTER',
        stars: Number(row.rating || 5),
        comment: row.review,
        createdAt: new Date(row.created_at),
    };
}
async function submitRating(bookingId, raterId, societyId, data) {
    const bRes = await (0, supabase_1.query)('SELECT * FROM rental_bookings WHERE id = $1', [bookingId]);
    const booking = bRes.rows[0];
    if (!booking) {
        throw new Error('Booking not found or not yet returned/settled');
    }
    const isRenter = booking.renter_id.toString() === raterId;
    const isOwner = booking.owner_id.toString() === raterId;
    if (!isRenter && !isOwner) {
        throw new Error('Only the renter or owner can submit a review for this booking');
    }
    const raterRole = isRenter ? 'RENTER' : 'OWNER';
    const targetUserId = isRenter ? booking.owner_id : booking.renter_id;
    const existingRes = await (0, supabase_1.query)('SELECT * FROM rental_ratings WHERE booking_id = $1 AND rater_id = $2', [bookingId, raterId]);
    let ratingRow;
    if (existingRes.rows[0]) {
        const updateRes = await (0, supabase_1.query)(`UPDATE rental_ratings SET rating = $1, review = $2 WHERE id = $3 RETURNING *`, [data.stars, data.comment || '', existingRes.rows[0].id]);
        ratingRow = updateRes.rows[0];
    }
    else {
        const insertRes = await (0, supabase_1.query)(`INSERT INTO rental_ratings (booking_id, item_id, rater_id, target_user_id, rating, review)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`, [booking.id, booking.item_id, raterId, targetUserId, data.stars, data.comment || '']);
        ratingRow = insertRes.rows[0];
    }
    auditService.log(raterId, societyId, 'RATING_SUBMITTED', ratingRow.id, 'RentalRating', {
        stars: data.stars,
        role: raterRole,
    });
    return mapRating(ratingRow);
}
async function getRatingsForBooking(bookingId) {
    const res = await (0, supabase_1.query)(`SELECT rr.*, ru.username as rater_username, tu.username as ratee_username
     FROM rental_ratings rr
     LEFT JOIN users ru ON ru.id = rr.rater_id
     LEFT JOIN users tu ON tu.id = rr.target_user_id
     WHERE rr.booking_id = $1`, [bookingId]);
    return res.rows.map(mapRating);
}
async function getRatingsForItem(itemId) {
    const res = await (0, supabase_1.query)(`SELECT rr.*, ru.username as rater_username
     FROM rental_ratings rr
     LEFT JOIN users ru ON ru.id = rr.rater_id
     WHERE rr.item_id = $1
     ORDER BY rr.created_at DESC
     LIMIT 20`, [itemId]);
    return res.rows.map(mapRating);
}
