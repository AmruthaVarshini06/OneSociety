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
const svc = __importStar(require("./service-request.service"));
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const { validateBody, validateParams, idParamSchema } = require("../../../middleware/validate");
const { createServiceRequestSchema } = require("../schemas/service-hub.schema");
const router = (0, express_1.Router)();
router.post('/', auth_1.authenticate, writeApiLimiter, validateBody(createServiceRequestSchema), async (req, res, next) => {
    try {
        const { userId, societyId, role } = req.user;
        if (['provider_external', 'maid_external', 'tutor_external'].includes(role))
            return res.status(403).json({ message: 'External providers cannot create requests' });
        const request = await svc.createServiceRequest({
            ...req.body,
            seekerId: userId,
            societyId,
        });
        res.status(201).json(request);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.get('/seeker', auth_1.authenticate, async (req, res) => {
    const requests = await svc.getSeekerRequests(req.user.userId);
    res.json(requests);
});
router.get('/provider', auth_1.authenticate, async (req, res) => {
    const requests = await svc.getProviderRequests(req.user.userId);
    res.json(requests);
});
router.get('/:id', auth_1.authenticate, async (req, res, next) => {
    try {
        const request = await svc.getRequestById(req.params.id, req.user.userId);
        if (!request)
            return res.status(404).json({ message: 'Request not found' });
        res.json(request);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.patch('/:id/respond', auth_1.authenticate, writeApiLimiter, validateParams(idParamSchema), async (req, res, next) => {
    try {
        const updated = await svc.respondToRequest(req.params.id, req.user.userId, req.body);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.patch('/:id/status', auth_1.authenticate, writeApiLimiter, validateParams(idParamSchema), async (req, res, next) => {
    try {
        const updated = await svc.updateRequestStatus(req.params.id, req.user.userId, req.body?.status, req.body?.rejectionReason);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.delete('/:id/cancel', auth_1.authenticate, writeApiLimiter, validateParams(idParamSchema), async (req, res, next) => {
    try {
        await svc.cancelRequest(req.params.id, req.user.userId, req.body?.reason);
        res.json({ message: 'Cancelled' });
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
exports.default = router;
