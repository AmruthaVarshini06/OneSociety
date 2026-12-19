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
const disputeController = __importStar(require("./rental-dispute.controller"));
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const router = (0, express_1.Router)();
const auth = [auth_1.authenticate, (0, requireRole_1.requireRole)('resident', 'president')];
const residentOnly = [auth_1.authenticate, (0, requireRole_1.requireRole)('resident')];
const presidentOnly = [auth_1.authenticate, (0, requireRole_1.requireRole)('president')];
router.get('/pending', ...presidentOnly, disputeController.listPendingDisputes);
router.get('/bookings/:bookingId', ...auth, disputeController.getDisputeByBookingId);
router.post('/bookings/:bookingId', ...residentOnly, writeApiLimiter, disputeController.createDispute);
router.post('/bookings/:bookingId/respond', ...residentOnly, writeApiLimiter, disputeController.respondToDispute);
router.post('/bookings/:bookingId/escalate', ...residentOnly, writeApiLimiter, disputeController.escalateDispute);
router.post('/bookings/:bookingId/resolve-president', ...presidentOnly, writeApiLimiter, disputeController.resolveDisputeByPresident);
exports.default = router;
