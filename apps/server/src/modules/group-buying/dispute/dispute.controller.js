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
exports.reportIssue = reportIssue;
exports.listIssues = listIssues;
exports.supplierRespondIssue = supplierRespondIssue;
exports.escalateIssue = escalateIssue;
exports.presidentResolveIssue = presidentResolveIssue;
exports.submitRating = submitRating;
exports.getMyRating = getMyRating;
exports.settleOrderEscrow = settleOrderEscrow;
const dispute_schema_1 = require("./dispute.schema");
const svc = __importStar(require("./dispute.service"));
async function reportIssue(req, res) {
    const data = dispute_schema_1.createIssueSchema.parse(req.body);
    const issue = await svc.reportIssue(req.params.orderId, req.user.userId, req.user.societyId, data);
    res.status(201).json({ message: 'Issue reported', issue });
}
async function listIssues(req, res) {
    const issues = await svc.listIssues(req.params.orderId, req.user.societyId, req.user.role, req.user.userId);
    res.json({ issues });
}
async function supplierRespondIssue(req, res) {
    const data = dispute_schema_1.supplierResponseSchema.parse(req.body);
    const issue = await svc.supplierRespondIssue(req.params.issueId, req.user.userId, req.user.societyId, data);
    res.json({ message: 'Supplier responded to issue', issue });
}
async function escalateIssue(req, res) {
    const issue = await svc.escalateIssue(req.params.issueId, req.user.userId, req.user.societyId);
    res.json({ message: 'Issue escalated to President', issue });
}
async function presidentResolveIssue(req, res) {
    const data = dispute_schema_1.presidentResolutionSchema.parse(req.body);
    const issue = await svc.presidentResolveIssue(req.params.issueId, req.user.userId, req.user.societyId, data);
    res.json({ message: 'President resolved issue', issue });
}
async function submitRating(req, res) {
    const data = dispute_schema_1.submitRatingSchema.parse(req.body);
    const rating = await svc.submitRating(req.params.orderId, req.user.userId, req.user.societyId, data);
    res.status(201).json({ message: 'Rating submitted', rating });
}
async function getMyRating(req, res) {
    const rating = await svc.getMyRating(req.params.orderId, req.user.userId);
    res.json({ rating: rating ?? null });
}
async function settleOrderEscrow(req, res) {
    const summary = await svc.settleOrderEscrow(req.params.orderId, req.user.userId, req.user.societyId);
    res.json({ message: 'Escrow settlement completed and order marked COMPLETED', ...summary });
}
