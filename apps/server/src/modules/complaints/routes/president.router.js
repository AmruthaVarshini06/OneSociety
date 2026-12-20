"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../../middleware/auth");
const requireRole_1 = require("../../../middleware/requireRole");
const president_controller_1 = require("../controllers/president.controller");
const { paymentLimiter, writeApiLimiter } = require("../../../middleware/rateLimiter");
const { z, uuidSchema, validateBody, validateParams, idParamSchema } = require("../../../middleware/validate");
const {
    markContactedSchema,
    workInProgressSchema,
    progressUpdateSchema,
    markSolvedSchema,
    recordCostSchema,
    createComplaintPaymentOrderSchema,
    recordComplaintPaymentSchema,
    outOfScopeSchema,
    overridePrioritySchema,
    mergeClustersSchema,
    splitClusterSchema,
    registerCategoryProviderSchema,
    updateCategoryProviderSchema,
    updateSlaConfigSchema,
    correctAiCategorySchema,
    reasonSchema,
} = require("../schemas/complaint.schema");
const userIdParamSchema = z.object({ userId: uuidSchema });
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.use((0, requireRole_1.requireRole)('president'));
router.get('/dashboard', president_controller_1.getDashboardMetricsHandler);
router.get('/reports', president_controller_1.getReportsHandler);
router.get('/reports/pdf', president_controller_1.downloadReportsPdfHandler);
router.get('/service-providers', president_controller_1.listServiceProvidersHandler);
router.post('/service-providers', writeApiLimiter, validateBody(registerCategoryProviderSchema), president_controller_1.registerServiceProviderHandler);
router.patch('/service-providers/:userId', writeApiLimiter, validateParams(userIdParamSchema), validateBody(updateCategoryProviderSchema), president_controller_1.updateServiceProviderHandler);
router.get('/sla-configs', president_controller_1.getSlaConfigsHandler);
router.put('/sla-configs/:category', writeApiLimiter, validateBody(updateSlaConfigSchema), president_controller_1.updateSlaConfigHandler);
router.post('/sla/check-now', writeApiLimiter, president_controller_1.runSlaCheckNowHandler);
router.get('/sla/escalations', president_controller_1.getEscalationHistoryHandler);
router.post('/cluster/:id/correct-category', writeApiLimiter, validateParams(idParamSchema), validateBody(correctAiCategorySchema), president_controller_1.correctAiCategoryHandler);
router.get('/ai/evaluate', president_controller_1.evaluateAiClassifierHandler);
router.post('/ai/evaluate', writeApiLimiter, president_controller_1.evaluateAiClassifierHandler);
router.post('/cluster/:id/contacted', writeApiLimiter, validateParams(idParamSchema), validateBody(markContactedSchema), president_controller_1.markContactedHandler);
router.post('/cluster/:id/work-in-progress', writeApiLimiter, validateParams(idParamSchema), validateBody(workInProgressSchema), president_controller_1.startWorkInProgressHandler);
router.post('/cluster/:id/progress-update', writeApiLimiter, validateParams(idParamSchema), validateBody(progressUpdateSchema), president_controller_1.addProgressUpdateHandler);
router.post('/cluster/:id/solved', writeApiLimiter, validateParams(idParamSchema), validateBody(markSolvedSchema), president_controller_1.markSolvedHandler);
router.post('/cluster/:id/cost', writeApiLimiter, validateParams(idParamSchema), validateBody(recordCostSchema), president_controller_1.recordCostHandler);
router.post('/cluster/:id/payment-order', paymentLimiter, validateParams(idParamSchema), validateBody(createComplaintPaymentOrderSchema), president_controller_1.createPaymentOrderHandler);
router.post('/cluster/:id/payment', paymentLimiter, validateParams(idParamSchema), validateBody(recordComplaintPaymentSchema), president_controller_1.recordPaymentHandler);
router.post('/cluster/:id/out-of-scope', writeApiLimiter, validateParams(idParamSchema), validateBody(outOfScopeSchema), president_controller_1.markOutOfScopeHandler);
router.post('/cluster/:id/override-priority', writeApiLimiter, validateParams(idParamSchema), validateBody(overridePrioritySchema), president_controller_1.overridePriorityHandler);
router.post('/merge', writeApiLimiter, validateBody(mergeClustersSchema), president_controller_1.mergeClustersHandler);
router.post('/split', writeApiLimiter, validateBody(splitClusterSchema), president_controller_1.splitClusterHandler);
router.post('/complaint/:id/spam', writeApiLimiter, validateParams(idParamSchema), validateBody(reasonSchema.partial()), president_controller_1.hideSpamHandler);
exports.default = router;
