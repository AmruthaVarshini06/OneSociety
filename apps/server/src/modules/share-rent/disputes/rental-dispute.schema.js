"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePresidentSchema = exports.respondDisputeSchema = exports.createDisputeSchema = exports.DISPUTE_CATEGORIES = void 0;
const zod_1 = require("zod");
exports.DISPUTE_CATEGORIES = [
    'DAMAGE',
    'MISSING_PART',
    'NOT_CLEAN',
    'LATE_RETURN',
    'OTHER',
];
exports.createDisputeSchema = zod_1.z.object({
    claimedAmountPaise: zod_1.z.number().int().min(0, 'Claim amount must be non-negative'),
    issueCategory: zod_1.z.enum(exports.DISPUTE_CATEGORIES),
    description: zod_1.z.string().min(5, 'Please provide issue description').max(1000),
    evidencePhotos: zod_1.z.array(zod_1.z.string().min(1)).optional().default([]),
});
exports.respondDisputeSchema = zod_1.z.object({
    action: zod_1.z.enum(['ACCEPT', 'CONTEST']),
    counterNote: zod_1.z.string().max(1000).optional(),
});
exports.resolvePresidentSchema = zod_1.z.object({
    ownerAmountPaise: zod_1.z.number().int().min(0, 'Owner amount must be non-negative'),
    renterRefundPaise: zod_1.z.number().int().min(0, 'Renter refund must be non-negative'),
    decisionReason: zod_1.z.string().min(5, 'President must provide a reason').max(1000),
});
