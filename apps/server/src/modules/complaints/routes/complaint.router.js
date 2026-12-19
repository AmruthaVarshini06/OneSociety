"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../../middleware/auth");
const complaint_controller_1 = require("../controllers/complaint.controller");
const { complaintLimiter, writeApiLimiter } = require("../../../middleware/rateLimiter");
const { validateBody, validateParams, idParamSchema } = require("../../../middleware/validate");
const {
    scopeCheckSchema,
    similarComplaintsSchema,
    submitComplaintSchema,
    editComplaintSchema,
    reasonSchema,
    reopenClusterSchema,
} = require("../schemas/complaint.schema");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.post('/scope-check', writeApiLimiter, validateBody(scopeCheckSchema), complaint_controller_1.checkScopeHandler);
router.post('/similar', writeApiLimiter, validateBody(similarComplaintsSchema), complaint_controller_1.getSimilarHandler);
router.post('/', complaintLimiter, validateBody(submitComplaintSchema), complaint_controller_1.submitComplaintHandler);
router.get('/feed', complaint_controller_1.getFeedHandler);
router.get('/cluster/:id', validateParams(idParamSchema), complaint_controller_1.getClusterDetailsHandler);
router.put('/:id/edit', writeApiLimiter, validateParams(idParamSchema), validateBody(editComplaintSchema), complaint_controller_1.editComplaintHandler);
router.post('/:id/withdraw', writeApiLimiter, validateParams(idParamSchema), validateBody(reasonSchema), complaint_controller_1.withdrawComplaintHandler);
router.post('/cluster/:id/reopen', writeApiLimiter, validateParams(idParamSchema), validateBody(reopenClusterSchema), complaint_controller_1.reopenIssueHandler);
router.post('/cluster/:id/confirm-fixed', writeApiLimiter, validateParams(idParamSchema), complaint_controller_1.confirmFixedHandler);
exports.default = router;
