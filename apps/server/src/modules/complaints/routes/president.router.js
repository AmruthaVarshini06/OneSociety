"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../../middleware/auth");
const requireRole_1 = require("../../../middleware/requireRole");
const president_controller_1 = require("../controllers/president.controller");
const { paymentLimiter, writeApiLimiter } = require("../../../middleware/rateLimiter");
const { validateBody, validateParams, idParamSchema } = require("../../../middleware/validate");
const {
    markContactedSchema,
    workInProgressSchema,
    progressUpdateSchema,
    markSolvedSchema,
    recordCostSchema,
    recordComplaintPaymentSchema,
    outOfScopeSchema,
    overridePrioritySchema,
    mergeClustersSchema,
    splitClusterSchema,
    reasonSchema,
} = require("../schemas/complaint.schema");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.use((0, requireRole_1.requireRole)('president'));
router.get('/dashboard', president_controller_1.getDashboardMetricsHandler);
router.get('/reports', president_controller_1.getReportsHandler);
router.post('/cluster/:id/contacted', writeApiLimiter, validateParams(idParamSchema), validateBody(markContactedSchema), president_controller_1.markContactedHandler);
router.post('/cluster/:id/work-in-progress', writeApiLimiter, validateParams(idParamSchema), validateBody(workInProgressSchema), president_controller_1.startWorkInProgressHandler);
router.post('/cluster/:id/progress-update', writeApiLimiter, validateParams(idParamSchema), validateBody(progressUpdateSchema), president_controller_1.addProgressUpdateHandler);
router.post('/cluster/:id/solved', writeApiLimiter, validateParams(idParamSchema), validateBody(markSolvedSchema), president_controller_1.markSolvedHandler);
router.post('/cluster/:id/cost', writeApiLimiter, validateParams(idParamSchema), validateBody(recordCostSchema), president_controller_1.recordCostHandler);
router.post('/cluster/:id/payment', paymentLimiter, validateParams(idParamSchema), validateBody(recordComplaintPaymentSchema), president_controller_1.recordPaymentHandler);
router.post('/cluster/:id/out-of-scope', writeApiLimiter, validateParams(idParamSchema), validateBody(outOfScopeSchema), president_controller_1.markOutOfScopeHandler);
router.post('/cluster/:id/override-priority', writeApiLimiter, validateParams(idParamSchema), validateBody(overridePrioritySchema), president_controller_1.overridePriorityHandler);
router.post('/merge', writeApiLimiter, validateBody(mergeClustersSchema), president_controller_1.mergeClustersHandler);
router.post('/split', writeApiLimiter, validateBody(splitClusterSchema), president_controller_1.splitClusterHandler);
router.post('/complaint/:id/spam', writeApiLimiter, validateParams(idParamSchema), validateBody(reasonSchema.partial()), president_controller_1.hideSpamHandler);
exports.default = router;
