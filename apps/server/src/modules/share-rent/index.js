"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const rental_item_router_1 = __importDefault(require("./items/rental-item.router"));
const item_request_router_1 = __importDefault(require("./requests/item-request.router"));
const rental_booking_router_1 = __importDefault(require("./bookings/rental-booking.router"));
const rental_dispute_router_1 = __importDefault(require("./disputes/rental-dispute.router"));
const rental_rating_router_1 = __importDefault(require("./ratings/rental-rating.router"));
const router = (0, express_1.Router)();
router.use('/items', rental_item_router_1.default);
router.use('/requests', item_request_router_1.default);
router.use('/bookings', rental_booking_router_1.default);
router.use('/disputes', rental_dispute_router_1.default);
router.use('/ratings', rental_rating_router_1.default);
exports.default = router;
