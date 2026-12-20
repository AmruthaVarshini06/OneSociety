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
exports.openOrder = openOrder;
exports.openPaymentWindow = openPaymentWindow;
exports.closePaymentWindow = closePaymentWindow;
exports.initiatePayment = initiatePayment;
exports.confirmPayment = confirmPayment;
exports.getCommitmentSummary = getCommitmentSummary;
exports.getMyCommitment = getMyCommitment;
exports.downloadMyReceipt = downloadMyReceipt;
const commitment_schema_1 = require("./commitment.schema");
const group_order_schema_1 = require("../group-order/group-order.schema");
const svc = __importStar(require("./commitment.service"));
async function openOrder(req, res) {
    const result = await svc.openOrder(req.params.orderId, req.user.societyId, req.user.userId);
    res.json({ message: 'Group order opened', ...result });
}
async function openPaymentWindow(req, res) {
    const data = group_order_schema_1.openPaymentWindowSchema.parse(req.body);
    const order = await svc.openPaymentWindow(req.params.orderId, req.user.societyId, req.user.userId, data.paymentDeadlineHours);
    res.json({ message: 'Payment window opened', order });
}
async function closePaymentWindow(req, res) {
    const order = await svc.closePaymentWindow(req.params.orderId, req.user.societyId, req.user.userId);
    res.json({ message: 'Payment window closed', order });
}
async function initiatePayment(req, res) {
    const paymentDetails = await svc.initiatePayment(req.params.orderId, req.user.userId, req.user.societyId);
    res.json({ message: 'Payment initiated', ...paymentDetails });
}
async function confirmPayment(req, res) {
    const data = commitment_schema_1.confirmPaymentSchema.parse(req.body);
    const commitment = await svc.confirmPayment(req.params.orderId, req.user.userId, req.user.societyId, data);
    res.json({ message: 'Payment confirmed and escrow hold recorded', commitment });
}
async function getCommitmentSummary(req, res) {
    const summary = await svc.getCommitmentSummary(req.params.orderId, req.user.societyId);
    res.json(summary);
}
async function getMyCommitment(req, res) {
    const commitment = await svc.getMyCommitment(req.params.orderId, req.user.userId);
    res.json({ commitment: commitment ?? null });
}
async function downloadMyReceipt(req, res) {
    const { resolveRequestLang } = require('../../../shared/pdf/pdf-i18n');
    const { sendPdfResponse } = require('../../../shared/pdf/pdf-builder');
    const lang = resolveRequestLang(req);
    const { filename, pdfBuffer } = await svc.getCommitmentReceiptPdf(req.params.orderId, req.user.userId, req.user.societyId, lang);
    sendPdfResponse(res, filename, pdfBuffer);
}
