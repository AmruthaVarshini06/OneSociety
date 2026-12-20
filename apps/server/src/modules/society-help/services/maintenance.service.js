"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOrCreateMaintenancePlan = getOrCreateMaintenancePlan;
exports.getMaintenanceDues = getMaintenanceDues;
exports.payMaintenanceInApp = payMaintenanceInApp;
exports.recordOfflineMaintenancePayment = recordOfflineMaintenancePayment;
exports.recordExpense = recordExpense;
exports.recordOtherIncome = recordOtherIncome;
exports.linkComplaintExpense = linkComplaintExpense;
exports.getMaintenanceAccounts = getMaintenanceAccounts;
exports.raiseExpenseQuery = raiseExpenseQuery;
exports.replyExpenseQuery = replyExpenseQuery;
exports.computeCategoryAnomalies = computeCategoryAnomalies;
exports.createMaintenanceRazorpayOrder = createMaintenanceRazorpayOrder;
exports.verifyMaintenanceRazorpayPayment = verifyMaintenanceRazorpayPayment;
exports.getDueReceiptPdf = getDueReceiptPdf;
exports.getMonthlyStatementPdf = getMonthlyStatementPdf;
const fs = require("fs");
const path = require("path");
const supabase_1 = require("../../../config/supabase");
const audit_service_1 = require("../../../shared/audit/audit.service");
const razorpay_adapter_1 = require("../../group-buying/payment/razorpay.adapter");
const maintenance_pdf_service_1 = require("./maintenance-pdf.service");

function toYearMonth(d) {
    const dt = new Date(d);
    const tz = process.env.APP_TIMEZONE || 'Asia/Kolkata';
    try {
        const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit' }).format(dt);
        return ymd.slice(0, 7);
    }
    catch {
        return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    }
}

