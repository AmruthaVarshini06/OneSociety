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
exports.createDispute = createDispute;
exports.respondToDispute = respondToDispute;
exports.escalateDispute = escalateDispute;
exports.resolveDisputeByPresident = resolveDisputeByPresident;
exports.getDisputeByBookingId = getDisputeByBookingId;
exports.listPendingDisputes = listPendingDisputes;
const disputeService = __importStar(require("./rental-dispute.service"));
const rental_dispute_schema_1 = require("./rental-dispute.schema");
async function createDispute(req, res) {
    const validated = rental_dispute_schema_1.createDisputeSchema.parse(req.body);
    const dispute = await disputeService.createDispute(req.params.bookingId, req.user.userId, req.user.societyId, validated);
    res.status(201).json({ success: true, data: dispute });
}
async function respondToDispute(req, res) {
    const validated = rental_dispute_schema_1.respondDisputeSchema.parse(req.body);
    const dispute = await disputeService.respondToDispute(req.params.bookingId, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: dispute });
}
async function escalateDispute(req, res) {
    const dispute = await disputeService.escalateDispute(req.params.bookingId, req.user.userId, req.user.societyId);
    res.json({ success: true, data: dispute });
}
async function resolveDisputeByPresident(req, res) {
    const validated = rental_dispute_schema_1.resolvePresidentSchema.parse(req.body);
    const dispute = await disputeService.resolveDisputeByPresident(req.params.bookingId, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: dispute });
}
async function getDisputeByBookingId(req, res) {
    const dispute = await disputeService.getDisputeByBookingId(req.params.bookingId, req.user.userId, req.user.role, req.user.societyId);
    res.json({ success: true, data: dispute });
}
async function listPendingDisputes(req, res) {
    const disputes = await disputeService.listPendingDisputes(req.user.societyId);
    res.json({ success: true, data: disputes });
}
