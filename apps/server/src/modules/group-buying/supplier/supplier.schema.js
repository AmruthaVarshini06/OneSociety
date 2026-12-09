"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listSuppliersQuerySchema = exports.verifySupplierSchema = exports.updateSupplierProfileSchema = exports.createSupplierSchema = exports.gstNumberSchema = void 0;
const zod_1 = require("zod");
const GST_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
exports.gstNumberSchema = zod_1.z
    .string()
    .toUpperCase()
    .regex(GST_REGEX, 'Invalid GSTIN format (expected 15-character GSTIN)');
exports.createSupplierSchema = zod_1.z.object({
    username: zod_1.z
        .string()
        .min(3)
        .max(30)
        .regex(/^[a-z0-9_]+$/, 'Username must be lowercase alphanumeric with underscores'),
    tempPassword: zod_1.z.string().min(8, 'Password must be at least 8 characters'),
    businessName: zod_1.z.string().min(2).max(100),
    contactName: zod_1.z.string().min(2).max(60),
    contactPhone: zod_1.z
        .string()
        .regex(/^[6-9]\d{9}$/, 'Invalid Indian mobile number'),
    gstNumber: exports.gstNumberSchema.optional(),
    idDocumentUrl: zod_1.z.string().url().optional(),
});
exports.updateSupplierProfileSchema = zod_1.z.object({
    businessName: zod_1.z.string().min(2).max(100).optional(),
    contactName: zod_1.z.string().min(2).max(60).optional(),
    contactPhone: zod_1.z
        .string()
        .regex(/^[6-9]\d{9}$/, 'Invalid Indian mobile number')
        .optional(),
    gstNumber: exports.gstNumberSchema.optional(),
    idDocumentUrl: zod_1.z.string().url().optional(),
});
exports.verifySupplierSchema = zod_1.z
    .object({
    action: zod_1.z.enum(['approve', 'reject']),
    note: zod_1.z.string().max(500).optional(),
})
    .refine((d) => !(d.action === 'reject' && (!d.note || d.note.trim().length === 0)), { message: 'A rejection note is required', path: ['note'] });
exports.listSuppliersQuerySchema = zod_1.z.object({
    status: zod_1.z
        .enum(['PENDING_REVIEW', 'GST_VERIFIED', 'APPROVED', 'REJECTED'])
        .optional(),
    page: zod_1.z.coerce.number().int().min(1).default(1),
    limit: zod_1.z.coerce.number().int().min(1).max(50).default(20),
});
