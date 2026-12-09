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
const svc = __importStar(require("./service-agreement.service"));
const router = (0, express_1.Router)();
router.get('/:id', auth_1.authenticate, async (req, res) => {
    const ag = await svc.getAgreement(req.params.id, req.user.userId);
    res.json(ag);
});
router.post('/:id/propose-revision', auth_1.authenticate, async (req, res) => {
    const { newPricePaise, reason } = req.body;
    if (!newPricePaise || !reason)
        return res.status(400).json({ message: 'newPricePaise and reason required' });
    const ag = await svc.proposeRevision(req.params.id, req.user.userId, Number(newPricePaise), reason);
    res.json(ag);
});
router.patch('/:id/revision-response', auth_1.authenticate, async (req, res) => {
    const { action } = req.body;
    if (!['ACCEPT', 'REJECT'].includes(action))
        return res.status(400).json({ message: 'action must be ACCEPT or REJECT' });
    const ag = await svc.respondToRevision(req.params.id, req.user.userId, action);
    res.json(ag);
});
router.post('/:id/terminate', auth_1.authenticate, async (req, res) => {
    const { reason, noticeDays } = req.body;
    if (!reason)
        return res.status(400).json({ message: 'reason required' });
    await svc.terminateAgreement(req.params.id, req.user.userId, reason, noticeDays);
    res.json({ message: 'Agreement terminated' });
});
router.post('/:id/complete', auth_1.authenticate, async (req, res) => {
    await svc.completeAgreement(req.params.id);
    res.json({ message: 'Agreement completed' });
});
exports.default = router;
