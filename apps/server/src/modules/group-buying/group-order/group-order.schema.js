"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openPaymentWindowSchema = exports.cancelGroupOrderSchema = exports.listGroupOrdersQuerySchema = exports.createGroupOrderSchema = void 0;
const zod_1 = require("zod");
const priceTierSchema = zod_1.z.object({
    minQuantity: zod_1.z.number().int().positive(),
    pricePerUnit: zod_1.z.number().int().positive(),
});
exports.createGroupOrderSchema = zod_1.z.object({
    productName: zod_1.z.string().min(2).max(100),
    productCategory: zod_1.z.string().min(2).max(60),
    description: zod_1.z.string().min(10).max(500),
    productImageUrl: zod_1.z.string().url().optional(),
    unit: zod_1.z.string().min(1).max(20).default('piece'),
    minimumQuantity: zod_1.z.number().int().min(1),
    demandCloseAt: zod_1.z
        .string()
        .datetime({ offset: true })
        .refine((d) => new Date(d) > new Date(), {
        message: 'demandCloseAt must be in the future',
    }),
});
exports.listGroupOrdersQuerySchema = zod_1.z.object({
    status: zod_1.z
        .enum([
        'DEMAND_OPEN',
        'OFFERS_OPEN',
        'SUPPLIER_SELECTED',
        'GROUP_ORDER_OPEN',
        'PAYMENT_WINDOW',
        'DELIVERY_PENDING',
        'DELIVERED',
        'COMPLETED',
        'CANCELLED',
        'FAILED',
    ])
        .optional(),
    page: zod_1.z.coerce.number().int().min(1).default(1),
    limit: zod_1.z.coerce.number().int().min(1).max(50).default(20),
    mine: zod_1.z.string().optional(),
});
exports.cancelGroupOrderSchema = zod_1.z.object({
    reason: zod_1.z.string().min(5).max(200),
});
exports.openPaymentWindowSchema = zod_1.z.object({
    paymentDeadlineHours: zod_1.z.number().int().min(1).max(168).default(48),
});
