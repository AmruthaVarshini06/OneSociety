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
const itemRequestController = __importStar(require("./item-request.controller"));
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const router = (0, express_1.Router)();
const auth = [auth_1.authenticate, (0, requireRole_1.requireRole)('resident', 'president')];
const residentOnly = [auth_1.authenticate, (0, requireRole_1.requireRole)('resident')];
router.post('/', ...residentOnly, writeApiLimiter, itemRequestController.createRequest);
router.get('/', ...auth, itemRequestController.listRequests);
router.get('/mine', ...residentOnly, itemRequestController.getMyRequests);
router.get('/:id', ...auth, itemRequestController.getRequestById);
router.patch('/:id', ...residentOnly, writeApiLimiter, itemRequestController.updateRequest);
router.post('/:id/dismiss', ...residentOnly, writeApiLimiter, itemRequestController.dismissRequest);
router.post('/:id/cancel', ...residentOnly, writeApiLimiter, itemRequestController.cancelRequest);
router.post('/:id/offers', ...residentOnly, writeApiLimiter, itemRequestController.makeOffer);
router.post('/:id/offers/:offerId/accept', ...residentOnly, writeApiLimiter, itemRequestController.acceptOffer);
router.delete('/:id/offers/:offerId', ...residentOnly, writeApiLimiter, itemRequestController.withdrawOffer);
exports.default = router;
