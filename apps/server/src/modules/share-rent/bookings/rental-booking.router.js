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
const bookingController = __importStar(require("./rental-booking.controller"));
const { paymentLimiter, writeApiLimiter } = require("../../../middleware/rateLimiter");
const router = (0, express_1.Router)();
const auth = [auth_1.authenticate, (0, requireRole_1.requireRole)('resident', 'president')];
const residentOnly = [auth_1.authenticate, (0, requireRole_1.requireRole)('resident')];
router.post('/preview', ...residentOnly, bookingController.previewBooking);
router.get('/', ...auth, bookingController.listBookings);
router.get('/:id/receipt', ...auth, bookingController.downloadBookingReceipt);
router.get('/:id', ...auth, bookingController.getBookingById);
router.post('/', ...residentOnly, writeApiLimiter, bookingController.createBooking);
router.post('/:id/create-order', ...residentOnly, paymentLimiter, bookingController.createBookingOrder);
router.post('/:id/pay', ...residentOnly, paymentLimiter, bookingController.payBooking);
router.post('/:id/cancel', ...residentOnly, writeApiLimiter, bookingController.cancelBooking);
router.post('/:id/pickup-photos', ...residentOnly, writeApiLimiter, bookingController.uploadPickupPhotos);
router.post('/:id/confirm-handover', ...residentOnly, writeApiLimiter, bookingController.confirmHandover);
router.post('/:id/request-extension', ...residentOnly, writeApiLimiter, bookingController.requestExtension);
router.post('/:id/respond-extension', ...residentOnly, writeApiLimiter, bookingController.respondExtension);
router.post('/:id/pay-extension', ...residentOnly, paymentLimiter, bookingController.payExtension);
router.post('/:id/return-photos', ...residentOnly, writeApiLimiter, bookingController.uploadReturnPhotos);
router.get('/:id/return-summary', ...residentOnly, bookingController.calculateReturnSummary);
router.post('/:id/confirm-return', ...residentOnly, writeApiLimiter, bookingController.confirmReturn);
router.post('/:id/pay-overtime', ...residentOnly, paymentLimiter, bookingController.payOvertime);
router.post('/:id/renter-confirm', ...residentOnly, writeApiLimiter, bookingController.renterConfirmReturn);
router.post('/:id/settle', ...residentOnly, writeApiLimiter, bookingController.settleBooking);
router.post('/:id/respond', ...residentOnly, bookingController.respondToBooking);
exports.default = router;
