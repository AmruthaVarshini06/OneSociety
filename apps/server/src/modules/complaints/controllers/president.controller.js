"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDashboardMetricsHandler = getDashboardMetricsHandler;
exports.getReportsHandler = getReportsHandler;
exports.downloadReportsPdfHandler = downloadReportsPdfHandler;
exports.markContactedHandler = markContactedHandler;
exports.startWorkInProgressHandler = startWorkInProgressHandler;
exports.addProgressUpdateHandler = addProgressUpdateHandler;
exports.markSolvedHandler = markSolvedHandler;
exports.recordCostHandler = recordCostHandler;
exports.createPaymentOrderHandler = createPaymentOrderHandler;
exports.recordPaymentHandler = recordPaymentHandler;
exports.markOutOfScopeHandler = markOutOfScopeHandler;
exports.overridePriorityHandler = overridePriorityHandler;
exports.mergeClustersHandler = mergeClustersHandler;
exports.splitClusterHandler = splitClusterHandler;
exports.hideSpamHandler = hideSpamHandler;
exports.listServiceProvidersHandler = listServiceProvidersHandler;
exports.registerServiceProviderHandler = registerServiceProviderHandler;
exports.updateServiceProviderHandler = updateServiceProviderHandler;
exports.getSlaConfigsHandler = getSlaConfigsHandler;
exports.updateSlaConfigHandler = updateSlaConfigHandler;
exports.runSlaCheckNowHandler = runSlaCheckNowHandler;
exports.getEscalationHistoryHandler = getEscalationHistoryHandler;
exports.correctAiCategoryHandler = correctAiCategoryHandler;
exports.evaluateAiClassifierHandler = evaluateAiClassifierHandler;
const president_action_service_1 = require("../services/president-action.service");
const complaint_service_1 = require("../services/complaint.service");
const worker_routing_service_1 = require("../services/worker-routing.service");
const sla_service_1 = require("../services/sla.service");
const complaint_classifier_1 = require("../ai/complaint-classifier");
const path_1 = require("path");
const fs_1 = require("fs");
async function getDashboardMetricsHandler(req, res) {
    const societyId = req.user.societyId;
    const metrics = await (0, president_action_service_1.getPresidentDashboardMetrics)(societyId);
    res.json(metrics);
}
async function getReportsHandler(req, res) {
    const societyId = req.user.societyId;
    const reports = await (0, president_action_service_1.getPresidentReports)(societyId);
    res.json(reports);
}
async function downloadReportsPdfHandler(req, res) {
    const { query } = require('../../../config/supabase');
    const { resolveRequestLang } = require('../../../shared/pdf/pdf-i18n');
    const { sendPdfResponse } = require('../../../shared/pdf/pdf-builder');
    const { generateAuditReportPdf } = require('../../../shared/pdf/receipt-pdfs.service');
    const societyId = req.user.societyId;
    const lang = resolveRequestLang(req);
    const [reports, dashboard, socRes] = await Promise.all([
        (0, president_action_service_1.getPresidentReports)(societyId),
        (0, president_action_service_1.getPresidentDashboardMetrics)(societyId),
        query('SELECT name FROM societies WHERE id = $1', [societyId]),
    ]);
    const societyName = socRes.rows[0]?.name || 'Green Valley Apartments';
    const pdfBuffer = await generateAuditReportPdf({ societyName, reports, dashboard }, lang);
    const suffix = lang === 'en' ? '' : `-${lang}`;
    sendPdfResponse(res, `facility-audit-report${suffix}.pdf`, pdfBuffer);
}
async function markContactedHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const clusterId = req.params.id;
    const { vendorType, vendorId, vendorName, vendorPhone, trade, visitDate, expectedCompletion, notes, allowAdditionalVendor, clientVersion } = req.body;
    if (!vendorType || !vendorName || !vendorPhone || !trade) {
        res.status(400).json({ error: 'Vendor type, name, phone, and trade are required.' });
        return;
    }
    try {
        const result = await (0, president_action_service_1.markIssueContacted)(clusterId, presidentId, societyId, {
            vendorType,
            vendorId,
            vendorName,
            vendorPhone,
            trade,
            visitDate,
            expectedCompletion,
            notes,
            allowAdditionalVendor,
            clientVersion,
        });
        res.json(result);
    }
    catch (err) {
        if (err instanceof president_action_service_1.ConcurrencyConflictError) {
            res.status(409).json({ error: err.message, isConflict: true });
            return;
        }
        res.status(400).json({ error: err.message || 'Failed to update issue status' });
    }
}
async function startWorkInProgressHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const clusterId = req.params.id;
    const { note, photos, clientVersion } = req.body;
    try {
        const cluster = await (0, president_action_service_1.startWorkInProgress)(clusterId, presidentId, societyId, {
            note: note || 'Work started on site',
            photos,
            clientVersion,
        });
        res.json({ cluster });
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to update status' });
    }
}
async function addProgressUpdateHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const clusterId = req.params.id;
    const { note, photos, clientVersion } = req.body;
    if (!note) {
        res.status(400).json({ error: 'Progress note is required.' });
        return;
    }
    try {
        const cluster = await (0, president_action_service_1.addProgressUpdate)(clusterId, presidentId, societyId, {
            note,
            photos,
            clientVersion,
        });
        res.json({ cluster });
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to add progress update' });
    }
}
async function markSolvedHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const clusterId = req.params.id;
    const { note, completionNote, photos, afterPhotos, clientVersion } = req.body;
    const resolvedPhotos = Array.isArray(photos) && photos.length > 0 ? photos : (Array.isArray(afterPhotos) ? afterPhotos : []);
    if (resolvedPhotos.length === 0) {
        res.status(400).json({ error: 'Mandatory resolution photo is required to mark issue solved.' });
        return;
    }
    try {
        const cluster = await (0, president_action_service_1.markIssueSolved)(clusterId, presidentId, societyId, {
            note: note || completionNote || 'Issue resolved',
            photos: resolvedPhotos,
            clientVersion,
        });
        res.json({ cluster });
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to mark issue as solved' });
    }
}
async function recordCostHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const clusterId = req.params.id;
    const { items, breakdown, clientVersion } = req.body;
    const costItems = Array.isArray(items) && items.length > 0 ? items : (Array.isArray(breakdown) ? breakdown : []);
    if (costItems.length === 0) {
        res.status(400).json({ error: 'Cost items are required.' });
        return;
    }
    try {
        const result = await (0, president_action_service_1.recordIssueCost)(clusterId, presidentId, societyId, {
            items: costItems,
            clientVersion,
        });
        res.json(result);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to record cost breakdown' });
    }
}
async function createPaymentOrderHandler(req, res) {
    const societyId = req.user.societyId;
    const clusterId = req.params.id;
    const { amountPaise } = req.body || {};
    try {
        const order = await (0, president_action_service_1.createComplaintRazorpayOrder)(clusterId, societyId, amountPaise);
        res.json(order);
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to create Razorpay order' });
    }
}
async function recordPaymentHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const clusterId = req.params.id;
    const { paymentMode, paidToVendor, amountPaise, referenceNumber, razorpayOrderId, razorpayPaymentId, razorpaySignature, receiptPhotoUrl, clientVersion } = req.body;
    if (!paymentMode || !paidToVendor) {
        res.status(400).json({ error: 'Payment mode and paid-to vendor name are required.' });
        return;
    }
    try {
        const cluster = await (0, president_action_service_1.recordIssuePayment)(clusterId, presidentId, societyId, {
            paymentMode,
            paidToVendor,
            amountPaise,
            referenceNumber,
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature,
            receiptPhotoUrl,
            clientVersion,
        });
        res.json({ cluster });
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to record payment' });
    }
}
async function markOutOfScopeHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const clusterId = req.params.id;
    const { reason, clientVersion } = req.body;
    if (!reason) {
        res.status(400).json({ error: 'A clear reason is required to mark an issue out of scope.' });
        return;
    }
    try {
        const cluster = await (0, president_action_service_1.markIssueOutOfScope)(clusterId, presidentId, societyId, {
            reason,
            clientVersion,
        });
        res.json({ cluster });
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to mark out of scope' });
    }
}
async function overridePriorityHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const clusterId = req.params.id;
    const { priorityLevel, reason, clientVersion } = req.body;
    if (!priorityLevel || !reason) {
        res.status(400).json({ error: 'Priority level and reason are required.' });
        return;
    }
    try {
        const cluster = await (0, president_action_service_1.overrideIssuePriority)(clusterId, presidentId, societyId, {
            priorityLevel,
            reason,
            clientVersion,
        });
        res.json({ cluster });
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to override priority' });
    }
}
async function mergeClustersHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const { sourceClusterId, targetClusterId } = req.body;
    if (!sourceClusterId || !targetClusterId) {
        res.status(400).json({ error: 'sourceClusterId and targetClusterId are required.' });
        return;
    }
    const result = await (0, president_action_service_1.mergeClusters)(sourceClusterId, targetClusterId, presidentId, societyId);
    res.json(result);
}
async function splitClusterHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const { clusterId, complaintIdToSplit } = req.body;
    if (!clusterId || !complaintIdToSplit) {
        res.status(400).json({ error: 'clusterId and complaintIdToSplit are required.' });
        return;
    }
    const result = await (0, president_action_service_1.splitCluster)(clusterId, complaintIdToSplit, presidentId, societyId);
    res.json(result);
}
async function hideSpamHandler(req, res) {
    const societyId = req.user.societyId;
    const presidentId = req.user.userId;
    const complaintId = req.params.id;
    const { reason } = req.body;
    if (!reason) {
        res.status(400).json({ error: 'Reason is required to hide post as spam.' });
        return;
    }
    const complaint = await (0, complaint_service_1.hideSpamComplaint)(complaintId, presidentId, societyId, reason);
    res.json({ message: 'Post hidden as spam', complaint });
}
async function listServiceProvidersHandler(req, res) {
    const providers = await (0, worker_routing_service_1.listCategoryServiceProviders)(req.user.societyId, req.query.category);
    res.json({ providers });
}
async function registerServiceProviderHandler(req, res) {
    try {
        const result = await (0, worker_routing_service_1.registerCategoryServiceProvider)(req.body, req.user.societyId);
        res.status(201).json(result);
    }
    catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message });
    }
}
async function updateServiceProviderHandler(req, res) {
    try {
        const updated = await (0, worker_routing_service_1.updateCategoryServiceProvider)(req.params.userId, req.user.societyId, req.body);
        res.json({ user: updated });
    }
    catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message });
    }
}
async function getSlaConfigsHandler(req, res) {
    const configs = await (0, sla_service_1.getSlaConfigs)(req.user.societyId);
    res.json({ configs });
}
async function updateSlaConfigHandler(req, res) {
    try {
        const config = await (0, sla_service_1.updateSlaConfig)(req.user.societyId, req.params.category, req.body, req.user.userId);
        res.json({ config });
    }
    catch (err) {
        res.status(400).json({ error: err.message });
    }
}
async function runSlaCheckNowHandler(req, res) {
    const summary = await (0, sla_service_1.processSlaEscalations)({ societyId: req.user.societyId });
    res.json(summary);
}
async function getEscalationHistoryHandler(req, res) {
    const escalations = await (0, sla_service_1.getEscalationHistory)(req.user.societyId);
    res.json({ escalations });
}
async function correctAiCategoryHandler(req, res) {
    try {
        const { category, reroute } = req.body;
        if (!category) {
            res.status(400).json({ error: 'Category is required.' });
            return;
        }
        const result = await (0, president_action_service_1.correctAiCategory)(req.params.id, req.user.userId, req.user.societyId, category, reroute !== false);
        res.json(result);
    }
    catch (err) {
        res.status(400).json({ error: err.message });
    }
}
async function evaluateAiClassifierHandler(req, res) {
    const evalPath = (0, path_1.resolve)(__dirname, '../../../../tests/data/r3-complaint-eval-60.json');
    let samples = req.body?.samples;
    if (!Array.isArray(samples) || samples.length === 0) {
        samples = JSON.parse((0, fs_1.readFileSync)(evalPath, 'utf8'));
    }
    const report = (0, complaint_classifier_1.evaluateClassifier)(samples);
    res.json(report);
}
