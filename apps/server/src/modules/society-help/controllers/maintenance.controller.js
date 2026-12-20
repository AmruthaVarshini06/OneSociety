"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPlanHandler = getPlanHandler;
exports.getDuesHandler = getDuesHandler;
exports.payDueInAppHandler = payDueInAppHandler;
exports.recordOfflineDuePaymentHandler = recordOfflineDuePaymentHandler;
exports.recordExpenseHandler = recordExpenseHandler;
exports.recordOtherIncomeHandler = recordOtherIncomeHandler;
exports.linkComplaintExpenseHandler = linkComplaintExpenseHandler;
exports.getAccountsDashboardHandler = getAccountsDashboardHandler;
exports.raiseExpenseQueryHandler = raiseExpenseQueryHandler;
exports.replyExpenseQueryHandler = replyExpenseQueryHandler;
exports.getQueriesForEntryHandler = getQueriesForEntryHandler;
exports.createDueOrderHandler = createDueOrderHandler;
exports.verifyDuePaymentHandler = verifyDuePaymentHandler;
exports.downloadDueReceiptHandler = downloadDueReceiptHandler;
exports.downloadMonthlyStatementHandler = downloadMonthlyStatementHandler;
const supabase_1 = require("../../../config/supabase");
const maintenance_service_1 = require("../services/maintenance.service");
async function getPlanHandler(req, res) {
    try {
        const user = req.user;
        const plan = await (0, maintenance_service_1.getOrCreateMaintenancePlan)(user.societyId);
        res.json(plan);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to fetch maintenance plan.' });
    }
}
async function getDuesHandler(req, res) {
    try {
        const user = req.user;
        const { month } = req.query;
        const dues = await (0, maintenance_service_1.getMaintenanceDues)(user.societyId, {
            userId: user.userId,
            role: user.role,
        }, month);
        res.json(dues);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to fetch dues.' });
    }
}
async function payDueInAppHandler(req, res) {
    try {
        const user = req.user;
        const { dueId } = req.params;
        const { amountPaise } = req.body;
        const dueRecordRes = await (0, supabase_1.query)('SELECT amount_paise FROM maintenance_dues WHERE id = $1 AND society_id = $2', [dueId, user.societyId]);
        if (dueRecordRes.rows.length === 0) {
            res.status(404).json({ error: 'Due not found.' });
            return;
        }
        const due = await (0, maintenance_service_1.payMaintenanceInApp)(dueId, user.userId, user.societyId, amountPaise ? Number(amountPaise) : Number(dueRecordRes.rows[0].amount_paise));
        res.json(due);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Payment failed.' });
    }
}
async function recordOfflineDuePaymentHandler(req, res) {
    try {
        const user = req.user;
        if (user.role !== 'president') {
            res.status(403).json({ error: 'Only the president can record offline dues payments.' });
            return;
        }
        const { dueId } = req.params;
        const { amountPaise, paymentMode, receiptNumber } = req.body;
        const dueRecordRes = await (0, supabase_1.query)('SELECT amount_paise FROM maintenance_dues WHERE id = $1 AND society_id = $2', [dueId, user.societyId]);
        if (dueRecordRes.rows.length === 0) {
            res.status(404).json({ error: 'Due not found.' });
            return;
        }
        const due = await (0, maintenance_service_1.recordOfflineMaintenancePayment)(dueId, user.userId, user.societyId, {
            amountPaise: amountPaise ? Number(amountPaise) : Number(dueRecordRes.rows[0].amount_paise),
            paymentMode: paymentMode || 'CASH',
            receiptNumber,
        });
        res.json(due);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to record offline payment.' });
    }
}
async function recordExpenseHandler(req, res) {
    try {
        const user = req.user;
        if (user.role !== 'president') {
            res.status(403).json({ error: 'Only the president can record society expenses.' });
            return;
        }
        const { category, amountPaise, payee, paymentMode, description, proofPhotos, date, linkedComplaintId, } = req.body;
        if (!category || !amountPaise || !payee) {
            res.status(400).json({ error: 'category, amountPaise, and payee are required.' });
            return;
        }
        const entry = await (0, maintenance_service_1.recordExpense)(user.societyId, user.userId, {
            category,
            amountPaise: Number(amountPaise),
            payee,
            paymentMode: paymentMode || 'UPI',
            description: description || `${category} expense`,
            proofPhotos: proofPhotos || [],
            date: date ? new Date(date) : undefined,
            linkedComplaintId: linkedComplaintId ? String(linkedComplaintId) : undefined,
        });
        res.status(201).json(entry);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to record expense.' });
    }
}
async function recordOtherIncomeHandler(req, res) {
    try {
        const user = req.user;
        if (user.role !== 'president') {
            res.status(403).json({ error: 'Only the president can record other income.' });
            return;
        }
        const { category, amountPaise, payer, paymentMode, description, proofPhotos } = req.body;
        if (!category || !amountPaise || !payer) {
            res.status(400).json({ error: 'category, amountPaise, and payer are required.' });
            return;
        }
        const entry = await (0, maintenance_service_1.recordOtherIncome)(user.societyId, user.userId, {
            category,
            amountPaise: Number(amountPaise),
            payer,
            paymentMode: paymentMode || 'UPI',
            description: description || `${category} income`,
            proofPhotos: proofPhotos || [],
        });
        res.status(201).json(entry);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to record income.' });
    }
}
async function linkComplaintExpenseHandler(req, res) {
    try {
        const user = req.user;
        if (user.role !== 'president') {
            res.status(403).json({ error: 'Only the president can link complaint expenses.' });
            return;
        }
        const { complaintClusterId } = req.body;
        if (!complaintClusterId) {
            res.status(400).json({ error: 'complaintClusterId is required.' });
            return;
        }
        const entry = await (0, maintenance_service_1.linkComplaintExpense)(user.societyId, user.userId, complaintClusterId);
        res.status(201).json(entry);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to link complaint expense.' });
    }
}
async function getAccountsDashboardHandler(req, res) {
    try {
        const user = req.user;
        const data = await (0, maintenance_service_1.getMaintenanceAccounts)(user.societyId);
        res.json(data);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to load maintenance accounts.' });
    }
}
async function raiseExpenseQueryHandler(req, res) {
    try {
        const user = req.user;
        const { ledgerEntryId } = req.params;
        const { question } = req.body;
        if (!question) {
            res.status(400).json({ error: 'question text is required.' });
            return;
        }
        const uRes = await (0, supabase_1.query)(`SELECT COALESCE(f.flat_number, f.number) AS flat_number, b.name as block_name 
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1 AND u.society_id = $2`, [user.userId, user.societyId]);
        const dbUser = uRes.rows[0];
        const flatCode = dbUser?.flat_number ? `${dbUser.block_name}-${dbUser.flat_number}` : 'Resident';
        const q = await (0, maintenance_service_1.raiseExpenseQuery)(user.societyId, user.userId, {
            ledgerEntryId,
            question,
            flatCode,
        });
        res.status(201).json(q);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to post query.' });
    }
}
async function replyExpenseQueryHandler(req, res) {
    try {
        const user = req.user;
        if (user.role !== 'president') {
            res.status(403).json({ error: 'Only the president can reply to expense queries.' });
            return;
        }
        const { queryId } = req.params;
        const { answer } = req.body;
        if (!answer) {
            res.status(400).json({ error: 'answer text is required.' });
            return;
        }
        const q = await (0, maintenance_service_1.replyExpenseQuery)(queryId, user.userId, answer, user.societyId);
        res.json({
            ...q,
            _id: q.id,
            answer: q.president_reply,
            presidentReply: q.president_reply,
            status: q.president_reply ? 'ANSWERED' : 'OPEN',
            repliedAt: q.replied_at,
        });
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to reply to query.' });
    }
}
async function getQueriesForEntryHandler(req, res) {
    try {
        const { ledgerEntryId } = req.params;
        const user = req.user;
        const qRes = await (0, supabase_1.query)(`SELECT eq.*, u.full_name as resident_name, u.username as resident_username
       FROM expense_queries eq
       LEFT JOIN users u ON eq.resident_user_id = u.id
       WHERE eq.ledger_entry_id = $1 AND eq.society_id = $2
       ORDER BY eq.created_at ASC`, [ledgerEntryId, user.societyId]);
        res.json(qRes.rows.map(r => ({
            _id: r.id,
            id: r.id,
            ledgerEntryId: r.ledger_entry_id,
            residentUserId: r.resident_user_id,
            residentFlatCode: r.resident_flat_code,
            residentName: r.resident_name || r.resident_username,
            question: r.question,
            answer: r.president_reply,
            presidentReply: r.president_reply,
            status: r.president_reply ? 'ANSWERED' : 'OPEN',
            createdAt: r.created_at,
            repliedAt: r.replied_at,
        })));
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to fetch queries.' });
    }
}

