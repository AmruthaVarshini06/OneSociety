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
exports.dispatchOrder = dispatchOrder;
exports.getDeliveryManifest = getDeliveryManifest;
exports.acceptGateManifest = acceptGateManifest;
exports.getGatePickups = getGatePickups;
exports.getMyDeliveryPass = getMyDeliveryPass;
exports.verifyDeliveryQr = verifyDeliveryQr;
exports.requestOtpFallback = requestOtpFallback;
exports.verifyOtpFallback = verifyOtpFallback;
const delivery_schema_1 = require("./delivery.schema");
const svc = __importStar(require("./delivery.service"));
async function dispatchOrder(req, res) {
    const data = delivery_schema_1.dispatchOrderSchema.parse(req.body);
    const result = await svc.dispatchOrder(req.params.orderId, req.user.userId, req.user.societyId, data, req.user.role);
    res.status(201).json({ message: 'Order dispatched and passes generated', ...result });
}
async function getDeliveryManifest(req, res) {
    const result = await svc.getDeliveryManifest(req.params.orderId, req.user.societyId);
    res.json(result);
}
async function acceptGateManifest(req, res) {
    const data = delivery_schema_1.gateAcceptSchema.parse(req.body);
    const manifest = await svc.acceptGateManifest(req.params.orderId, req.user.userId, req.user.societyId, data);
    res.json({ message: 'Manifest accepted at gate', manifest });
}
async function getGatePickups(req, res) {
    const result = await svc.getGatePickups(req.params.orderId, req.user.societyId);
    res.json(result);
}
async function getMyDeliveryPass(req, res) {
    const pass = await svc.getMyDeliveryPass(req.params.orderId, req.user.userId);
    res.json({ pass: pass ?? null });
}
async function verifyDeliveryQr(req, res) {
    const data = delivery_schema_1.verifyQrSchema.parse(req.body);
    const result = await svc.verifyDeliveryQr(req.params.orderId, data.qrToken, req.user.userId, req.user.societyId);
    res.json({ message: 'Delivery verified successfully', pass: result.pass, allDelivered: result.allDelivered });
}
async function requestOtpFallback(req, res) {
    const data = delivery_schema_1.requestOtpSchema.parse(req.body);
    const result = await svc.requestOtpFallback(req.params.orderId, data.flatId, req.user.societyId);
    res.json(result);
}
async function verifyOtpFallback(req, res) {
    const data = delivery_schema_1.verifyOtpSchema.parse(req.body);
    const result = await svc.verifyOtpFallback(req.params.orderId, data.flatId, data.otp, req.user.userId, req.user.societyId);
    res.json({ message: 'Delivery verified via OTP override', pass: result.pass, allDelivered: result.allDelivered });
}
