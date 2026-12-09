"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectOfferSchema = exports.submitOfferSchema = void 0;
const zod_1 = require("zod");
const pricing_1 = require("../pricing/pricing");
const priceTierSchema = zod_1.z.object({
    minQuantity: zod_1.z.number().int().positive(),
    pricePerUnit: zod_1.z.number().int().positive(),
});
exports.submitOfferSchema = zod_1.z
    .object({
    tiers: zod_1.z.array(priceTierSchema).min(1, 'At least one tier required'),
    deliveryDays: zod_1.z.number().int().min(1).max(60),
    note: zod_1.z.string().max(500).optional(),
})
    .superRefine((data, ctx) => {
    const result = (0, pricing_1.validateTiers)(data.tiers);
    if (!result.valid) {
        ctx.addIssue({ code: 'custom', path: ['tiers'], message: result.reason ?? 'Invalid tiers' });
    }
});
exports.selectOfferSchema = zod_1.z.object({
    note: zod_1.z.string().max(300).optional(),
});
