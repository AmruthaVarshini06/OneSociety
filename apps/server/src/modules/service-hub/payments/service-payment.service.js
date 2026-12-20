"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generatePaymentWindow = generatePaymentWindow;
exports.generateRecurringMonthlyWindows = generateRecurringMonthlyWindows;
exports.createServicePaymentOrder = createServicePaymentOrder;
exports.recordPayment = recordPayment;
exports.confirmReceipt = confirmReceipt;
exports.markOverdue = markOverdue;
exports.getProviderEarnings = getProviderEarnings;
exports.getSeekerPayments = getSeekerPayments;
exports.getServicePaymentReceiptPdf = getServicePaymentReceiptPdf;
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const razorpay_adapter_1 = require("../../group-buying/payment/razorpay.adapter");
function mapPayment(row) {
    return {
        id: row.id,
        _id: row.id,
        agreementId: row.agreement_id,
        requestId: row.request_id,
        seekerId: row.seeker_id,
        providerUserId: row.provider_user_id,
        societyId: row.society_id,
        cycleMonth: row.cycle_month,
        dueDate: new Date(row.due_date),
        windowStart: new Date(row.window_start),
        windowEnd: new Date(row.window_end),
        amountPaise: Number(row.amount_paise),
        mode: row.mode,
        status: row.status,
        paidAt: row.paid_at ? new Date(row.paid_at) : undefined,
        confirmedAt: row.confirmed_at ? new Date(row.confirmed_at) : undefined,
        confirmedBy: row.confirmed_by,
        offlineReference: row.offline_reference,
        overdueEscalatedToPresident: !!row.overdue_escalated_to_president,
        createdAt: new Date(row.created_at),
    };
}
function addDays(date, days) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
}
function getMonthBoundaries(year, month, fromDay, toDay) {
    const start = new Date(year, month - 1, fromDay, 0, 0, 0, 0);
    const end = new Date(year, month - 1, toDay, 23, 59, 59, 999);
    return { start, end };
}
async function generatePaymentWindow(agreementId, cycleMonth) {
    const agRes = await (0, supabase_1.query)('SELECT * FROM service_agreements WHERE id = $1', [agreementId]);
    const ag = agRes.rows[0];
    if (!ag)
        throw Object.assign(new Error('Agreement not found'), { statusCode: 404 });
    const pw = ag.schedule?.paymentWindow || {};
    let windowStart;
    let windowEnd;
    let dueDate;
    if (pw.type === 'SAME_DAY_HOURS' && pw.sameDayHours) {
        const baseDate = ag.schedule?.startDate ? new Date(ag.schedule.startDate) : new Date();
        const [fromH, fromM] = (pw.sameDayHours.from || '12:00').split(':').map(Number);
        const [toH, toM] = (pw.sameDayHours.to || '13:00').split(':').map(Number);
        windowStart = new Date(baseDate);
        windowStart.setHours(fromH, fromM, 0, 0);
        windowEnd = new Date(baseDate);
        windowEnd.setHours(toH, toM, 0, 0);
        dueDate = windowEnd;
    }
    else if (pw.type === 'DAYS_AFTER_JOB' && pw.daysAfterJob != null) {
        const baseDate = ag.schedule?.endDate ? new Date(ag.schedule.endDate) : new Date();
        windowStart = addDays(baseDate, 1);
        windowEnd = addDays(baseDate, pw.daysAfterJob);
        dueDate = windowEnd;
    }
    else if (pw.type === 'MONTHLY_DATE_RANGE' && pw.monthlyDateRange) {
        const target = cycleMonth ?? new Date().toISOString().slice(0, 7);
        const [yyyy, mm] = target.split('-').map(Number);
        const { start, end } = getMonthBoundaries(yyyy, mm, pw.monthlyDateRange.fromDay || 1, pw.monthlyDateRange.toDay || 5);
        windowStart = start;
        windowEnd = end;
        dueDate = end;
        cycleMonth = target;
    }
    else {
        windowStart = new Date();
        windowEnd = addDays(windowStart, 7);
        dueDate = windowEnd;
    }
    const res = await (0, supabase_1.query)(`INSERT INTO service_payments (
      agreement_id, request_id, seeker_id, provider_user_id, society_id,
      cycle_month, due_date, window_start, window_end, amount_paise, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING')
    RETURNING *`, [
        ag.id,
        ag.request_id || ag.id,
        ag.seeker_id,
        ag.provider_user_id,
        ag.society_id,
        cycleMonth || null,
        dueDate.toISOString(),
        windowStart.toISOString(),
        windowEnd.toISOString(),
        ag.rate_paise || 0,
    ]);
    return mapPayment(res.rows[0]);
}
async function generateRecurringMonthlyWindows(agreementId, forMonth) {
    const existing = await (0, supabase_1.query)('SELECT id FROM service_payments WHERE agreement_id = $1 AND cycle_month = $2', [agreementId, forMonth]);
    if (existing.rows.length > 0)
        return;
    await generatePaymentWindow(agreementId, forMonth);
}
async function createServicePaymentOrder(paymentId, seekerId) {
    const check = await (0, supabase_1.query)('SELECT * FROM service_payments WHERE id = $1', [paymentId]);
    const payment = check.rows[0];
    if (!payment)
        throw Object.assign(new Error('Payment not found'), { statusCode: 404 });
    if (payment.seeker_id.toString() !== seekerId)
        throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
    if (payment.status === 'CONFIRMED')
        throw Object.assign(new Error('Already paid'), { statusCode: 400 });
    const amountPaise = Number(payment.amount_paise || 0);
    if (amountPaise <= 0)
        throw Object.assign(new Error('Invalid payment amount'), { statusCode: 400 });
    const rzOrder = await (0, razorpay_adapter_1.createRazorpayOrder)(amountPaise, `svc-${payment.id.slice(0, 12)}`, 'INR');
    return {
        orderId: rzOrder.id,
        amountPaise,
        currency: 'INR',
        keyId: (0, razorpay_adapter_1.getRazorpayKeyId)(),
        sandbox: String(rzOrder.id || '').startsWith('mock_'),
    };
}
async function recordPayment(paymentId, seekerId, amountPaise, mode, offlineReference, rzpPayload) {
    const check = await (0, supabase_1.query)('SELECT * FROM service_payments WHERE id = $1', [paymentId]);
    const payment = check.rows[0];
    if (!payment)
        throw Object.assign(new Error('Payment not found'), { statusCode: 404 });
    if (payment.seeker_id.toString() !== seekerId)
        throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
    if (payment.status === 'CONFIRMED')
        throw Object.assign(new Error('Already paid'), { statusCode: 400 });
    if (mode === 'IN_APP' && rzpPayload?.razorpayOrderId && rzpPayload?.razorpayPaymentId && rzpPayload?.razorpaySignature) {
        const valid = (0, razorpay_adapter_1.verifyRazorpaySignature)(rzpPayload.razorpayOrderId, rzpPayload.razorpayPaymentId, rzpPayload.razorpaySignature);
        if (!valid)
            throw Object.assign(new Error('Invalid Razorpay payment signature'), { statusCode: 400 });
    }
    const finalRef = offlineReference || rzpPayload?.razorpayPaymentId || null;
    const isConfirmed = mode === 'IN_APP';
    const newStatus = isConfirmed ? 'CONFIRMED' : 'PAID_PENDING_CONFIRMATION';
    const confirmedAt = isConfirmed ? new Date().toISOString() : null;
    const confirmedBy = isConfirmed ? seekerId : null;
    const res = await (0, supabase_1.query)(`UPDATE service_payments
     SET amount_paise = $1, mode = $2, paid_at = NOW(), offline_reference = $3,
         status = $4, confirmed_at = $5, confirmed_by = $6
     WHERE id = $7
     RETURNING *`, [amountPaise, mode, finalRef, newStatus, confirmedAt, confirmedBy, paymentId]);
    if (!isConfirmed) {
        await (0, notification_service_1.sendNotification)(payment.provider_user_id.toString(), 'Payment received — confirm', `Seeker marked ₹${(amountPaise / 100).toFixed(2)} as paid via ${mode}. Please confirm receipt.`, 'SERVICE_PAYMENT_CONFIRM_REQUEST', paymentId, { paymentId });
    }
    return mapPayment(res.rows[0]);
}
async function confirmReceipt(paymentId, providerUserId) {
    const check = await (0, supabase_1.query)('SELECT * FROM service_payments WHERE id = $1', [paymentId]);
    const payment = check.rows[0];
    if (!payment)
        throw Object.assign(new Error('Payment not found'), { statusCode: 404 });
    if (payment.provider_user_id.toString() !== providerUserId)
        throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
    if (payment.status !== 'PAID_PENDING_CONFIRMATION')
        throw Object.assign(new Error('Payment not in correct state'), { statusCode: 400 });
    const res = await (0, supabase_1.query)(`UPDATE service_payments
     SET status = 'CONFIRMED', confirmed_at = NOW(), confirmed_by = $1
     WHERE id = $2
     RETURNING *`, [providerUserId, paymentId]);
    await (0, notification_service_1.sendNotification)(payment.seeker_id.toString(), 'Payment confirmed', `Your payment of ₹${(Number(payment.amount_paise) / 100).toFixed(2)} was confirmed by the provider.`, 'SERVICE_PAYMENT_CONFIRMED', paymentId, { paymentId });
    return mapPayment(res.rows[0]);
}
async function markOverdue(paymentId) {
    const check = await (0, supabase_1.query)('SELECT * FROM service_payments WHERE id = $1', [paymentId]);
    const payment = check.rows[0];
    if (!payment)
        throw Object.assign(new Error('Payment not found'), { statusCode: 404 });
    const res = await (0, supabase_1.query)(`UPDATE service_payments SET status = 'OVERDUE' WHERE id = $1 RETURNING *`, [paymentId]);
    const updated = res.rows[0];
    const amountRs = (Number(updated.amount_paise) / 100).toFixed(2);
    await (0, notification_service_1.sendNotification)(updated.seeker_id.toString(), 'Payment overdue!', `Your payment of ₹${amountRs} is overdue.`, 'SERVICE_PAYMENT_OVERDUE', paymentId, { paymentId });
    await (0, notification_service_1.sendNotification)(updated.provider_user_id.toString(), 'Payment overdue', `Payment of ₹${amountRs} from seeker is overdue.`, 'SERVICE_PAYMENT_OVERDUE', paymentId, { paymentId });
    const daysOverdue = Math.floor((Date.now() - new Date(updated.window_end).getTime()) / 86400000);
    if (daysOverdue >= 7 && !updated.overdue_escalated_to_president) {
        await (0, supabase_1.query)(`UPDATE service_payments SET overdue_escalated_to_president = TRUE WHERE id = $1`, [paymentId]);
        const presRes = await (0, supabase_1.query)('SELECT id FROM users WHERE society_id = $1 AND role = $2 LIMIT 1', [updated.society_id, 'president']);
        const president = presRes.rows[0];
        if (president) {
            await (0, notification_service_1.sendNotification)(president.id.toString(), 'Overdue payment escalated', `Payment of ₹${amountRs} has been overdue for ${daysOverdue} days.`, 'SERVICE_PAYMENT_ESCALATED', paymentId, { paymentId });
        }
    }
    return mapPayment(updated);
}
async function getProviderEarnings(providerUserId) {
    const res = await (0, supabase_1.query)('SELECT amount_paise, status FROM service_payments WHERE provider_user_id = $1', [providerUserId]);
    const rows = res.rows;
    return {
        totalReceived: rows.filter((p) => p.status === 'CONFIRMED').reduce((s, p) => s + Number(p.amount_paise), 0),
        pending: rows.filter((p) => ['PENDING', 'PAID_PENDING_CONFIRMATION'].includes(p.status)).reduce((s, p) => s + Number(p.amount_paise), 0),
        overdue: rows.filter((p) => p.status === 'OVERDUE').reduce((s, p) => s + Number(p.amount_paise), 0),
    };
}
async function getSeekerPayments(seekerId) {
    const res = await (0, supabase_1.query)('SELECT * FROM service_payments WHERE seeker_id = $1 ORDER BY window_start DESC', [seekerId]);
    return res.rows.map(mapPayment);
}
async function getServicePaymentReceiptPdf(paymentId, userId, societyId, role, lang = 'en') {
    const { normalizePdfLang } = require('../../../shared/pdf/pdf-i18n');
    const { generateServicePaymentReceiptPdf } = require('../../../shared/pdf/receipt-pdfs.service');
    const resolvedLang = normalizePdfLang(lang);
    const res = await (0, supabase_1.query)(`SELECT sp.*, sa.category as agreement_category,
        seeker.full_name as seeker_full_name, seeker.username as seeker_username,
        prov.full_name as provider_full_name, prov.username as provider_username,
        s.name as society_name
      FROM service_payments sp
      LEFT JOIN service_agreements sa ON sa.id = sp.agreement_id
      LEFT JOIN users seeker ON seeker.id = sp.seeker_id
      LEFT JOIN users prov ON prov.id = sp.provider_user_id
      LEFT JOIN societies s ON s.id = sp.society_id
      WHERE sp.id = $1 AND sp.society_id = $2`, [paymentId, societyId]);
    const row = res.rows[0];
    if (!row)
        throw Object.assign(new Error('Payment not found'), { statusCode: 404 });
    const isParticipant = String(row.seeker_id) === String(userId) || String(row.provider_user_id) === String(userId);
    if (role !== 'president' && !isParticipant) {
        throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
    }
    if (!['CONFIRMED', 'PAID_PENDING_CONFIRMATION'].includes(String(row.status || '').toUpperCase())) {
        throw Object.assign(new Error('Receipt is only available after payment'), { statusCode: 400 });
    }
    const pdfBuffer = await generateServicePaymentReceiptPdf({
        receiptNumber: `SRV-${String(row.id).slice(0, 8).toUpperCase()}`,
        societyName: row.society_name || 'Green Valley Apartments',
        seekerName: row.seeker_full_name || row.seeker_username || 'Resident',
        providerName: row.provider_full_name || row.provider_username || 'Service Provider',
        category: row.agreement_category || 'Service',
        cycleMonth: row.cycle_month,
        amountPaise: Number(row.amount_paise || 0),
        mode: row.mode || 'IN_APP',
        status: row.status,
        offlineReference: row.offline_reference,
        paidAt: row.paid_at || row.created_at,
        confirmedAt: row.confirmed_at,
    }, resolvedLang);
    const suffix = resolvedLang === 'en' ? '' : `-${resolvedLang}`;
    return {
        filename: `service-receipt-${String(paymentId).slice(0, 8)}${suffix}.pdf`,
        pdfBuffer,
    };
}
