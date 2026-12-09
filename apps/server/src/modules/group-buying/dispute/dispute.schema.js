"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitRatingSchema = exports.presidentResolutionSchema = exports.supplierResponseSchema = exports.createIssueSchema = void 0;
const zod_1 = require("zod");
exports.createIssueSchema = zod_1.z.object({
    productName: zod_1.z.string().min(1, 'Product name is required'),
    quantity: zod_1.z.number().int().min(1, 'Quantity must be at least 1'),
    issueType: zod_1.z.enum(['QUALITY', 'QUANTITY_SHORT', 'MISSING_ITEM']),
    description: zod_1.z.string().min(10, 'Description must be at least 10 characters').max(500),
    photoUrls: zod_1.z.array(zod_1.z.string()).default([]),
});
exports.supplierResponseSchema = zod_1.z.object({
    action: zod_1.z.enum(['REFUND', 'REPLACEMENT', 'REJECT']),
    note: zod_1.z.string().max(300).optional(),
    replacementDate: zod_1.z.string().datetime({ offset: true }).optional(),
});
exports.presidentResolutionSchema = zod_1.z.object({
    decision: zod_1.z.enum(['REFUND', 'REPLACEMENT', 'DISMISS']),
    note: zod_1.z.string().max(300).optional(),
});
exports.submitRatingSchema = zod_1.z.object({
    productRating: zod_1.z.number().int().min(1).max(5),
    productComment: zod_1.z.string().max(300).optional(),
    supplierRating: zod_1.z.number().int().min(1).max(5),
    supplierComment: zod_1.z.string().max(300).optional(),
});
