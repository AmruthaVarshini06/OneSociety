"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FcmTokenSchema = exports.RefreshSchema = exports.CreateAccountSchema = exports.ChangePasswordSchema = exports.LoginSchema = void 0;
const zod_1 = require("zod");
const roles_1 = require("./roles");
exports.LoginSchema = zod_1.z.object({
    username: zod_1.z.string().min(3),
    password: zod_1.z.string().min(6),
    societyId: zod_1.z.string().uuid(),
    providerCategory: zod_1.z.enum(['MAID', 'TUTOR']).optional(),
});
exports.DemoAccountsSchema = zod_1.z.object({
    societyId: zod_1.z.string().uuid(),
});
exports.ChangePasswordSchema = zod_1.z.object({
    currentPassword: zod_1.z.string().min(6),
    newPassword: zod_1.z.string().min(8),
});
exports.CreateAccountSchema = zod_1.z.object({
    username: zod_1.z.string().min(3),
    password: zod_1.z.string().min(8),
    role: zod_1.z.enum(roles_1.ROLES),
    email: zod_1.z.string().email().optional(),
    flatId: zod_1.z.string().optional(),
});
exports.RefreshSchema = zod_1.z.object({
    refreshToken: zod_1.z.string(),
});
exports.FcmTokenSchema = zod_1.z.object({
    fcmToken: zod_1.z.string(),
});
