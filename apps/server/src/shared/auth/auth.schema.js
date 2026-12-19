"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FcmTokenSchema = exports.RefreshSchema = exports.UpdateSecondaryMemberStatusSchema = exports.CreateSecondaryMemberSchema = exports.RejectResidentSchema = exports.ResidentRequestsQuerySchema = exports.RegisterPresidentSchema = exports.RegisterResidentSchema = exports.CreateAccountSchema = exports.ChangePasswordSchema = exports.DemoAccountsSchema = exports.LoginSchema = void 0;
const zod_1 = require("zod");
const roles_1 = require("./roles");

const FLAT_NUMBER_REGEX = /^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/;
const USERNAME_REGEX = /^[A-Za-z0-9._-]{3,50}$/;
const PHONE_REGEX = /^\+?[0-9]{10,15}$/;
const PASSWORD_UPPER_REGEX = /[A-Z]/;
const PASSWORD_LOWER_REGEX = /[a-z]/;
const PASSWORD_DIGIT_REGEX = /[0-9]/;
const PASSWORD_SPECIAL_REGEX = /[^A-Za-z0-9]/;

exports.FLAT_NUMBER_REGEX = FLAT_NUMBER_REGEX;
exports.PHONE_REGEX = PHONE_REGEX;

exports.LoginSchema = zod_1.z.object({
    username: zod_1.z.string().trim().min(2).optional(),
    flatNumber: zod_1.z.string().trim().min(1).max(20).optional(),
    password: zod_1.z.string().min(6, 'Password must be at least 6 characters'),
    societyId: zod_1.z.string().uuid('Please select a society'),
    providerCategory: zod_1.z.enum(['MAID', 'TUTOR', 'PLUMBER', 'ELECTRICIAN', 'SECURITY', 'HOUSEKEEPING', 'OTHER']).optional(),
    expectedRole: zod_1.z.enum(roles_1.ROLES).optional(),
}).refine((data) => Boolean(data.flatNumber || data.username), {
    message: 'Flat number or username is required',
    path: ['flatNumber'],
});

exports.DemoAccountsSchema = zod_1.z.object({
    societyId: zod_1.z.string().uuid(),
});

exports.RegisterResidentSchema = zod_1.z.object({
    fullName: zod_1.z.string().trim().min(2, 'Full name must be at least 2 characters').max(120, 'Full name is too long'),
    flatNumber: zod_1.z.string().trim().min(1, 'Flat number is required').max(20, 'Flat number is too long')
        .regex(FLAT_NUMBER_REGEX, 'Flat number may only contain letters, numbers, and hyphens (e.g. A-102)'),
    email: zod_1.z.string().trim().email('Please enter a valid email address').max(255),
    phone: zod_1.z.string().trim().transform((v) => v.replace(/[\s()-]/g, ''))
        .refine((v) => PHONE_REGEX.test(v), 'Please enter a valid phone number (10 to 15 digits)'),
    password: zod_1.z.string().min(8, 'Password must be at least 8 characters').max(128)
        .refine((v) => PASSWORD_UPPER_REGEX.test(v), 'Password must include at least one uppercase letter')
        .refine((v) => PASSWORD_LOWER_REGEX.test(v), 'Password must include at least one lowercase letter')
        .refine((v) => PASSWORD_DIGIT_REGEX.test(v), 'Password must include at least one number')
        .refine((v) => PASSWORD_SPECIAL_REGEX.test(v), 'Password must include at least one special character'),
    societyId: zod_1.z.string().uuid('Please select a society'),
});

exports.RegisterPresidentSchema = zod_1.z.object({
    fullName: zod_1.z.string().trim().min(2, 'Full name must be at least 2 characters').max(120, 'Full name is too long'),
    username: zod_1.z.string().trim().min(3, 'Username must be at least 3 characters').max(50, 'Username is too long')
        .regex(USERNAME_REGEX, 'Username may only contain letters, numbers, dots, underscores, and hyphens'),
    email: zod_1.z.string().trim().email('Please enter a valid email address').max(255),
    phone: zod_1.z.string().trim().transform((v) => v.replace(/[\s()-]/g, ''))
        .refine((v) => PHONE_REGEX.test(v), 'Please enter a valid phone number (10 to 15 digits)'),
    password: zod_1.z.string().min(8, 'Password must be at least 8 characters').max(128)
        .refine((v) => PASSWORD_UPPER_REGEX.test(v), 'Password must include at least one uppercase letter')
        .refine((v) => PASSWORD_LOWER_REGEX.test(v), 'Password must include at least one lowercase letter')
        .refine((v) => PASSWORD_DIGIT_REGEX.test(v), 'Password must include at least one number')
        .refine((v) => PASSWORD_SPECIAL_REGEX.test(v), 'Password must include at least one special character'),
    societyId: zod_1.z.string().uuid('Please select a society'),
});

exports.ResidentRequestsQuerySchema = zod_1.z.object({
    status: zod_1.z.enum(['PENDING', 'APPROVED', 'REJECTED', 'ALL']).optional(),
});

exports.RejectResidentSchema = zod_1.z.object({
    reason: zod_1.z.string().trim().max(500).optional(),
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

exports.CreateSecondaryMemberSchema = zod_1.z.object({
    fullName: zod_1.z.string().trim().min(2, 'Full name must be at least 2 characters').max(120, 'Full name is too long'),
    username: zod_1.z.string().trim().min(3, 'Username must be at least 3 characters').max(50, 'Username is too long')
        .regex(USERNAME_REGEX, 'Username may only contain letters, numbers, dots, underscores, and hyphens'),
    password: zod_1.z.string().min(8, 'Password must be at least 8 characters').max(128)
        .refine((v) => PASSWORD_UPPER_REGEX.test(v), 'Password must include at least one uppercase letter')
        .refine((v) => PASSWORD_LOWER_REGEX.test(v), 'Password must include at least one lowercase letter')
        .refine((v) => PASSWORD_DIGIT_REGEX.test(v), 'Password must include at least one number')
        .refine((v) => PASSWORD_SPECIAL_REGEX.test(v), 'Password must include at least one special character'),
    confirmPassword: zod_1.z.string().optional(),
    phone: zod_1.z.string().trim().transform((v) => v.replace(/[\s()-]/g, ''))
        .refine((v) => !v || PHONE_REGEX.test(v), 'Please enter a valid phone number (10 to 15 digits)')
        .optional()
        .or(zod_1.z.literal('')),
}).refine((data) => data.confirmPassword === undefined || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
});

exports.UpdateSecondaryMemberStatusSchema = zod_1.z.object({
    isActive: zod_1.z.boolean(),
});
