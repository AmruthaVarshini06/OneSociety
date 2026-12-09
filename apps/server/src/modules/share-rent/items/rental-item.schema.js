"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.presidentReviewSchema = exports.listRentalItemsQuerySchema = exports.updateRentalItemSchema = exports.createRentalItemSchema = exports.verifyPriceSchema = void 0;
const zod_1 = require("zod");
exports.verifyPriceSchema = zod_1.z
    .object({
    name: zod_1.z.string().min(2).max(100),
    category: zod_1.z.string().min(2).max(50),
    ageYears: zod_1.z.number().min(0).default(0),
    condition: zod_1.z.enum(['LIKE_NEW', 'GOOD', 'FAIR', 'HEAVILY_USED']).default('GOOD'),
    estimatedPurchasePricePaise: zod_1.z.number().int().min(0).optional(),
    chargeHourlyPaise: zod_1.z.number().int().min(0).optional(),
    chargeDailyPaise: zod_1.z.number().int().min(0).optional(),
    safeDepositPaise: zod_1.z.number().int().min(0),
})
    .refine((data) => (data.chargeHourlyPaise && data.chargeHourlyPaise > 0) || (data.chargeDailyPaise && data.chargeDailyPaise > 0), { message: 'At least one rate (hourly or daily) must be specified' });
exports.createRentalItemSchema = zod_1.z
    .object({
    name: zod_1.z.string().min(2, 'Name must be at least 2 characters').max(100),
    category: zod_1.z.string().min(2, 'Category is required').max(50),
    description: zod_1.z.string().min(10, 'Description must be at least 10 characters').max(1000),
    photos: zod_1.z.array(zod_1.z.string()).min(1, 'At least 1 baseline condition photo is required'),
    ageYears: zod_1.z.number().min(0).default(0),
    condition: zod_1.z.enum(['LIKE_NEW', 'GOOD', 'FAIR', 'HEAVILY_USED']).default('GOOD'),
    estimatedPurchasePricePaise: zod_1.z.number().int().min(0).optional(),
    pickupLocation: zod_1.z.string().min(2, 'Pickup location is required').max(100),
    chargeHourlyPaise: zod_1.z.number().int().min(0).optional(),
    chargeDailyPaise: zod_1.z.number().int().min(0).optional(),
    safeDepositPaise: zod_1.z.number().int().min(0, 'Deposit must be non-negative'),
    usageRules: zod_1.z.array(zod_1.z.string()).default([]),
})
    .refine((data) => (data.chargeHourlyPaise && data.chargeHourlyPaise > 0) || (data.chargeDailyPaise && data.chargeDailyPaise > 0), { message: 'At least one rate (hourly or daily) must be specified' });
exports.updateRentalItemSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(100).optional(),
    category: zod_1.z.string().min(2).max(50).optional(),
    description: zod_1.z.string().min(10).max(1000).optional(),
    photos: zod_1.z.array(zod_1.z.string()).min(1).optional(),
    ageYears: zod_1.z.number().min(0).optional(),
    condition: zod_1.z.enum(['LIKE_NEW', 'GOOD', 'FAIR', 'HEAVILY_USED']).optional(),
    estimatedPurchasePricePaise: zod_1.z.number().int().min(0).optional(),
    pickupLocation: zod_1.z.string().min(2).max(100).optional(),
    chargeHourlyPaise: zod_1.z.number().int().min(0).optional(),
    chargeDailyPaise: zod_1.z.number().int().min(0).optional(),
    safeDepositPaise: zod_1.z.number().int().min(0).optional(),
    usageRules: zod_1.z.array(zod_1.z.string()).optional(),
    isAvailable: zod_1.z.boolean().optional(),
});
exports.listRentalItemsQuerySchema = zod_1.z.object({
    category: zod_1.z.string().optional(),
    search: zod_1.z.string().optional(),
    isAvailable: zod_1.z.coerce.boolean().optional(),
    page: zod_1.z.coerce.number().int().min(1).default(1),
    limit: zod_1.z.coerce.number().int().min(1).max(50).default(20),
});
exports.presidentReviewSchema = zod_1.z.object({
    decision: zod_1.z.enum(['APPROVE', 'REJECT']),
    reason: zod_1.z.string().min(3).max(200),
});
