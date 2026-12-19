"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.loginHandler = loginHandler;
exports.registerResidentHandler = registerResidentHandler;
exports.registerPresidentHandler = registerPresidentHandler;
exports.listResidentRequestsHandler = listResidentRequestsHandler;
exports.approveResidentRequestHandler = approveResidentRequestHandler;
exports.rejectResidentRequestHandler = rejectResidentRequestHandler;
exports.refreshHandler = refreshHandler;
exports.logoutHandler = logoutHandler;
exports.changePasswordHandler = changePasswordHandler;
exports.createAccountHandler = createAccountHandler;
exports.createSecondaryMemberHandler = createSecondaryMemberHandler;
exports.listSecondaryMembersHandler = listSecondaryMembersHandler;
exports.updateSecondaryMemberStatusHandler = updateSecondaryMemberStatusHandler;
exports.deleteSecondaryMemberHandler = deleteSecondaryMemberHandler;
exports.updateFcmTokenHandler = updateFcmTokenHandler;
const authService = __importStar(require("./auth.service"));
const auth_schema_1 = require("./auth.schema");
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
async function loginHandler(req, res) {
    const body = auth_schema_1.LoginSchema.parse(req.body);
    const useFlatLogin = Boolean(body.flatNumber && body.flatNumber.trim());
    const identifier = useFlatLogin ? body.flatNumber : body.username;
    const result = await authService.login(identifier, body.password, body.societyId, body.providerCategory, {
        loginMode: useFlatLogin ? 'flat' : 'username',
        expectedRole: body.expectedRole,
    });
    res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        sameSite: 'strict',
        maxAge: REFRESH_COOKIE_MAX_AGE,
    });
    res.json({
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        mustChangePassword: result.mustChangePassword,
        role: result.role,
        providerCategory: result.providerCategory,
        user: {
            userId: result.user.id,
            role: result.user.role,
            providerCategory: result.providerCategory,
            societyId: result.user.society_id,
            mustChangePassword: result.user.must_change_password || false,
            fullName: result.user.full_name,
            username: result.user.username,
            email: result.user.email || null,
            phone: result.user.phone || null,
            flatCode: result.user.flatCode || null,
            flatNumber: result.user.flatCode || null,
            flatId: result.user.flat_id || null,
            primaryResidentId: result.user.primary_resident_id || null,
            serviceCategory: result.user.service_category || null,
            isActive: result.user.is_active !== false,
            approvalStatus: result.user.approvalStatus || 'APPROVED',
        },
    });
}
async function registerResidentHandler(req, res) {
    const body = auth_schema_1.RegisterResidentSchema.parse(req.body);
    const result = await authService.registerResident(body);
    res.status(201).json(result);
}
async function registerPresidentHandler(req, res) {
    const body = auth_schema_1.RegisterPresidentSchema.parse(req.body);
    const result = await authService.registerPresident(body);
    res.status(201).json(result);
}
async function listResidentRequestsHandler(req, res) {
    const { status } = auth_schema_1.ResidentRequestsQuerySchema.parse(req.query);
    const result = await authService.listResidentRequests(req.user.societyId, status);
    res.json(result);
}
async function approveResidentRequestHandler(req, res) {
    const result = await authService.approveResidentRequest(req.params.userId, req.user.userId, req.user.societyId);
    res.json(result);
}
async function rejectResidentRequestHandler(req, res) {
    const body = auth_schema_1.RejectResidentSchema.parse(req.body || {});
    const result = await authService.rejectResidentRequest(req.params.userId, req.user.userId, req.user.societyId, body.reason);
    res.json(result);
}
async function demoAccountsHandler(req, res) {
    const { societyId } = auth_schema_1.DemoAccountsSchema.parse(req.query);
    const result = await authService.getDemoAccounts(societyId);
    res.json(result);
}
exports.demoAccountsHandler = demoAccountsHandler;
async function refreshHandler(req, res) {
    const tokenFromBody = req.body?.refreshToken;
    const tokenFromCookie = req.cookies?.refreshToken;
    const { refreshToken } = auth_schema_1.RefreshSchema.parse({
        refreshToken: tokenFromBody ?? tokenFromCookie ?? '',
    });
    const result = await authService.refreshAccessToken(refreshToken);
    res.json(result);
}
async function logoutHandler(req, res) {
    await authService.logout(req.user.userId);
    res.clearCookie('refreshToken');
    res.json({ message: 'Logged out' });
}
async function changePasswordHandler(req, res) {
    const body = auth_schema_1.ChangePasswordSchema.parse(req.body);
    await authService.changePassword(req.user.userId, body.currentPassword, body.newPassword);
    res.json({ message: 'Password changed' });
}
async function createAccountHandler(req, res) {
    const body = auth_schema_1.CreateAccountSchema.parse(req.body);
    const user = await authService.createAccount(body, req.user.societyId);
    res.status(201).json({ user });
}
async function createSecondaryMemberHandler(req, res) {
    const body = auth_schema_1.CreateSecondaryMemberSchema.parse(req.body);
    const result = await authService.createSecondaryMember(req.user.userId, req.user.societyId, body);
    res.status(201).json(result);
}
async function listSecondaryMembersHandler(req, res) {
    const result = await authService.listSecondaryMembers(req.user.userId, req.user.societyId);
    res.json(result);
}
async function updateSecondaryMemberStatusHandler(req, res) {
    const body = auth_schema_1.UpdateSecondaryMemberStatusSchema.parse(req.body);
    const result = await authService.updateSecondaryMemberStatus(req.params.memberId, req.user.userId, req.user.societyId, body.isActive);
    res.json(result);
}
async function deleteSecondaryMemberHandler(req, res) {
    const result = await authService.deleteSecondaryMember(req.params.memberId, req.user.userId, req.user.societyId);
    res.json(result);
}
async function updateFcmTokenHandler(req, res) {
    const body = auth_schema_1.FcmTokenSchema.parse(req.body);
    await authService.updateFcmToken(req.user.userId, body.fcmToken);
    res.json({ message: 'FCM token updated' });
}
