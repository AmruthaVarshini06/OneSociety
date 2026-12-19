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
const svc = __importStar(require("./service-visit.service"));
const supabase_1 = require("../../../config/supabase");
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const router = (0, express_1.Router)();
router.get('/', auth_1.authenticate, async (req, res) => {
    const { userId, role } = req.user;
    const { agreementId, date } = req.query;
    if (agreementId) {
        const visits = await (0, supabase_1.query)(`SELECT visits.* FROM service_visits visits
            JOIN service_agreements agreements ON agreements.id = visits.agreement_id
            WHERE visits.agreement_id = $1 AND agreements.society_id = $2
            ORDER BY visits.scheduled_date ASC`, [agreementId, req.user.societyId]);
        return res.json(visits.rows);
    }
    if (['provider_external', 'maid_external', 'tutor_external', 'provider_internal'].includes(role)) {
        if (date === 'today') {
            return res.json(await svc.getTodayVisits(userId));
        }
        return res.json(await svc.getUpcomingVisits(userId));
    }
    const visits = await (0, supabase_1.query)('SELECT * FROM service_visits WHERE seeker_id = $1 ORDER BY scheduled_date DESC', [userId]);
    res.json(visits.rows);
});
router.patch('/:id/confirm-provider', auth_1.authenticate, writeApiLimiter, async (req, res) => {
    const visit = await svc.confirmByProvider(req.params.id, req.user.userId, req.body?.notes);
    res.json(visit);
});
router.patch('/:id/confirm-seeker', auth_1.authenticate, writeApiLimiter, async (req, res) => {
    const visit = await svc.confirmBySeeker(req.params.id, req.user.userId, req.body?.notes);
    res.json(visit);
});
router.patch('/:id/no-show', auth_1.authenticate, writeApiLimiter, async (req, res) => {
    const visit = await svc.markNoShow(req.params.id, req.user.userId);
    res.json(visit);
});
exports.default = router;
