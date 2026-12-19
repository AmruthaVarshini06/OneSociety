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
const svc = __importStar(require("./service-complaint.service"));
const { complaintLimiter, writeApiLimiter } = require("../../../middleware/rateLimiter");
const { validateBody, validateParams, idParamSchema } = require("../../../middleware/validate");
const { fileServiceComplaintSchema, resolveServiceComplaintSchema } = require("../schemas/service-hub.schema");
const router = (0, express_1.Router)();
router.post('/', auth_1.authenticate, complaintLimiter, validateBody(fileServiceComplaintSchema), async (req, res) => {
    const { userId, societyId } = req.user;
    const { providerProfileId, category, description, requestId, agreementId } = req.body;
    const complaint = await svc.fileComplaint(userId, societyId, providerProfileId, category, description, requestId, agreementId);
    res.status(201).json(complaint);
});
router.get('/', auth_1.authenticate, async (req, res) => {
    if (req.user?.role !== 'president')
        return res.status(403).json({ message: 'President only' });
    const complaints = await svc.getAllComplaints(req.user.societyId, req.query.status);
    res.json(complaints);
});
router.patch('/:id/resolve', auth_1.authenticate, writeApiLimiter, validateParams(idParamSchema), validateBody(resolveServiceComplaintSchema), async (req, res) => {
    if (req.user?.role !== 'president')
        return res.status(403).json({ message: 'President only' });
    const { notes, status } = req.body;
    const complaint = await svc.resolveComplaint(req.params.id, req.user.userId, notes, status);
    res.json(complaint);
});
exports.default = router;
