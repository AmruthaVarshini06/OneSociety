"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../middleware/auth");
const { requireRole } = require("../../middleware/requireRole");
const salary_controller_1 = require("./salary.controller");
const { paymentLimiter } = require("../../middleware/rateLimiter");
const { validateBody, validateParams, idParamSchema } = require("../../middleware/validate");
const { recordWatchmanSalarySchema } = require("./salary.schema");

const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.post('/watchman', requireRole('president'), paymentLimiter, validateBody(recordWatchmanSalarySchema), salary_controller_1.recordWatchmanSalaryHandler);
router.get('/guard', salary_controller_1.getGuardSalaryRecordsHandler);
router.get('/records/:id/receipt', validateParams(idParamSchema), salary_controller_1.downloadSalaryReceiptHandler);
router.get('/guards', salary_controller_1.getSocietyGuardsHandler);
exports.default = router;