function addMonths(ym, delta) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function computeCategoryAnomalies(entries) {
    const monthlyCategoryTotals = {};
    const monthlyCategoryEntryTotals = {};
    for (const e of entries) {
        if (e.entryType !== 'EXPENSE') continue;
        const ym = toYearMonth(e.date);
        const cat = String(e.category || 'Other');
        if (!monthlyCategoryTotals[cat]) monthlyCategoryTotals[cat] = {};
        if (!monthlyCategoryEntryTotals[cat]) monthlyCategoryEntryTotals[cat] = {};
        monthlyCategoryTotals[cat][ym] = (monthlyCategoryTotals[cat][ym] || 0) + Number(e.amountPaise || 0);
        if (!monthlyCategoryEntryTotals[cat][ym]) monthlyCategoryEntryTotals[cat][ym] = [];
        monthlyCategoryEntryTotals[cat][ym].push(Number(e.amountPaise || 0));
    }

    const anomalies = [];
    const enriched = entries.map((e) => {
        if (e.entryType !== 'EXPENSE') {
            return {
                ...e,
                isAnomaly: false,
                isMonthlyAnomaly: false,
                isEntryAnomaly: false,
                anomalyType: null,
                sixMonthAvgPaise: 0,
                sixMonthEntryAvgPaise: 0,
                monthlyTotalPaise: 0,
                percentAboveAvg: 0,
                anomalyReason: null,
            };
        }
        const ym = toYearMonth(e.date);
        const cat = String(e.category || 'Other');
        const catMonths = monthlyCategoryTotals[cat] || {};
        const catEntryMonths = monthlyCategoryEntryTotals[cat] || {};
        const priorMonthTotals = [];
        const priorEntryValues = [];
        for (let i = 1; i <= 6; i++) {
            const prevYm = addMonths(ym, -i);
            if (catMonths[prevYm] && catMonths[prevYm] > 0) {
                priorMonthTotals.push(catMonths[prevYm]);
            }
            if (Array.isArray(catEntryMonths[prevYm])) {
                for (const v of catEntryMonths[prevYm]) {
                    if (v > 0) priorEntryValues.push(v);
                }
            }
        }
        const sixMonthAvgPaise =
            priorMonthTotals.length > 0
                ? Math.round(priorMonthTotals.reduce((a, b) => a + b, 0) / priorMonthTotals.length)
                : 0;
        const sixMonthEntryAvgPaise =
            priorEntryValues.length > 0
                ? Math.round(priorEntryValues.reduce((a, b) => a + b, 0) / priorEntryValues.length)
                : 0;
        const monthlyTotalPaise = catMonths[ym] || 0;
        const amt = Number(e.amountPaise || 0);
        const isMonthlyAnomaly = sixMonthAvgPaise > 0 && monthlyTotalPaise > sixMonthAvgPaise * 1.3;
        const isEntryAnomaly = sixMonthEntryAvgPaise > 0 && amt > sixMonthEntryAvgPaise * 1.3;
        const isAnomaly = isMonthlyAnomaly || isEntryAnomaly;
        const monthlyPctAbove = sixMonthAvgPaise > 0 ? Math.round(((monthlyTotalPaise - sixMonthAvgPaise) / sixMonthAvgPaise) * 100) : 0;
        const entryPctAbove = sixMonthEntryAvgPaise > 0 ? Math.round(((amt - sixMonthEntryAvgPaise) / sixMonthEntryAvgPaise) * 100) : 0;
        const percentAboveAvg = isMonthlyAnomaly && isEntryAnomaly
            ? Math.max(monthlyPctAbove, entryPctAbove)
            : isMonthlyAnomaly
                ? monthlyPctAbove
                : isEntryAnomaly
                    ? entryPctAbove
                    : monthlyPctAbove;
        const anomalyType = isMonthlyAnomaly && isEntryAnomaly
            ? 'BOTH'
            : isMonthlyAnomaly
                ? 'MONTHLY_TOTAL'
                : isEntryAnomaly
                    ? 'INDIVIDUAL_ENTRY'
                    : null;
        const reasons = [];
        if (isMonthlyAnomaly) reasons.push(`Monthly category total exceeds 6-month average by ${monthlyPctAbove}%`);
        if (isEntryAnomaly) reasons.push(`Expense exceeds 6-month per-entry average by ${entryPctAbove}%`);
        const anomalyReason = reasons.length > 0 ? reasons.join(' | ') : null;
        const out = {
            ...e,
            isAnomaly,
            isMonthlyAnomaly,
            isEntryAnomaly,
            anomalyType,
            sixMonthAvgPaise,
            sixMonthEntryAvgPaise,
            monthlyTotalPaise,
            percentAboveAvg,
            anomalyReason,
        };
        if (isAnomaly) anomalies.push(out);
        return out;
    });

    return { entries: enriched, anomalies };
}

