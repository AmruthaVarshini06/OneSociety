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
const ratingService = __importStar(require("./rental-rating.service"));
const rental_rating_schema_1 = require("./rental-rating.schema");
async function submitRating(req, res) {
    const validated = rental_rating_schema_1.createRatingSchema.parse(req.body);
    const rating = await ratingService.submitRating(req.params.bookingId, req.user.userId, req.user.societyId, validated);
    res.status(201).json({ success: true, data: rating });
}
async function getRatingsForBooking(req, res) {
    const ratings = await ratingService.getRatingsForBooking(req.params.bookingId);
    res.json({ success: true, data: ratings });
}
async function getRatingsForItem(req, res) {
    const ratings = await ratingService.getRatingsForItem(req.params.itemId);
    res.json({ success: true, data: ratings });
}
