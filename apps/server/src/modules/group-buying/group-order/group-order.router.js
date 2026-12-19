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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../../middleware/auth");
const requireRole_1 = require("../../../middleware/requireRole");
const ctrl = __importStar(require("./group-order.controller"));
const demand_router_1 = __importDefault(require("../demand/demand.router"));
const offer_router_1 = __importDefault(require("../offer/offer.router"));
const commitment_router_1 = __importDefault(require("../commitment/commitment.router"));
const delivery_router_1 = __importDefault(require("../delivery/delivery.router"));
const dispute_router_1 = __importDefault(require("../dispute/dispute.router"));
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.get('/', (0, requireRole_1.requireRole)('resident', 'president', 'supplier', 'guard', 'delivery_partner', 'provider_internal', 'provider_external', 'maid_external', 'tutor_external'), ctrl.listGroupOrders);
router.get('/suggestions', (0, requireRole_1.requireRole)('president'), ctrl.listSuggestions);
router.delete('/suggestions/:id', (0, requireRole_1.requireRole)('president'), writeApiLimiter, ctrl.dismissSuggestion);
router.get('/:id', (0, requireRole_1.requireRole)('resident', 'president', 'supplier', 'guard', 'delivery_partner', 'provider_internal', 'provider_external', 'maid_external', 'tutor_external'), ctrl.getGroupOrder);
router.post('/', (0, requireRole_1.requireRole)('president'), writeApiLimiter, ctrl.createGroupOrder);
router.post('/suggest', (0, requireRole_1.requireRole)('resident', 'president'), writeApiLimiter, ctrl.suggestGroupOrder);
router.patch('/:id/cancel', (0, requireRole_1.requireRole)('president'), writeApiLimiter, ctrl.cancelGroupOrder);
router.get('/:id/demand-summary', (0, requireRole_1.requireRole)('president'), ctrl.getDemandSummary);
router.use('/:orderId/demand', demand_router_1.default);
router.use('/:orderId/offers', offer_router_1.default);
router.use('/:orderId/commitments', commitment_router_1.default);
router.use('/:orderId/delivery', delivery_router_1.default);
router.use('/:orderId', dispute_router_1.default);
exports.default = router;
