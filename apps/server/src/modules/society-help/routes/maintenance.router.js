"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../../middleware/auth");
const maintenance_controller_1 = require("../controllers/maintenance.controller");
const salary_controller_1 = require("../../salary/salary.controller");
const { paymentLimiter, writeApiLimiter } = require("../../../middleware/rateLimiter");
const { validateBody, validateParams, z, uuidSchema } = require("../../../middleware/validate");
const {
    payDueSchema,
    verifyDuePaymentSchema,
    offlineDuePaymentSchema,
    recordExpenseSchema,
    recordIncomeSchema,
    linkComplaintExpenseSchema,
    expenseQuerySchema,
    expenseReplySchema,
} = require("../schemas/society-help.schema");
const { recordWatchmanSalarySchema } = require("../../salary/salary.schema");
const dueIdParamSchema = z.object({ dueId: uuidSchema });
const ledgerEntryIdParamSchema = z.object({ ledgerEntryId: uuidSchema });
const queryIdParamSchema = z.object({ queryId: uuidSchema });
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.get('/plan', maintenance_controller_1.getPlanHandler);
router.get('/accounts', maintenance_controller_1.getAccountsDashboardHandler);
router.get('/statement', maintenance_controller_1.downloadMonthlyStatementHandler);
router.get('/dues', maintenance_controller_1.getDuesHandler);
router.post('/dues/:dueId/pay', paymentLimiter, validateParams(dueIdParamSchema), validateBody(payDueSchema), maintenance_controller_1.payDueInAppHandler);
router.post('/dues/:dueId/create-order', paymentLimiter, validateParams(dueIdParamSchema), maintenance_controller_1.createDueOrderHandler);
router.post('/dues/:dueId/verify-payment', paymentLimiter, validateParams(dueIdParamSchema), validateBody(verifyDuePaymentSchema), maintenance_controller_1.verifyDuePaymentHandler);
router.get('/dues/:dueId/receipt', validateParams(dueIdParamSchema), maintenance_controller_1.downloadDueReceiptHandler);
router.post('/dues/:dueId/offline', paymentLimiter, validateParams(dueIdParamSchema), validateBody(offlineDuePaymentSchema), maintenance_controller_1.recordOfflineDuePaymentHandler);
router.post('/expenses', writeApiLimiter, validateBody(recordExpenseSchema), maintenance_controller_1.recordExpenseHandler);
router.post('/incomes', writeApiLimiter, validateBody(recordIncomeSchema), maintenance_controller_1.recordOtherIncomeHandler);
router.post('/expenses/link-complaint', writeApiLimiter, validateBody(linkComplaintExpenseSchema), maintenance_controller_1.linkComplaintExpenseHandler);
router.post('/payroll/watchman', paymentLimiter, validateBody(recordWatchmanSalarySchema), salary_controller_1.recordWatchmanSalaryHandler);
router.get('/payroll/guard', salary_controller_1.getGuardSalaryRecordsHandler);
router.post('/ledger/:ledgerEntryId/query', writeApiLimiter, validateParams(ledgerEntryIdParamSchema), validateBody(expenseQuerySchema), maintenance_controller_1.raiseExpenseQueryHandler);
router.get('/ledger/:ledgerEntryId/queries', validateParams(ledgerEntryIdParamSchema), maintenance_controller_1.getQueriesForEntryHandler);
router.post('/queries/:queryId/reply', writeApiLimiter, validateParams(queryIdParamSchema), validateBody(expenseReplySchema), maintenance_controller_1.replyExpenseQueryHandler);
exports.default = router;