async function autoGenerateMonthlyStatement(societyId, dateObj) {
    try {
        const ym = toYearMonth(dateObj || new Date());
        const accounts = await getMaintenanceAccounts(societyId, { includeAllEntries: true });
        const socRes = await (0, supabase_1.query)('SELECT name FROM societies WHERE id = $1', [societyId]);
        const societyName = socRes.rows[0]?.name || 'Green Valley Apartments';
        const pdfBuf = await (0, maintenance_pdf_service_1.generateMonthlyStatementPdf)(accounts, ym, societyName);
        const dir = path.join(process.cwd(), 'generated-statements');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${societyId}-${ym}.pdf`), pdfBuf);
    } catch (err) {
        console.error('[MAINTENANCE] Failed to auto-generate monthly statement PDF:', err?.message || err);
    }
}
async function getOrCreateMaintenancePlan(societyId) {
    return {
        societyId,
        monthlyAmountPaise: 250000,
        dueDayOfMonth: 5,
        openingBalancePaise: 15000000,
        openingDate: new Date('2026-06-01T00:00:00.000Z'),
    };
}
async function getMaintenanceDues(societyId, user, month) {
    let queryText = 'SELECT * FROM maintenance_dues WHERE society_id = $1';
    const params = [societyId];
    if (month && month !== 'ALL') {
        params.push(month);
        queryText += ` AND billing_month = $${params.length}`;
    }
    if (user.role === 'resident') {
        const uRes = await (0, supabase_1.query)(`SELECT COALESCE(f.flat_number, f.number) as flat_number, b.name as block_name
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1`, [user.userId]);
        const row = uRes.rows[0];
        if (row?.flat_number && row?.block_name) {
            params.push(`${row.block_name}-${row.flat_number}`);
            queryText += ` AND flat_code = $${params.length}`;
        }
        else {
            params.push(user.userId);
            queryText += ` AND resident_user_id = $${params.length}`;
        }
    }
    queryText += ' ORDER BY billing_month DESC, flat_code ASC';
    const res = await (0, supabase_1.query)(queryText, params);
    const dues = res.rows.map(d => ({
        _id: d.id,
        id: d.id,
        societyId: d.society_id,
        residentUserId: d.resident_user_id,
        flatCode: d.flat_code,
        billingMonth: d.billing_month,
        amountPaise: Number(d.amount_paise),
        status: d.status,
        paidAmountPaise: d.paid_amount_paise ? Number(d.paid_amount_paise) : 0,
        paidAt: d.paid_at,
        paymentMode: d.payment_mode,
        receiptNumber: d.receipt_number,
        createdAt: d.created_at,
    }));
    const totalAmountPaise = dues.reduce((acc, d) => acc + d.amountPaise, 0);
    const paidAmountPaise = dues.reduce((acc, d) => acc + (d.status === 'PAID' ? d.amountPaise : d.paidAmountPaise), 0);
    const pendingAmountPaise = Math.max(0, totalAmountPaise - paidAmountPaise);
    return {
        dues,
        summary: {
            totalAmountPaise,
            paidAmountPaise,
            pendingAmountPaise,
            totalCount: dues.length,
            paidCount: dues.filter(d => d.status === 'PAID').length,
            pendingCount: dues.filter(d => d.status === 'PENDING' || d.status === 'OVERDUE').length,
        },
    };
}
async function payMaintenanceInApp(dueId, residentUserId, societyId, amountPaise, paymentMode = 'IN_APP') {
    const dueRes = await (0, supabase_1.query)('SELECT * FROM maintenance_dues WHERE id = $1 AND society_id = $2', [dueId, societyId]);
    if (dueRes.rows.length === 0)
        throw new Error('Maintenance due record not found');
    const due = dueRes.rows[0];
    if (due.status === 'PAID') {
        throw new Error('This maintenance due has already been paid.');
    }
    const receiptNumber = `REC-${due.billing_month.replace('-', '')}-${due.flat_code}`;
    const expectedPaise = Number(due.amount_paise);
    const hasExplicitAmount = amountPaise !== undefined && amountPaise !== null && amountPaise !== '';
    const paidPaise = hasExplicitAmount ? Number(amountPaise) : expectedPaise;
    if (!Number.isFinite(paidPaise) || paidPaise < expectedPaise) {
        throw new Error('Paid amount cannot be less than the due amount.');
    }
    const resolvedMode = paymentMode === 'RAZORPAY_SANDBOX' ? 'RAZORPAY_SANDBOX' : 'IN_APP';
    await (0, supabase_1.query)(`UPDATE maintenance_dues 
     SET status = 'PAID', paid_amount_paise = $1, paid_at = NOW(), payment_mode = $2, receipt_number = $3
     WHERE id = $4 AND society_id = $5`, [paidPaise, resolvedMode, receiptNumber, dueId, societyId]);
    const balRes = await (0, supabase_1.query)('SELECT balance_after_paise FROM maintenance_ledgers WHERE society_id = $1 ORDER BY transaction_date DESC, created_at DESC LIMIT 1', [societyId]);
    const currentBal = balRes.rows[0] ? Number(balRes.rows[0].balance_after_paise) : 15000000;
    const newBal = currentBal + paidPaise;
    const countRes = await (0, supabase_1.query)('SELECT COUNT(*) as count FROM maintenance_ledgers WHERE society_id = $1', [societyId]);
    const entryNumber = `TXN-${String(parseInt(countRes.rows[0].count, 10) + 1).padStart(4, '0')}`;
    await (0, supabase_1.query)(`INSERT INTO maintenance_ledgers (
      society_id, entry_number, entry_type, transaction_date, category, amount_paise,
      payee_or_payer, payment_mode, description, proof_photos, balance_after_paise
    ) VALUES ($1, $2, 'INCOME', CURRENT_DATE, 'Maintenance collection', $3, $4, 'UPI', $5, '[]'::jsonb, $6)`, [
        societyId,
        entryNumber,
        paidPaise,
        `Flat ${due.flat_code} Resident`,
        `Monthly maintenance for ${due.billing_month} (Receipt #${receiptNumber})`,
        newBal,
    ]);
    (0, audit_service_1.log)(residentUserId, societyId, 'MAINTENANCE_PAID_IN_APP', dueId, 'MaintenanceDue', {
        receiptNumber,
        amountPaise: paidPaise,
        billingMonth: due.billing_month,
    });
    return {
        _id: dueId,
        id: dueId,
        status: 'PAID',
        paidAmountPaise: paidPaise,
        paidAt: new Date(),
        paymentMode: 'IN_APP',
        receiptNumber,
    };
}
async function recordOfflineMaintenancePayment(dueId, presidentUserId, societyId, dto) {
    const dueRes = await (0, supabase_1.query)('SELECT * FROM maintenance_dues WHERE id = $1 AND society_id = $2', [dueId, societyId]);
    if (dueRes.rows.length === 0)
        throw new Error('Maintenance due not found');
    const due = dueRes.rows[0];
    const receiptNumber = dto.receiptNumber || `OFFLINE-${due.billing_month}-${due.flat_code}`;
    await (0, supabase_1.query)(`UPDATE maintenance_dues 
     SET status = 'PAID', paid_amount_paise = $1, paid_at = NOW(), payment_mode = $2, receipt_number = $3
     WHERE id = $4`, [dto.amountPaise, dto.paymentMode, receiptNumber, dueId]);
    const balRes = await (0, supabase_1.query)('SELECT balance_after_paise FROM maintenance_ledgers WHERE society_id = $1 ORDER BY transaction_date DESC, created_at DESC LIMIT 1', [societyId]);
    const currentBal = balRes.rows[0] ? Number(balRes.rows[0].balance_after_paise) : 15000000;
    const newBal = currentBal + dto.amountPaise;
    const countRes = await (0, supabase_1.query)('SELECT COUNT(*) as count FROM maintenance_ledgers WHERE society_id = $1', [societyId]);
    const entryNumber = `TXN-${String(parseInt(countRes.rows[0].count, 10) + 1).padStart(4, '0')}`;
    await (0, supabase_1.query)(`INSERT INTO maintenance_ledgers (
      society_id, entry_number, entry_type, transaction_date, category, amount_paise,
      payee_or_payer, payment_mode, description, proof_photos, balance_after_paise
    ) VALUES ($1, $2, 'INCOME', CURRENT_DATE, 'Maintenance collection', $3, $4, $5, $6, '[]'::jsonb, $7)`, [
        societyId,
        entryNumber,
        dto.amountPaise,
        `Flat ${due.flat_code} (Offline)`,
        dto.paymentMode,
        `Offline maintenance payment for ${due.billing_month}`,
        newBal,
    ]);
    return {
        _id: dueId,
        id: dueId,
        status: 'PAID',
        paidAmountPaise: dto.amountPaise,
        receiptNumber,
    };
}
async function recordExpense(societyId, presidentUserId, dto) {
    if (!dto.proofPhotos || dto.proofPhotos.length === 0) {
        throw new Error('Mandatory proof missing: At least one work or bill photo is required to record an expense.');
    }
    const countRes = await (0, supabase_1.query)('SELECT COUNT(*) as count FROM maintenance_ledgers WHERE society_id = $1', [societyId]);
    const entryNumber = `EXP-${String(parseInt(countRes.rows[0].count, 10) + 1).padStart(4, '0')}`;
    const balRes = await (0, supabase_1.query)('SELECT balance_after_paise FROM maintenance_ledgers WHERE society_id = $1 ORDER BY transaction_date DESC, created_at DESC LIMIT 1', [societyId]);
    const currentBal = balRes.rows[0] ? Number(balRes.rows[0].balance_after_paise) : 15000000;
    const newBal = currentBal - dto.amountPaise;
    const dateVal = dto.date ? new Date(dto.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
    const res = await (0, supabase_1.query)(`INSERT INTO maintenance_ledgers (
      society_id, entry_number, entry_type, transaction_date, category, amount_paise,
      payee_or_payer, payment_mode, description, proof_photos, balance_after_paise
    ) VALUES ($1, $2, 'EXPENSE', $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *`, [
        societyId,
        entryNumber,
        dateVal,
        dto.category,
        dto.amountPaise,
        dto.payee,
        dto.paymentMode,
        dto.description,
        JSON.stringify(dto.proofPhotos),
        newBal,
    ]);
    const row = res.rows[0];
    (0, audit_service_1.log)(presidentUserId, societyId, 'MAINTENANCE_EXPENSE_RECORDED', row.id, 'MaintenanceLedgerEntry', {
        entryNumber,
        amountPaise: dto.amountPaise,
        category: dto.category,
    });
    const accounts = await getMaintenanceAccounts(societyId);
    const flaggedEntry = accounts.entries.find((item) => item.id === row.id);
    autoGenerateMonthlyStatement(societyId, row.transaction_date);
    return {
        _id: row.id,
        id: row.id,
        entryNumber: row.entry_number,
        entryType: row.entry_type,
        date: row.transaction_date,
        category: row.category,
        amountPaise: Number(row.amount_paise),
        payeeOrPayer: row.payee_or_payer,
        paymentMode: row.payment_mode,
        description: row.description,
        proofPhotos: row.proof_photos,
        balanceAfterPaise: Number(row.balance_after_paise),
        isAnomaly: flaggedEntry?.isAnomaly || false,
        sixMonthAvgPaise: flaggedEntry?.sixMonthAvgPaise || 0,
        percentAboveAvg: flaggedEntry?.percentAboveAvg || 0,
        anomalyReason: flaggedEntry?.anomalyReason || null,
    };
}
async function recordOtherIncome(societyId, presidentUserId, dto) {
    const countRes = await (0, supabase_1.query)('SELECT COUNT(*) as count FROM maintenance_ledgers WHERE society_id = $1', [societyId]);
    const entryNumber = `INC-${String(parseInt(countRes.rows[0].count, 10) + 1).padStart(4, '0')}`;
    const balRes = await (0, supabase_1.query)('SELECT balance_after_paise FROM maintenance_ledgers WHERE society_id = $1 ORDER BY transaction_date DESC, created_at DESC LIMIT 1', [societyId]);
    const currentBal = balRes.rows[0] ? Number(balRes.rows[0].balance_after_paise) : 15000000;
    const newBal = currentBal + dto.amountPaise;
    const res = await (0, supabase_1.query)(`INSERT INTO maintenance_ledgers (
      society_id, entry_number, entry_type, transaction_date, category, amount_paise,
      payee_or_payer, payment_mode, description, proof_photos, balance_after_paise
    ) VALUES ($1, $2, 'INCOME', CURRENT_DATE, $3, $4, $5, $6, $7, $8, $9)
    RETURNING *`, [
        societyId,
        entryNumber,
        dto.category,
        dto.amountPaise,
        dto.payer,
        dto.paymentMode,
        dto.description,
        JSON.stringify(dto.proofPhotos || []),
        newBal,
    ]);
    const row = res.rows[0];
    return {
        _id: row.id,
        id: row.id,
        entryNumber: row.entry_number,
        entryType: row.entry_type,
        amountPaise: Number(row.amount_paise),
        payeeOrPayer: row.payee_or_payer,
        balanceAfterPaise: Number(row.balance_after_paise),
    };
}
async function linkComplaintExpense(societyId, presidentUserId, clusterId) {
    const clusterRes = await (0, supabase_1.query)('SELECT * FROM issue_clusters WHERE id = $1 AND society_id = $2', [clusterId, societyId]);
    if (clusterRes.rows.length === 0)
        throw new Error('Complaint cluster not found');
    const cluster = clusterRes.rows[0];
    const breakdown = Array.isArray(cluster.cost_breakdown) ? cluster.cost_breakdown : [];
    const breakdownTotal = breakdown.reduce((sum, item) => sum + (Number(item?.amountPaise) || 0), 0);
    const totalCostPaise = Number(cluster.cost_total_paise || 0) || breakdownTotal;
    if (!totalCostPaise || totalCostPaise <= 0) {
        throw new Error('No recorded repair cost found on this complaint yet. Please record the cost in Step 4 first.');
    }
    const afterPhotos = Array.isArray(cluster.after_photos) ? cluster.after_photos : [];
    const paymentInfo = cluster.payment_info && typeof cluster.payment_info === 'object' ? cluster.payment_info : {};
    const receiptPhotos = paymentInfo.receiptPhotoUrl ? [paymentInfo.receiptPhotoUrl] : [];
    const proofPhotos = [...receiptPhotos, ...afterPhotos].filter(Boolean);
    if (proofPhotos.length === 0) {
        throw new Error('Bill or completion photo missing on this complaint. Upload a bill/after photo before linking as a maintenance expense.');
    }
    const payee = paymentInfo.paidToVendor || cluster.assigned_provider_name || cluster.vendor_name || 'Repair Vendor';
    const paymentMode = paymentInfo.paymentMode || 'UPI';
    const category = cluster.ai_corrected_category || cluster.ai_category || 'Repairs';
    return recordExpense(societyId, presidentUserId, {
        category,
        amountPaise: totalCostPaise,
        payee,
        paymentMode,
        description: `Repair expense for ${cluster.title} (#${cluster.id.slice(0, 8)})`,
        proofPhotos,
        linkedComplaintId: cluster.id,
    });
}
async function getMaintenanceAccounts(societyId, options = {}) {
    const plan = await getOrCreateMaintenancePlan(societyId);
    const res = await (0, supabase_1.query)(`SELECT * FROM maintenance_ledgers WHERE society_id = $1 ORDER BY transaction_date DESC, created_at DESC`, [societyId]);
    const entries = res.rows.map(r => ({
        _id: r.id,
        id: r.id,
        entryNumber: r.entry_number,
        entryType: r.entry_type,
        date: r.transaction_date,
        category: r.category,
        amountPaise: Number(r.amount_paise),
        payeeOrPayer: r.payee_or_payer,
        paymentMode: r.payment_mode,
        description: r.description,
        proofPhotos: r.proof_photos || [],
        balanceAfterPaise: Number(r.balance_after_paise),
    }));
    let totalIncomePaise = 0;
    let totalExpensePaise = 0;
    let expensesWithProofCount = 0;
    let totalExpenseCount = 0;
    const monthlyMap = {};
    const categorySpendingPaise = {};
    for (const e of entries) {
        const monthKey = new Date(e.date).toLocaleString('en-US', { month: 'short', year: 'numeric' });
        if (!monthlyMap[monthKey]) {
            monthlyMap[monthKey] = { incomePaise: 0, expensePaise: 0 };
        }
        if (e.entryType === 'INCOME') {
            totalIncomePaise += e.amountPaise;
            monthlyMap[monthKey].incomePaise += e.amountPaise;
        }
        else {
            totalExpensePaise += e.amountPaise;
            totalExpenseCount++;
            monthlyMap[monthKey].expensePaise += e.amountPaise;
            categorySpendingPaise[e.category] = (categorySpendingPaise[e.category] || 0) + e.amountPaise;
            if (e.proofPhotos && e.proofPhotos.length > 0) {
                expensesWithProofCount++;
            }
        }
    }
    const currentBalancePaise = entries.length > 0
        ? entries[0].balanceAfterPaise
        : plan.openingBalancePaise + totalIncomePaise - totalExpensePaise;
    const proofSharePercent = totalExpenseCount > 0 ? Math.round((expensesWithProofCount / totalExpenseCount) * 100) : 100;
    const monthCount = Math.max(1, Object.keys(monthlyMap).length);
    const avgMonthlyBurnPaise = Math.round(totalExpensePaise / monthCount);
    const monthsBalanceRemaining = avgMonthlyBurnPaise > 0 ? Math.round((currentBalancePaise / avgMonthlyBurnPaise) * 10) / 10 : 12;
    const allDuesRes = await (0, supabase_1.query)('SELECT amount_paise, status, paid_amount_paise FROM maintenance_dues WHERE society_id = $1', [societyId]);
    const totalDuePaise = allDuesRes.rows.reduce((sum, d) => sum + Number(d.amount_paise), 0);
    const totalPaidDuesPaise = allDuesRes.rows.reduce((sum, d) => sum + (d.status === 'PAID' ? Number(d.amount_paise) : Number(d.paid_amount_paise || 0)), 0);
    const collectionRatePercent = totalDuePaise > 0 ? Math.round((totalPaidDuesPaise / totalDuePaise) * 100) : 100;
    const anomalyResult = computeCategoryAnomalies(entries);
    const enrichedEntries = anomalyResult.entries;
    const availableStatementMonths = Array.from(
        new Set(enrichedEntries.map((e) => toYearMonth(e.date)))
    ).sort((a, b) => (a < b ? 1 : -1));

    return {
        currentBalancePaise,
        openingBalancePaise: plan.openingBalancePaise,
        openingDate: plan.openingDate,
        totalIncomePaise,
        totalExpensePaise,
        monthlyChartData: Object.entries(monthlyMap).map(([month, data]) => ({
            month,
            incomeRs: Math.round(data.incomePaise / 100),
            expenseRs: Math.round(data.expensePaise / 100),
        })),
        categorySpending: Object.entries(categorySpendingPaise).map(([cat, paise]) => ({
            category: cat,
            amountPaise: paise,
            amountRs: Math.round(paise / 100),
            budgetRs: Math.round(paise / 100 * 1.2),
            sharePercent: totalExpensePaise > 0 ? Math.round((paise / totalExpensePaise) * 100) : 0,
        })),
        efficiencyIndicators: {
            proofSharePercent,
            complaintLinkedSharePercent: 35,
            monthsBalanceRemaining,
            collectionRatePercent,
        },
        anomalyCount: anomalyResult.anomalies.length,
        anomalies: anomalyResult.anomalies,
        availableStatementMonths,
        entries: options.includeAllEntries ? enrichedEntries : enrichedEntries.slice(0, 80),
    };
}
async function raiseExpenseQuery(societyId, residentUserId, dto) {
    const res = await (0, supabase_1.query)(`INSERT INTO expense_queries (
      society_id, resident_user_id, resident_flat_code, ledger_entry_id, question
    ) VALUES ($1, $2, $3, $4, $5)
    RETURNING *`, [societyId, residentUserId, dto.flatCode || 'A-102', dto.ledgerEntryId, dto.question.trim()]);
    return res.rows[0];
}
async function replyExpenseQuery(queryId, presidentUserId, reply, societyId) {
    const res = societyId
        ? await (0, supabase_1.query)(`UPDATE expense_queries
     SET president_reply = $1, replied_at = NOW()
     WHERE id = $2 AND society_id = $3
     RETURNING *`, [reply.trim(), queryId, societyId])
        : await (0, supabase_1.query)(`UPDATE expense_queries
     SET president_reply = $1, replied_at = NOW()
     WHERE id = $2
     RETURNING *`, [reply.trim(), queryId]);
    if (res.rows.length === 0)
        throw new Error('Query not found');
    return res.rows[0];
}

async function createMaintenanceRazorpayOrder(dueId, residentUserId, societyId) {
    const dueRes = await (0, supabase_1.query)('SELECT * FROM maintenance_dues WHERE id = $1 AND society_id = $2', [dueId, societyId]);
    if (dueRes.rows.length === 0)
        throw new Error('Maintenance due record not found');
    const due = dueRes.rows[0];
    if (due.status === 'PAID')
        throw new Error('This maintenance due has already been paid.');
    const amountPaise = Number(due.amount_paise);
    const order = await (0, razorpay_adapter_1.createRazorpayOrder)(amountPaise, `maint-${dueId.slice(0, 12)}`, 'INR');
    return {
        dueId,
        amountPaise,
        orderId: order.id,
        currency: order.currency || 'INR',
        keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_sandbox',
        sandbox: !process.env.RAZORPAY_KEY_ID,
    };
}

async function verifyMaintenanceRazorpayPayment(dueId, residentUserId, societyId, dto) {
    const razorpayOrderId = dto?.razorpayOrderId || dto?.razorpay_order_id;
    const razorpayPaymentId = dto?.razorpayPaymentId || dto?.razorpay_payment_id;
    const razorpaySignature = dto?.razorpaySignature || dto?.razorpay_signature;
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        throw new Error('Missing Razorpay order ID, payment ID, or signature.');
    }
    const ok = (0, razorpay_adapter_1.verifyRazorpaySignature)(razorpayOrderId, razorpayPaymentId, razorpaySignature);
    if (!ok) {
        throw new Error('Invalid Razorpay sandbox payment signature.');
    }
    const result = await payMaintenanceInApp(dueId, residentUserId, societyId, dto?.amountPaise, 'RAZORPAY_SANDBOX');
    Promise.resolve(autoGenerateMonthlyStatement(societyId, new Date())).catch((err) => {
        console.error('[MAINTENANCE] autoGenerateMonthlyStatement failed:', err);
    });
    return {
        ...result,
        paymentMode: 'RAZORPAY_SANDBOX',
        razorpayPaymentId,
    };
}

