"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const auth_1 = require("../../middleware/auth");
const requireRole_1 = require("../../middleware/requireRole");
const qr_service_1 = require("./qr.service");
const { qrLimiter } = require("../../middleware/rateLimiter");
const router = (0, express_1.Router)();
const CreateQrSchema = zod_1.z.object({
    type: zod_1.z.enum(['delivery_pass', 'visitor_pass', 'resident_pass']),
    issuedTo: zod_1.z.string().min(1),
    ttlSeconds: zod_1.z.number().int().positive().max(86400 * 7),
    referenceId: zod_1.z.string().optional(),
    isSingleUse: zod_1.z.boolean().optional().default(false),
});
const VerifyQrSchema = zod_1.z.object({
    token: zod_1.z.string().min(1),
});
router.post('/create', auth_1.authenticate, qrLimiter, (0, requireRole_1.requireRole)('president', 'guard'), async (req, res) => {
    const body = CreateQrSchema.parse(req.body);
    const token = await (0, qr_service_1.createToken)(body.type, body.issuedTo, req.user.societyId, body.ttlSeconds, body.referenceId, body.isSingleUse);
    res.status(201).json({ token });
});
router.post('/verify', auth_1.authenticate, qrLimiter, (0, requireRole_1.requireRole)('guard'), async (req, res) => {
    const body = VerifyQrSchema.parse(req.body);
    const record = await (0, qr_service_1.verifyToken)(body.token, req.user.societyId);
    res.json({ valid: true, record });
});
exports.default = router;
