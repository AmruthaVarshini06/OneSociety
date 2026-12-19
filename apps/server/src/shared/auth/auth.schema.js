"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FcmTokenSchema = exports.RefreshSchema = exports.CreateAccountSchema = exports.ChangePasswordSchema = exports.LoginSchema = void 0;
const zod_1 = require("zod");
const roles_1 = require("./roles");
exports.LoginSchema = zod_1.z.object({
<<<<<<< Updated upstream
    username: zod_1.z.string().min(3),
    password: zod_1.z.string().min(6),
=======
    username: zod_1.z.string().trim().min(2).optional(),
    flatNumber: zod_1.z.string().trim().min(1).max(20).optional(),
    password: zod_1.z.string().min(6, 'Password must be at least 6 characters'),
    societyId: zod_1.z.string().uuid('Please select a society'),
    providerCategory: zod_1.z.enum(['MAID', 'TUTOR', 'PLUMBER', 'ELECTRICIAN', 'SECURITY', 'HOUSEKEEPING', 'OTHER']).optional(),
}).refine((data) => Boolean(data.flatNumber || data.username), {
    message: 'Flat number or username is required',
    path: ['flatNumber'],
>>>>>>> Stashed changes
});
exports.ChangePasswordSchema = zod_1.z.object({
    currentPassword: zod_1.z.string().min(6),
    newPassword: zod_1.z.string().min(8),
});
exports.CreateAccountSchema = zod_1.z.object({
    username: zod_1.z.string().min(3),
    password: zod_1.z.string().min(6),
    role: zod_1.z.enum(roles_1.ROLES),
    fullName: zod_1.z.string().min(1).optional(),
    phone: zod_1.z.string().min(6).optional(),
    serviceCategory: zod_1.z.string().optional(),
    isActive: zod_1.z.boolean().optional(),
    email: zod_1.z.string().email().optional(),
    flatId: zod_1.z.string().optional(),
});
exports.RefreshSchema = zod_1.z.object({
    refreshToken: zod_1.z.string(),
});
exports.FcmTokenSchema = zod_1.z.object({
    fcmToken: zod_1.z.string(),
});
