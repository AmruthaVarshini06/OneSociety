"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../../middleware/auth");
const requireRole_1 = require("../../../middleware/requireRole");
const gate_controller_1 = require("../controllers/gate.controller");
const { visitorEntryLimiter, publicReadLimiter, qrLimiter, writeApiLimiter } = require("../../../middleware/rateLimiter");
const { validateBody, validateParams, z, uuidSchema } = require("../../../middleware/validate");
const {
    residentQrSchema,
    createVisitorPassSchema,
    scanPassSchema,
    confirmScanSchema,
    manualVisitorSchema,
    handoverSchema,
    visitorRequestCreateSchema,
    visitorDecisionSchema,
} = require("../schemas/society-help.schema");
const passIdParamSchema = z.object({ passId: uuidSchema });
const logIdParamSchema = z.object({ logId: uuidSchema });
const handoverIdParamSchema = z.object({ handoverId: uuidSchema });
const requestIdParamSchema = z.object({ requestId: uuidSchema });
const router = (0, express_1.Router)();
router.get('/passes/code/:passCode', publicReadLimiter, gate_controller_1.getVisitorPassByCodeHandler);
router.use(auth_1.authenticate);
router.get('/passes/family', gate_controller_1.getMyFamilyPassHandler);
router.post('/passes/resident-qr', qrLimiter, validateBody(residentQrSchema), gate_controller_1.generateResidentQrHandler);
router.get('/passes/president', gate_controller_1.getMyPresidentPassHandler);
router.get('/passes/provider', gate_controller_1.getMyProviderPassHandler);
router.get('/passes/my-passes', gate_controller_1.listMyPassesHandler);
router.post('/passes/visitor', visitorEntryLimiter, validateBody(createVisitorPassSchema), gate_controller_1.createVisitorPassHandler);
router.post('/passes/:passId/revoke', writeApiLimiter, validateParams(passIdParamSchema), gate_controller_1.revokePassHandler);
router.post('/scan', visitorEntryLimiter, (0, requireRole_1.requireRole)('guard', 'president'), validateBody(scanPassSchema), gate_controller_1.scanPassHandler);
router.post('/scan/confirm', visitorEntryLimiter, (0, requireRole_1.requireRole)('guard', 'president'), validateBody(confirmScanSchema), gate_controller_1.confirmScanHandler);
router.get('/scan/logs', (0, requireRole_1.requireRole)('guard', 'president'), gate_controller_1.getGateScanLogsHandler);
router.get('/dashboard', (0, requireRole_1.requireRole)('guard', 'president'), gate_controller_1.getLiveDashboardHandler);
router.post('/manual-visitor', visitorEntryLimiter, (0, requireRole_1.requireRole)('guard', 'president'), validateBody(manualVisitorSchema), gate_controller_1.logManualVisitorHandler);
router.post('/manual-visitor/:logId/exit', writeApiLimiter, (0, requireRole_1.requireRole)('guard', 'president'), validateParams(logIdParamSchema), gate_controller_1.markManualVisitorExitHandler);
router.get('/inside', (0, requireRole_1.requireRole)('guard', 'president'), gate_controller_1.getCurrentlyInsideHandler);
router.get('/handover', (0, requireRole_1.requireRole)('guard', 'president'), gate_controller_1.getHandoversHandler);
router.post('/handover', writeApiLimiter, (0, requireRole_1.requireRole)('guard', 'president'), validateBody(handoverSchema), gate_controller_1.recordHandoverHandler);
router.post('/handover/:handoverId/read', writeApiLimiter, (0, requireRole_1.requireRole)('guard', 'president'), validateParams(handoverIdParamSchema), gate_controller_1.markHandoverReadHandler);
router.post('/visitor-requests', visitorEntryLimiter, (0, requireRole_1.requireRole)('guard', 'president'), validateBody(visitorRequestCreateSchema), gate_controller_1.createVisitorApprovalRequestHandler);
router.get('/visitor-requests', (0, requireRole_1.requireRole)('guard', 'resident', 'secondary_member', 'president'), gate_controller_1.listVisitorRequestsHandler);
router.get('/visitor-requests/:requestId', (0, requireRole_1.requireRole)('guard', 'resident', 'secondary_member', 'president'), validateParams(requestIdParamSchema), gate_controller_1.getVisitorRequestDetailHandler);
router.post('/visitor-requests/:requestId/approve', writeApiLimiter, (0, requireRole_1.requireRole)('resident', 'secondary_member', 'president'), validateParams(requestIdParamSchema), validateBody(visitorDecisionSchema), gate_controller_1.approveVisitorRequestHandler);
router.post('/visitor-requests/:requestId/reject', writeApiLimiter, (0, requireRole_1.requireRole)('resident', 'secondary_member', 'president'), validateParams(requestIdParamSchema), validateBody(visitorDecisionSchema), gate_controller_1.rejectVisitorRequestHandler);
router.post('/visitor-requests/:requestId/entry', visitorEntryLimiter, (0, requireRole_1.requireRole)('guard', 'president'), validateParams(requestIdParamSchema), gate_controller_1.confirmVisitorEntryHandler);
router.post('/visitor-requests/:requestId/exit', writeApiLimiter, (0, requireRole_1.requireRole)('guard', 'president'), validateParams(requestIdParamSchema), gate_controller_1.confirmVisitorExitHandler);
router.post('/visitor-requests/:requestId/override', visitorEntryLimiter, (0, requireRole_1.requireRole)('guard', 'president'), validateParams(requestIdParamSchema), validateBody(visitorDecisionSchema), gate_controller_1.emergencyOverrideVisitorHandler);
exports.default = router;
