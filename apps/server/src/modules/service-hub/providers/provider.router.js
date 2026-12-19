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
const svc = __importStar(require("./provider.service"));
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const { validateBody, validateParams, idParamSchema } = require("../../../middleware/validate");
const { createOfferingSchema } = require("../schemas/service-hub.schema");
const router = (0, express_1.Router)();
router.get('/', auth_1.authenticate, async (req, res) => {
    const { societyId, userId, role } = req.user;
    const onlyVerified = role !== 'president';
    const providers = await svc.listProviders({
        societyId,
        categorySlug: req.query.categorySlug,
        optionSlug: req.query.optionSlug,
        providerType: req.query.providerType,
        workType: req.query.workType,
        language: req.query.language,
        minRating: req.query.minRating ? Number(req.query.minRating) : undefined,
        maxPricePaise: req.query.maxPricePaise ? Number(req.query.maxPricePaise) : undefined,
        onlyVerified,
    });
    res.json(providers);
});
router.get('/my-offerings', auth_1.authenticate, async (req, res) => {
    const offerings = await svc.listMyOfferings(req.user.userId);
    res.json(offerings);
});
router.post('/offerings', auth_1.authenticate, writeApiLimiter, validateBody(createOfferingSchema), async (req, res) => {
    const { userId, societyId, role } = req.user;
    if (!['resident', 'provider_internal', 'president'].includes(role)) {
        return res.status(403).json({ message: 'Only residents can offer resident services' });
    }
    const offering = await svc.createOffering({
        userId,
        societyId,
        ...req.body,
    });
    res.status(201).json(offering);
});
router.patch('/offerings/:id', auth_1.authenticate, writeApiLimiter, validateParams(idParamSchema), async (req, res, next) => {
    try {
        const updated = await svc.updateOffering(req.params.id, req.user.userId, req.body);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.patch('/offerings/:id/toggle', auth_1.authenticate, writeApiLimiter, validateParams(idParamSchema), async (req, res, next) => {
    try {
        const updated = await svc.toggleOfferingActive(req.params.id, req.user.userId, req.body?.isActive);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.delete('/offerings/:id', auth_1.authenticate, writeApiLimiter, validateParams(idParamSchema), async (req, res, next) => {
    try {
        const result = await svc.deleteOffering(req.params.id, req.user.userId);
        res.json(result);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.get('/me/dashboard', auth_1.authenticate, async (req, res) => {
    const data = await svc.getExternalProviderDashboard(req.user.userId);
    res.json(data);
});
router.patch('/me/availability', auth_1.authenticate, async (req, res, next) => {
    try {
        const updated = await svc.updateProviderAvailability(req.user.userId, req.body?.availability, req.body?.workingHours);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.get('/:id', auth_1.authenticate, async (req, res) => {
    const provider = await svc.getProviderById(req.params.id);
    if (!provider)
        return res.status(404).json({ message: 'Provider not found' });
    res.json(provider);
});
router.post('/register-internal', auth_1.authenticate, async (req, res) => {
    const { userId, societyId, role } = req.user;
    if (!['resident', 'provider_internal'].includes(role)) {
        return res.status(403).json({ message: 'Only residents can register as internal providers' });
    }
    const profile = await svc.registerInternalProvider({
        userId,
        societyId,
        ...req.body,
    });
    res.status(201).json(profile);
});
router.post('/external', auth_1.authenticate, async (req, res) => {
    if (req.user?.role !== 'president')
        return res.status(403).json({ message: 'President only' });
    const result = await svc.createExternalProviderAccount({
        societyId: req.user.societyId,
        createdById: req.user.userId,
        ...req.body,
    });
    res.status(201).json(result);
});
router.patch('/:id', auth_1.authenticate, async (req, res) => {
    const { userId, role } = req.user;
    const profile = await svc.getProviderById(req.params.id);
    if (!profile)
        return res.status(404).json({ message: 'Provider not found' });
    if (profile.userId.toString() !== userId && role !== 'president') {
        return res.status(403).json({ message: 'Forbidden' });
    }
    const updated = await svc.updateProviderProfile(profile.userId.toString(), req.body);
    res.json(updated);
});
router.post('/:id/convert-permanent', auth_1.authenticate, async (req, res, next) => {
    if (req.user?.role !== 'president')
        return res.status(403).json({ message: 'President only' });
    try {
        const updated = await svc.convertToPermanent(req.params.id, req.user.userId, req.user.societyId);
        res.json(updated);
    }
    catch (err) {
        if (err.statusCode)
            return res.status(err.statusCode).json({ message: err.message });
        next(err);
    }
});
router.post('/:id/documents', auth_1.authenticate, async (req, res) => {
    const { userId } = req.user;
    const profile = await svc.getProviderById(req.params.id);
    if (!profile)
        return res.status(404).json({ message: 'Provider not found' });
    if (profile.userId.toString() !== userId)
        return res.status(403).json({ message: 'Forbidden' });
    const doc = await svc.uploadProviderDocument({
        providerId: profile.id,
        userId,
        societyId: req.user.societyId,
        ...req.body,
    });
    res.status(201).json(doc);
});
router.get('/:id/documents', auth_1.authenticate, async (req, res) => {
    const { userId, role } = req.user;
    const profile = await svc.getProviderById(req.params.id);
    if (!profile)
        return res.status(404).json({ message: 'Provider not found' });
    if (profile.userId.toString() !== userId && role !== 'president') {
        return res.status(403).json({ message: 'Documents are private' });
    }
    const docs = await svc.getProviderDocuments(req.params.id, userId, role);
    res.json(docs);
});
router.post('/:id/review', auth_1.authenticate, async (req, res) => {
    if (req.user?.role !== 'president')
        return res.status(403).json({ message: 'President only' });
    const updated = await svc.reviewProvider(req.params.id, req.body.decision, req.body.notes ?? '', req.user.userId);
    res.json(updated);
});
router.patch('/documents/:docId/review', auth_1.authenticate, async (req, res) => {
    if (req.user?.role !== 'president')
        return res.status(403).json({ message: 'President only' });
    const doc = await svc.reviewDocument(req.params.docId, req.body.status, req.body.reviewerNote ?? '', req.user.userId);
    res.json(doc);
});
exports.default = router;
