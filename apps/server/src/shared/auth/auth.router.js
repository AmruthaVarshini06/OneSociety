"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../middleware/auth");
const requireRole_1 = require("../../middleware/requireRole");
const auth_controller_1 = require("./auth.controller");
const {
    loginLimiter,
    registerLimiter,
    passwordResetLimiter,
    tokenRefreshLimiter,
    publicReadLimiter,
    writeApiLimiter,
} = require("../../middleware/rateLimiter");
const { validateParams, z, uuidSchema } = require("../../middleware/validate");
const userIdParamSchema = z.object({ userId: uuidSchema });
const memberIdParamSchema = z.object({ memberId: uuidSchema });
const router = (0, express_1.Router)();
router.post('/login', loginLimiter, auth_controller_1.loginHandler);
router.post('/register', registerLimiter, auth_controller_1.registerResidentHandler);
router.post('/register-president', registerLimiter, auth_controller_1.registerPresidentHandler);
router.get('/demo-accounts', publicReadLimiter, auth_controller_1.demoAccountsHandler);
router.get('/resident-requests', auth_1.authenticate, (0, requireRole_1.requireRole)('president'), auth_controller_1.listResidentRequestsHandler);
router.post('/resident-requests/:userId/approve', auth_1.authenticate, (0, requireRole_1.requireRole)('president'), writeApiLimiter, validateParams(userIdParamSchema), auth_controller_1.approveResidentRequestHandler);
router.post('/resident-requests/:userId/reject', auth_1.authenticate, (0, requireRole_1.requireRole)('president'), writeApiLimiter, validateParams(userIdParamSchema), auth_controller_1.rejectResidentRequestHandler);
router.post('/refresh', tokenRefreshLimiter, auth_controller_1.refreshHandler);
router.post('/logout', auth_1.authenticate, writeApiLimiter, auth_controller_1.logoutHandler);
router.post('/change-password', auth_1.authenticate, passwordResetLimiter, auth_controller_1.changePasswordHandler);
router.post('/fcm-token', auth_1.authenticate, writeApiLimiter, auth_controller_1.updateFcmTokenHandler);
router.post('/create-account', auth_1.authenticate, (0, requireRole_1.requireRole)('president'), writeApiLimiter, auth_controller_1.createAccountHandler);
router.get('/secondary-members', auth_1.authenticate, (0, requireRole_1.requireRole)('resident'), auth_controller_1.listSecondaryMembersHandler);
router.post('/secondary-members', auth_1.authenticate, (0, requireRole_1.requireRole)('resident'), writeApiLimiter, auth_controller_1.createSecondaryMemberHandler);
router.patch('/secondary-members/:memberId/status', auth_1.authenticate, (0, requireRole_1.requireRole)('resident'), writeApiLimiter, validateParams(memberIdParamSchema), auth_controller_1.updateSecondaryMemberStatusHandler);
router.delete('/secondary-members/:memberId', auth_1.authenticate, (0, requireRole_1.requireRole)('resident'), writeApiLimiter, validateParams(memberIdParamSchema), auth_controller_1.deleteSecondaryMemberHandler);
exports.default = router;
