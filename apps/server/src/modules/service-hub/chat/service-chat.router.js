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
const svc = __importStar(require("./service-chat.service"));
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const { validateBody } = require("../../../middleware/validate");
const { sendChatMessageSchema, respondPriceOfferSchema } = require("../schemas/service-hub.schema");
const router = (0, express_1.Router)();
router.get('/:requestId', auth_1.authenticate, async (req, res, next) => {
    try {
        const messages = await svc.getChatMessages(req.params.requestId, req.user.userId);
        res.json(messages);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.post('/:requestId/message', auth_1.authenticate, writeApiLimiter, validateBody(sendChatMessageSchema), async (req, res, next) => {
    try {
        const { userId, role } = req.user;
        const { text, senderRole } = req.body;
        const msg = await svc.sendMessage(req.params.requestId, userId, senderRole || role || 'USER', text);
        res.status(201).json(msg);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.post('/:requestId/price-offer', auth_1.authenticate, writeApiLimiter, async (req, res) => {
    const msg = await svc.sendPriceOffer(req.params.requestId, req.user.userId, req.body);
    res.status(201).json(msg);
});
router.patch('/:requestId/price-offer/:offerId', auth_1.authenticate, writeApiLimiter, validateBody(respondPriceOfferSchema), async (req, res) => {
    const { action, counterOffer } = req.body;
    await svc.respondToPriceOffer(req.params.requestId, req.params.offerId, req.user.userId, action, counterOffer);
    res.json({ message: 'OK' });
});
exports.default = router;
