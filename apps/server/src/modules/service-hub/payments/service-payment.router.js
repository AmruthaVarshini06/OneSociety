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
const express_1 = require("express");
const auth_1 = require("../../../middleware/auth");
const svc = __importStar(require("./service-payment.service"));
const { paymentLimiter } = require("../../../middleware/rateLimiter");
const { validateBody, validateParams, idParamSchema } = require("../../../middleware/validate");
const { servicePaymentSchema } = require("../schemas/service-hub.schema");
const router = (0, express_1.Router)();
router.get('/earnings', auth_1.authenticate, async (req, res) => {
    const earnings = await svc.getProviderEarnings(req.user.userId);
    res.json(earnings);
});
router.get('/', auth_1.authenticate, async (req, res) => {
    const { userId, role } = req.user;
    if (['provider_external', 'maid_external', 'tutor_external', 'provider_internal'].includes(role)) {
        const earnings = await svc.getProviderEarnings(userId);
        return res.json(earnings);
    }
    const payments = await svc.getSeekerPayments(userId);
    res.json(payments);
});
router.post('/:id/create-order', auth_1.authenticate, paymentLimiter, validateParams(idParamSchema), async (req, res) => {
    const order = await svc.createServicePaymentOrder(req.params.id, req.user.userId);
    res.json(order);
});
router.post('/:id/pay', auth_1.authenticate, paymentLimiter, validateParams(idParamSchema), validateBody(servicePaymentSchema), async (req, res) => {
    const { amountPaise, mode, offlineReference, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
    const payment = await svc.recordPayment(req.params.id, req.user.userId, Number(amountPaise), mode, offlineReference, {
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
    });
    res.json(payment);
});
router.post('/:id/confirm-receipt', auth_1.authenticate, async (req, res) => {
    const payment = await svc.confirmReceipt(req.params.id, req.user.userId);
    res.json(payment);
});
router.get('/:id/receipt', auth_1.authenticate, validateParams(idParamSchema), async (req, res) => {
    const { resolveRequestLang } = require('../../../shared/pdf/pdf-i18n');
    const { sendPdfResponse } = require('../../../shared/pdf/pdf-builder');
    const lang = resolveRequestLang(req);
    const { filename, pdfBuffer } = await svc.getServicePaymentReceiptPdf(req.params.id, req.user.userId, req.user.societyId, req.user.role, lang);
    sendPdfResponse(res, filename, pdfBuffer);
});
exports.default = router;