async function createDueOrderHandler(req, res) {
    try {
        const user = req.user;
        const { dueId } = req.params;
        const order = await (0, maintenance_service_1.createMaintenanceRazorpayOrder)(dueId, user.userId, user.societyId);
        res.json(order);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to create Razorpay order.' });
    }
}

async function verifyDuePaymentHandler(req, res) {
    try {
        const user = req.user;
        const { dueId } = req.params;
        const result = await (0, maintenance_service_1.verifyMaintenanceRazorpayPayment)(dueId, user.userId, user.societyId, req.body || {});
        res.json(result);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to verify payment.' });
    }
}

async function downloadDueReceiptHandler(req, res) {
    try {
        const { resolveRequestLang } = require('../../../shared/pdf/pdf-i18n');
        const { sendPdfResponse } = require('../../../shared/pdf/pdf-builder');
        const user = req.user;
        const { dueId } = req.params;
        const lang = resolveRequestLang(req);
        const { filename, pdfBuffer } = await (0, maintenance_service_1.getDueReceiptPdf)(dueId, user.societyId, user, lang);
        sendPdfResponse(res, filename, pdfBuffer);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to generate receipt PDF.' });
    }
}

async function downloadMonthlyStatementHandler(req, res) {
    try {
        const { resolveRequestLang } = require('../../../shared/pdf/pdf-i18n');
        const { sendPdfResponse } = require('../../../shared/pdf/pdf-builder');
        const user = req.user;
        const { month } = req.query;
        const lang = resolveRequestLang(req);
        const { filename, pdfBuffer } = await (0, maintenance_service_1.getMonthlyStatementPdf)(user.societyId, month, lang);
        sendPdfResponse(res, filename, pdfBuffer);
    }
    catch (err) {
        res.status(500).json({ error: err.message || 'Failed to generate monthly statement PDF.' });
    }
}