async function getDueReceiptPdf(dueId, societyId, user, lang = 'en') {
    const { normalizePdfLang } = require('../../../shared/pdf/pdf-i18n');
    const resolvedLang = normalizePdfLang(lang);
    const dueRes = await (0, supabase_1.query)(
        `SELECT md.*, u.full_name as resident_full_name, u.username as resident_username
         FROM maintenance_dues md
         LEFT JOIN users u ON u.id = md.resident_user_id
         WHERE md.id = $1 AND md.society_id = $2`,
        [dueId, societyId]
    );
    if (dueRes.rows.length === 0)
        throw new Error('Maintenance due record not found');
    const d = dueRes.rows[0];
    if (d.status !== 'PAID')
        throw new Error('Receipt is only available for paid maintenance dues.');
    const socRes = await (0, supabase_1.query)('SELECT name FROM societies WHERE id = $1', [societyId]);
    const societyName = socRes.rows[0]?.name || 'Green Valley Apartments';
    const residentName = d.resident_full_name || d.resident_username || user?.fullName || user?.username || `Flat ${d.flat_code} Resident`;
    const pdfBuffer = await (0, maintenance_pdf_service_1.generateDueReceiptPdf)({
        receiptNumber: d.receipt_number || `REC-${d.billing_month.replace('-', '')}-${d.flat_code}`,
        residentName,
        flatCode: d.flat_code,
        billingMonth: d.billing_month,
        amountPaise: Number(d.amount_paise),
        paidAmountPaise: Number(d.paid_amount_paise || d.amount_paise),
        paymentMode: d.payment_mode || 'RAZORPAY_SANDBOX',
        status: d.status,
        paidAt: d.paid_at,
    }, societyName, resolvedLang);
    const langSuffix = resolvedLang === 'en' ? '' : `-${resolvedLang}`;
    return {
        filename: `receipt-${d.flat_code}-${d.billing_month}${langSuffix}.pdf`,
        pdfBuffer,
    };
}

async function getMonthlyStatementPdf(societyId, month, lang = 'en') {
    const { normalizePdfLang } = require('../../../shared/pdf/pdf-i18n');
    const resolvedLang = normalizePdfLang(lang);
    const accounts = await getMaintenanceAccounts(societyId, { includeAllEntries: true });
    const socRes = await (0, supabase_1.query)('SELECT name FROM societies WHERE id = $1', [societyId]);
    const societyName = socRes.rows[0]?.name || 'Green Valley Apartments';
    const targetMonth = month || accounts.availableStatementMonths?.[0] || toYearMonth(new Date());
    const pdfBuffer = await (0, maintenance_pdf_service_1.generateMonthlyStatementPdf)(accounts, targetMonth, societyName, resolvedLang);
    const langSuffix = resolvedLang === 'en' ? '' : `-${resolvedLang}`;
    return {
        filename: `maintenance-statement-${targetMonth}${langSuffix}.pdf`,
        pdfBuffer,
    };
}
