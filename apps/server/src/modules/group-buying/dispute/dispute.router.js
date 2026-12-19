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
const requireRole_1 = require("../../../middleware/requireRole");
const ctrl = __importStar(require("./dispute.controller"));
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const router = (0, express_1.Router)({ mergeParams: true });
router.use(auth_1.authenticate);
router.post('/issues', (0, requireRole_1.requireRole)('resident', 'president'), writeApiLimiter, ctrl.reportIssue);
router.get('/issues', (0, requireRole_1.requireRole)('resident', 'supplier', 'president'), ctrl.listIssues);
router.patch('/issues/:issueId/respond', (0, requireRole_1.requireRole)('supplier', 'president'), writeApiLimiter, ctrl.supplierRespondIssue);
router.patch('/issues/:issueId/escalate', (0, requireRole_1.requireRole)('resident', 'president'), writeApiLimiter, ctrl.escalateIssue);
router.patch('/issues/:issueId/resolve-president', (0, requireRole_1.requireRole)('president'), writeApiLimiter, ctrl.presidentResolveIssue);
router.get('/ratings/mine', (0, requireRole_1.requireRole)('resident', 'president'), ctrl.getMyRating);
router.post('/ratings', (0, requireRole_1.requireRole)('resident', 'president'), writeApiLimiter, ctrl.submitRating);
router.post('/settle', (0, requireRole_1.requireRole)('president'), writeApiLimiter, ctrl.settleOrderEscrow);
exports.default = router;
