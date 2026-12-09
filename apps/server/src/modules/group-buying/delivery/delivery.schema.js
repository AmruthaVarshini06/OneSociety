"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyOtpSchema = exports.requestOtpSchema = exports.verifyQrSchema = exports.gateAcceptSchema = exports.dispatchOrderSchema = void 0;
const zod_1 = require("zod");
exports.dispatchOrderSchema = zod_1.z.object({
    promisedDeliveryDate: zod_1.z
        .string()
        .datetime({ offset: true })
        .refine((d) => new Date(d) > new Date(Date.now() - 3600_000), {
        message: 'promisedDeliveryDate must be today or in the future',
    }),
    deliveryType: zod_1.z.enum(['SOCIETY_GATE', 'DOOR_TO_DOOR']).default('SOCIETY_GATE'),
    storageLocation: zod_1.z.string().min(2).max(100).default('Society Gate Storage'),
    totalPackagesDeclared: zod_1.z.number().int().min(1),
});
exports.gateAcceptSchema = zod_1.z.object({
    packagesReceived: zod_1.z.number().int().min(0),
    notes: zod_1.z.string().max(200).optional(),
});
exports.verifyQrSchema = zod_1.z.object({
    qrToken: zod_1.z.string().min(10, 'QR token is required'),
});
exports.requestOtpSchema = zod_1.z.object({
    flatId: zod_1.z.string().min(1, 'Flat ID is required'),
});
exports.verifyOtpSchema = zod_1.z.object({
    flatId: zod_1.z.string().min(1, 'Flat ID is required'),
    otp: zod_1.z.string().length(6, 'OTP must be 6 digits'),
    overrideReason: zod_1.z.string().min(3).max(200, 'Reason must be between 3 and 200 characters'),
});
