"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordWatchmanSalaryHandler = recordWatchmanSalaryHandler;
exports.getGuardSalaryRecordsHandler = getGuardSalaryRecordsHandler;
exports.getSocietyGuardsHandler = getSocietyGuardsHandler;
exports.downloadSalaryReceiptHandler = downloadSalaryReceiptHandler;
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
        const cleanProof = typeof proofPhoto === 'string' ? proofPhoto.trim() : '';
        if (!cleanProof) {
            res.status(400).json({ error: 'A receipt or payment proof photo is required to record watchman salary.' });
            return;
        }
        const entry = await (0, salary_service_1.recordWatchmanSalaryPayment)(user.societyId, user.userId, guardUserId, {
            month,
            amountPaise: Number(amountPaise),
            reference: reference || '',
            proofPhoto: cleanProof,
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
        if (user.role !== 'guard' && user.role !== 'president') {
            res.status(403).json({ error: 'Only guards and the president can view salary records.' });
            return;
        }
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
        if (user.role !== 'president') {
            res.status(403).json({ error: 'Only the president can list society guards.' });
            return;
        }
        const guards = await (0, salary_service_1.getSocietyGuards)(user.societyId);
        res.json(guards);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to fetch society guards.' });
    }
}

async function downloadSalaryReceiptHandler(req, res) {
    try {
        const user = req.user;
        if (user.role !== 'guard' && user.role !== 'president') {
            res.status(403).json({ error: 'Only guards and the president can download salary receipts.' });
            return;
        }
        const { resolveRequestLang } = require('../../shared/pdf/pdf-i18n');
        const { sendPdfResponse } = require('../../shared/pdf/pdf-builder');
        const lang = resolveRequestLang(req);
        const { filename, pdfBuffer } = await (0, salary_service_1.getSalaryReceiptPdf)(req.params.id, user.societyId, lang);
        sendPdfResponse(res, filename, pdfBuffer);
    }
    catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message || 'Failed to generate salary slip PDF.' });
    }
}
