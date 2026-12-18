"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordWatchmanSalaryHandler = recordWatchmanSalaryHandler;
exports.getGuardSalaryRecordsHandler = getGuardSalaryRecordsHandler;
exports.getSocietyGuardsHandler = getSocietyGuardsHandler;
const salary_service_1 = require("./salary.service");

async function recordWatchmanSalaryHandler(req, res) {
    try {
        const user = req.user;
        if (user.role !== 'president') {
            res.status(403).json({ error: 'Only the president can disburse security salaries.' });
            return;
        }
        const { guardUserId, month, amountPaise, reference, proofPhoto } = req.body;
        if (!guardUserId || !month || !amountPaise) {
            res.status(400).json({ error: 'guardUserId, month, and amountPaise are required.' });
            return;
        }
        const entry = await (0, salary_service_1.recordWatchmanSalaryPayment)(user.societyId, user.userId, guardUserId, {
            month,
            amountPaise: Number(amountPaise),
            reference: reference || '',
            proofPhoto: proofPhoto || 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400',
        });
        res.status(201).json(entry);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to record watchman salary.' });
    }
}

async function getGuardSalaryRecordsHandler(req, res) {
    try {
        const user = req.user;
        const records = await (0, salary_service_1.getGuardSalaryRecords)(user.societyId, user.userId);
        res.json(records);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to fetch guard salary records.' });
    }
}

async function getSocietyGuardsHandler(req, res) {
    try {
        const user = req.user;
        const guards = await (0, salary_service_1.getSocietyGuards)(user.societyId);
        res.json(guards);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to fetch society guards.' });
    }
}
