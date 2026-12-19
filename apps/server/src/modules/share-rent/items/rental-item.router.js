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
const rentalItemController = __importStar(require("./rental-item.controller"));
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const router = (0, express_1.Router)();
router.get('/catalog', auth_1.authenticate, (0, requireRole_1.requireRole)('resident', 'president'), rentalItemController.getCatalog);
router.post('/verify-price', auth_1.authenticate, (0, requireRole_1.requireRole)('resident', 'president'), rentalItemController.verifyPrice);
router.get('/', auth_1.authenticate, (0, requireRole_1.requireRole)('resident', 'president'), rentalItemController.listItems);
router.post('/', auth_1.authenticate, (0, requireRole_1.requireRole)('resident'), writeApiLimiter, rentalItemController.createItem);
router.get('/my-items', auth_1.authenticate, (0, requireRole_1.requireRole)('resident'), rentalItemController.getMyItems);
router.get('/pending-reviews', auth_1.authenticate, (0, requireRole_1.requireRole)('president'), rentalItemController.listPendingReviews);
router.post('/:id/review', auth_1.authenticate, (0, requireRole_1.requireRole)('president'), writeApiLimiter, rentalItemController.presidentReviewItem);
router.get('/:id', auth_1.authenticate, (0, requireRole_1.requireRole)('resident', 'president'), rentalItemController.getItemById);
router.patch('/:id', auth_1.authenticate, (0, requireRole_1.requireRole)('resident'), writeApiLimiter, rentalItemController.updateItem);
router.patch('/:id/availability', auth_1.authenticate, (0, requireRole_1.requireRole)('resident'), writeApiLimiter, rentalItemController.toggleAvailability);
router.post('/:id/escalate', auth_1.authenticate, (0, requireRole_1.requireRole)('resident'), writeApiLimiter, rentalItemController.escalateItem);
router.delete('/:id', auth_1.authenticate, (0, requireRole_1.requireRole)('resident', 'president'), writeApiLimiter, rentalItemController.deleteItem);
exports.default = router;
