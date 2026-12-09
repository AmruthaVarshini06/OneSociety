"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBookingsQuerySchema = exports.renterConfirmSchema = exports.payOvertimeSchema = exports.confirmReturnSchema = exports.uploadReturnPhotosSchema = exports.payExtensionSchema = exports.respondExtensionSchema = exports.requestExtensionSchema = exports.confirmHandoverSchema = exports.uploadPickupPhotosSchema = exports.payBookingSchema = exports.respondBookingSchema = exports.createBookingSchema = void 0;
const zod_1 = require("zod");
exports.createBookingSchema = zod_1.z.object({
    itemId: zod_1.z.string().min(1, 'Item ID is required'),
    billingUnit: zod_1.z.enum(['HOUR', 'DAY']),
    bookedUnits: zod_1.z.number().int().min(1, 'Must book at least 1 unit'),
    startAt: zod_1.z.coerce.date(),
});
exports.respondBookingSchema = zod_1.z.object({
    action: zod_1.z.enum(['ACCEPT', 'DECLINE']),
    declineReason: zod_1.z.string().max(300).optional(),
});
exports.payBookingSchema = zod_1.z.object({
    paymentId: zod_1.z.string().optional().default('mock_payment'),
});
exports.uploadPickupPhotosSchema = zod_1.z.object({
    photos: zod_1.z
        .array(zod_1.z.object({
        url: zod_1.z.string().min(1, 'Photo URL or base64 is required'),
        timestamp: zod_1.z.coerce.date().optional(),
        caption: zod_1.z.string().max(200).optional(),
    }))
        .min(1, 'Must provide at least one photo'),
});
exports.confirmHandoverSchema = zod_1.z.object({
    ownerPhotos: zod_1.z
        .array(zod_1.z.object({
        url: zod_1.z.string().min(1, 'Photo URL or base64 is required'),
        timestamp: zod_1.z.coerce.date().optional(),
        caption: zod_1.z.string().max(200).optional(),
    }))
        .optional(),
});
exports.requestExtensionSchema = zod_1.z.object({
    additionalUnits: zod_1.z.number().int().min(1, 'Must request at least 1 unit'),
});
exports.respondExtensionSchema = zod_1.z.object({
    action: zod_1.z.enum(['APPROVE', 'DECLINE']),
});
exports.payExtensionSchema = zod_1.z.object({
    paymentId: zod_1.z.string().optional().default('mock_payment'),
});
exports.uploadReturnPhotosSchema = zod_1.z.object({
    photos: zod_1.z
        .array(zod_1.z.object({
        url: zod_1.z.string().min(1, 'Photo URL or base64 is required'),
        timestamp: zod_1.z.coerce.date().optional(),
        caption: zod_1.z.string().max(200).optional(),
    }))
        .min(1, 'Must provide at least one photo'),
});
exports.confirmReturnSchema = zod_1.z.object({
    condition: zod_1.z.enum(['GOOD', 'ISSUE']),
    notes: zod_1.z.string().max(500).optional(),
});
exports.payOvertimeSchema = zod_1.z.object({
    method: zod_1.z.enum(['DIRECT_PAYMENT', 'DEDUCT_FROM_DEPOSIT']),
    paymentId: zod_1.z.string().optional().default('mock_payment'),
});
exports.renterConfirmSchema = zod_1.z.object({
    satisfactionNotes: zod_1.z.string().max(500).optional(),
});
exports.listBookingsQuerySchema = zod_1.z.object({
    role: zod_1.z.enum(['renter', 'owner', 'all']).default('all'),
    status: zod_1.z.string().optional(),
    page: zod_1.z.coerce.number().int().min(1).default(1),
    limit: zod_1.z.coerce.number().int().min(1).max(50).default(20),
});
