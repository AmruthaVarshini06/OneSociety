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
const router = (0, express_1.Router)();
router.post('/', auth_1.authenticate, async (req, res) => {
    const { userId, societyId, role } = req.user;
    if (role === 'provider_external')
        return res.status(403).json({ message: 'External providers cannot create requests' });
    const request = await svc.createServiceRequest({
        ...req.body,
        seekerId: userId,
        societyId,
    });
    res.status(201).json(request);
});
router.get('/seeker', auth_1.authenticate, async (req, res) => {
    const requests = await svc.getSeekerRequests(req.user.userId);
    res.json(requests);
});
router.get('/provider', auth_1.authenticate, async (req, res) => {
    const requests = await svc.getProviderRequests(req.user.userId);
    res.json(requests);
});
router.get('/:id', auth_1.authenticate, async (req, res) => {
    const request = await svc.getRequestById(req.params.id, req.user.userId);
    if (!request)
        return res.status(404).json({ message: 'Request not found' });
    res.json(request);
});
router.patch('/:id/respond', auth_1.authenticate, async (req, res) => {
    const { userId, role } = req.user;
    const updated = await svc.respondToRequest(req.params.id, userId, req.body);
    res.json(updated);
});
router.delete('/:id/cancel', auth_1.authenticate, async (req, res) => {
    await svc.cancelRequest(req.params.id, req.user.userId, req.body?.reason);
    res.json({ message: 'Cancelled' });
});
exports.default = router;
