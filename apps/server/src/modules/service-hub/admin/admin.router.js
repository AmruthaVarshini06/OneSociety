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
const supabase_1 = require("../../../config/supabase");
const providerSvc = __importStar(require("../providers/provider.service"));
const complaintSvc = __importStar(require("../complaints/service-complaint.service"));
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const { validateBody, validateParams, idParamSchema } = require("../../../middleware/validate");
const {
    createExternalProviderSchema,
    updateExternalProviderSchema,
    verifyExternalProviderSchema,
    setProviderActiveSchema,
} = require("../schemas/service-hub.schema");
const router = (0, express_1.Router)();
function presidentOnly(req, res, next) {
    if (req.user?.role !== 'president')
        return res.status(403).json({ message: 'President only' });
    next();
}
router.get('/verification-queue', auth_1.authenticate, presidentOnly, async (req, res) => {
    const { societyId } = req.user;
    const result = await (0, supabase_1.query)(`SELECT sp.*, u.username, u.email
     FROM service_providers sp
     LEFT JOIN users u ON u.id = sp.user_id
     WHERE sp.society_id = $1 AND sp.status = 'PENDING_VERIFICATION'
     ORDER BY sp.created_at ASC`, [societyId]);
    res.json(result.rows);
});
router.get('/providers', auth_1.authenticate, presidentOnly, async (req, res) => {
    const { societyId } = req.user;
    const providers = await providerSvc.getExternalProvidersForAdmin(societyId);
    res.json(providers);
});
router.patch('/providers/:id', auth_1.authenticate, presidentOnly, writeApiLimiter, validateParams(idParamSchema), validateBody(updateExternalProviderSchema), async (req, res, next) => {
    try {
        const updated = await providerSvc.updateExternalProvider(req.params.id, req.user.societyId, req.body);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.patch('/providers/:id/verify', auth_1.authenticate, presidentOnly, writeApiLimiter, validateParams(idParamSchema), validateBody(verifyExternalProviderSchema), async (req, res, next) => {
    try {
        const updated = await providerSvc.verifyExternalProvider(req.params.id, req.user.societyId, req.body?.status, req.body?.reason, req.user.userId);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.patch('/providers/:id/active', auth_1.authenticate, presidentOnly, writeApiLimiter, validateParams(idParamSchema), validateBody(setProviderActiveSchema), async (req, res, next) => {
    try {
        const updated = await providerSvc.setExternalProviderActive(req.params.id, req.user.societyId, req.body?.isActive);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.delete('/providers/:id', auth_1.authenticate, presidentOnly, writeApiLimiter, validateParams(idParamSchema), async (req, res, next) => {
    try {
        const result = await providerSvc.removeExternalProvider(req.params.id, req.user.societyId);
        res.json(result);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.get('/reports', auth_1.authenticate, presidentOnly, async (req, res) => {
    const { societyId } = req.user;
    const [activeServices, overduePayments, byCategory] = await Promise.all([
        (0, supabase_1.query)(`SELECT sa.*, u.username as seeker_username, sp.name as provider_name, sp.category
       FROM service_agreements sa
       LEFT JOIN users u ON u.id = sa.seeker_id
       LEFT JOIN service_providers sp ON sp.user_id = sa.provider_user_id
       WHERE sa.society_id = $1 AND sa.status = 'LOCKED'`, [societyId]),
        (0, supabase_1.query)(`SELECT spay.*, u.username as seeker_username, pu.username as provider_username
       FROM service_payments spay
       LEFT JOIN users u ON u.id = spay.seeker_id
       LEFT JOIN users pu ON pu.id = spay.provider_user_id
       WHERE spay.society_id = $1 AND spay.status = 'OVERDUE'`, [societyId]),
        (0, supabase_1.query)(`SELECT category as "_id", COUNT(*)::int as count, COALESCE(AVG(hourly_rate_paise), 0) as "avgRate"
       FROM service_providers
       WHERE society_id = $1 AND status = 'VERIFIED'
       GROUP BY category`, [societyId]),
    ]);
    res.json({
        activeServices: activeServices.rows,
        overduePayments: overduePayments.rows,
        byCategory: byCategory.rows,
    });
});
router.post('/external-accounts', auth_1.authenticate, presidentOnly, writeApiLimiter, validateBody(createExternalProviderSchema), async (req, res, next) => {
    try {
        const result = await providerSvc.createExternalProviderAccount({
            societyId: req.user.societyId,
            createdById: req.user.userId,
            ...req.body,
        });
        res.status(201).json(result);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.patch('/external-accounts/:id/deactivate', auth_1.authenticate, presidentOnly, writeApiLimiter, validateParams(idParamSchema), async (req, res, next) => {
    try {
        const updated = await providerSvc.setExternalProviderActive(req.params.id, req.user.societyId, false);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.post('/external-accounts/:id/convert-permanent', auth_1.authenticate, presidentOnly, writeApiLimiter, validateParams(idParamSchema), async (req, res, next) => {
    try {
        const updated = await providerSvc.convertToPermanent(req.params.id, req.user.userId, req.user.societyId);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.get('/complaints', auth_1.authenticate, presidentOnly, async (req, res) => {
    const complaints = await complaintSvc.getAllComplaints(req.user.societyId, req.query.status);
    res.json(complaints);
});
exports.default = router;
