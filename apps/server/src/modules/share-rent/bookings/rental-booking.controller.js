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
exports.previewBooking = previewBooking;
exports.createBooking = createBooking;
exports.respondToBooking = respondToBooking;
exports.createBookingOrder = createBookingOrder;
exports.payBooking = payBooking;
exports.cancelBooking = cancelBooking;
exports.listBookings = listBookings;
exports.getBookingById = getBookingById;
exports.uploadPickupPhotos = uploadPickupPhotos;
exports.confirmHandover = confirmHandover;
exports.requestExtension = requestExtension;
exports.respondExtension = respondExtension;
exports.payExtension = payExtension;
exports.uploadReturnPhotos = uploadReturnPhotos;
exports.calculateReturnSummary = calculateReturnSummary;
exports.confirmReturn = confirmReturn;
exports.payOvertime = payOvertime;
exports.renterConfirmReturn = renterConfirmReturn;
exports.settleBooking = settleBooking;
exports.downloadBookingReceipt = downloadBookingReceipt;
const bookingService = __importStar(require("./rental-booking.service"));
const rental_booking_schema_1 = require("./rental-booking.schema");
async function previewBooking(req, res) {
    const { itemId, billingUnit, bookedUnits } = req.body;
    if (!itemId || !billingUnit || !bookedUnits) {
        res.status(400).json({ success: false, message: 'itemId, billingUnit, bookedUnits required' });
        return;
    }
    const result = await bookingService.previewBooking(itemId, billingUnit, Number(bookedUnits), req.user.societyId);
    res.json({ success: true, data: result });
}
async function createBooking(req, res) {
    const validated = rental_booking_schema_1.createBookingSchema.parse(req.body);
    const booking = await bookingService.createBooking(validated, req.user.userId, req.user.societyId);
    res.status(201).json({ success: true, data: booking });
}
async function respondToBooking(req, res) {
    const validated = rental_booking_schema_1.respondBookingSchema.parse(req.body);
    const booking = await bookingService.respondToBooking(req.params.id, req.user.userId, validated);
    res.json({ success: true, data: booking });
}
async function createBookingOrder(req, res) {
    const order = await bookingService.createBookingPaymentOrder(req.params.id, req.user.userId);
    res.json({ success: true, data: order });
}
async function payBooking(req, res) {
    const raw = req.body || {};
    const booking = await bookingService.payBooking(req.params.id, req.user.userId, raw);
    res.json({ success: true, data: booking });
}
async function cancelBooking(req, res) {
    const booking = await bookingService.cancelBooking(req.params.id, req.user.userId, req.user.societyId);
    res.json({ success: true, data: booking });
}
async function listBookings(req, res) {
    const query = rental_booking_schema_1.listBookingsQuerySchema.parse(req.query);
    const result = await bookingService.listBookings(req.user.userId, query);
    res.json({ success: true, data: result });
}
async function getBookingById(req, res) {
    const booking = await bookingService.getBookingById(req.params.id, req.user.userId, req.user.role, req.user.societyId);
    res.json({ success: true, data: booking });
}
async function uploadPickupPhotos(req, res) {
    const validated = rental_booking_schema_1.uploadPickupPhotosSchema.parse(req.body);
    const booking = await bookingService.uploadPickupPhotos(req.params.id, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: booking });
}
async function confirmHandover(req, res) {
    const validated = rental_booking_schema_1.confirmHandoverSchema.parse(req.body);
    const booking = await bookingService.confirmHandover(req.params.id, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: booking });
}
async function requestExtension(req, res) {
    const validated = rental_booking_schema_1.requestExtensionSchema.parse(req.body);
    const booking = await bookingService.requestExtension(req.params.id, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: booking });
}
async function respondExtension(req, res) {
    const validated = rental_booking_schema_1.respondExtensionSchema.parse(req.body);
    const booking = await bookingService.respondExtension(req.params.id, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: booking });
}
async function payExtension(req, res) {
    const validated = rental_booking_schema_1.payExtensionSchema.parse(req.body);
    const booking = await bookingService.payExtension(req.params.id, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: booking });
}
async function uploadReturnPhotos(req, res) {
    const validated = rental_booking_schema_1.uploadReturnPhotosSchema.parse(req.body);
    const booking = await bookingService.uploadReturnPhotos(req.params.id, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: booking });
}
async function calculateReturnSummary(req, res) {
    const result = await bookingService.calculateReturnSummary(req.params.id, req.user.societyId);
    res.json({ success: true, data: result });
}
async function confirmReturn(req, res) {
    const validated = rental_booking_schema_1.confirmReturnSchema.parse(req.body);
    const booking = await bookingService.confirmReturn(req.params.id, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: booking });
}
async function payOvertime(req, res) {
    const validated = rental_booking_schema_1.payOvertimeSchema.parse(req.body);
    const booking = await bookingService.payOvertime(req.params.id, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: booking });
}
async function renterConfirmReturn(req, res) {
    const validated = rental_booking_schema_1.renterConfirmSchema.parse(req.body);
    const booking = await bookingService.renterConfirmReturn(req.params.id, req.user.userId, req.user.societyId, validated);
    res.json({ success: true, data: booking });
}
async function settleBooking(req, res) {
    const booking = await bookingService.settleBooking(req.params.id, req.user.userId, req.user.societyId);
    res.json({ success: true, data: booking });
}
async function downloadBookingReceipt(req, res) {
    const { resolveRequestLang } = require('../../../shared/pdf/pdf-i18n');
    const { sendPdfResponse } = require('../../../shared/pdf/pdf-builder');
    const lang = resolveRequestLang(req);
    const { filename, pdfBuffer } = await bookingService.getBookingReceiptPdf(req.params.id, req.user.userId, req.user.role, req.user.societyId, lang);
    sendPdfResponse(res, filename, pdfBuffer);
}
