"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listItemRequestsQuerySchema = exports.createItemOfferSchema = exports.createItemRequestSchema = void 0;
const zod_1 = require("zod");
exports.createItemRequestSchema = zod_1.z.object({
    itemName: zod_1.z.string().min(2, 'Item name must be at least 2 characters').max(100),
    category: zod_1.z.string().min(2, 'Category is required').max(50),
    purpose: zod_1.z.string().max(300).optional(),
    neededFrom: zod_1.z.coerce.date(),
    durationValue: zod_1.z.number().int().min(1, 'Duration must be at least 1'),
    durationType: zod_1.z.enum(['HOURS', 'DAYS']).default('HOURS'),
    budgetPaise: zod_1.z.number().int().min(0).optional(),
});
exports.createItemOfferSchema = zod_1.z
    .object({
    existingItemId: zod_1.z.string().optional(),
    itemName: zod_1.z.string().min(2, 'Item name must be at least 2 characters').max(100),
    photos: zod_1.z.array(zod_1.z.string()).default([]),
    condition: zod_1.z.enum(['LIKE_NEW', 'GOOD', 'FAIR', 'HEAVILY_USED']).default('GOOD'),
    chargeHourlyPaise: zod_1.z.number().int().min(0).optional(),
    chargeDailyPaise: zod_1.z.number().int().min(0).optional(),
    safeDepositPaise: zod_1.z.number().int().min(0, 'Deposit must be non-negative'),
    message: zod_1.z.string().max(500).optional(),
})
    .refine((data) => (data.chargeHourlyPaise !== undefined && data.chargeHourlyPaise >= 0) ||
    (data.chargeDailyPaise !== undefined && data.chargeDailyPaise >= 0), { message: 'At least one rate (hourly or daily) must be specified' });
exports.listItemRequestsQuerySchema = zod_1.z.object({
    category: zod_1.z.string().optional(),
    status: zod_1.z.enum(['OPEN', 'FULFILLED', 'CANCELLED', 'EXPIRED']).optional(),
    page: zod_1.z.coerce.number().int().min(1).default(1),
    limit: zod_1.z.coerce.number().int().min(1).max(50).default(20),
});
