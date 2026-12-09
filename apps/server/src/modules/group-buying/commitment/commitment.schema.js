"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.confirmPaymentSchema = void 0;
const zod_1 = require("zod");
exports.confirmPaymentSchema = zod_1.z.object({
    razorpayOrderId: zod_1.z.string().min(1, 'Razorpay order ID is required'),
    razorpayPaymentId: zod_1.z.string().min(1, 'Razorpay payment ID is required'),
    signature: zod_1.z.string().min(1, 'Signature is required'),
});
