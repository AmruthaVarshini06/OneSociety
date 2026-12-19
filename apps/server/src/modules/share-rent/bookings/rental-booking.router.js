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
const router = (0, express_1.Router)();
const auth = [auth_1.authenticate, (0, requireRole_1.requireRole)('resident', 'president')];
const residentOnly = [auth_1.authenticate, (0, requireRole_1.requireRole)('resident')];
router.post('/preview', ...residentOnly, bookingController.previewBooking);
router.get('/', ...auth, bookingController.listBookings);
router.get('/:id', ...auth, bookingController.getBookingById);
router.post('/', ...residentOnly, bookingController.createBooking);
router.post('/:id/create-order', ...residentOnly, bookingController.createBookingOrder);
router.post('/:id/pay', ...residentOnly, bookingController.payBooking);
router.post('/:id/cancel', ...residentOnly, bookingController.cancelBooking);
router.post('/:id/pickup-photos', ...residentOnly, bookingController.uploadPickupPhotos);
router.post('/:id/confirm-handover', ...residentOnly, bookingController.confirmHandover);
router.post('/:id/request-extension', ...residentOnly, bookingController.requestExtension);
router.post('/:id/respond-extension', ...residentOnly, bookingController.respondExtension);
router.post('/:id/pay-extension', ...residentOnly, bookingController.payExtension);
router.post('/:id/return-photos', ...residentOnly, bookingController.uploadReturnPhotos);
router.get('/:id/return-summary', ...residentOnly, bookingController.calculateReturnSummary);
router.post('/:id/confirm-return', ...residentOnly, bookingController.confirmReturn);
router.post('/:id/pay-overtime', ...residentOnly, bookingController.payOvertime);
router.post('/:id/renter-confirm', ...residentOnly, bookingController.renterConfirmReturn);
router.post('/:id/settle', ...residentOnly, bookingController.settleBooking);
router.post('/:id/respond', ...residentOnly, bookingController.respondToBooking);
exports.default = router;
