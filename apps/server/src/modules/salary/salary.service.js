"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordWatchmanSalaryPayment = recordWatchmanSalaryPayment;
exports.getGuardSalaryRecords = getGuardSalaryRecords;
exports.getSocietyGuards = getSocietyGuards;
exports.getSalaryReceiptPdf = getSalaryReceiptPdf;
const supabase_1 = require("../../config/supabase");
const maintenance_service_1 = require("../society-help/services/maintenance.service");

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Records a watchman/guard salary disbursement in the society ledger.
 */
async function recordWatchmanSalaryPayment(societyId, presidentUserId, guardUserId, dto) {
    const isUuid = typeof guardUserId === 'string' && UUID_REGEX.test(guardUserId);
    let guardRes = isUuid
        ? await (0, supabase_1.query)('SELECT username, full_name FROM users WHERE id = $1 AND society_id = $2', [guardUserId, societyId])
        : { rows: [] };
    if (guardRes.rows.length === 0) {
        guardRes = await (0, supabase_1.query)("SELECT username, full_name FROM users WHERE society_id = $1 AND role = 'guard' LIMIT 1", [societyId]);
    }
    const guard = guardRes.rows[0];
    const guardName = guard?.full_name || guard?.username || 'Security Guard';
    return (0, maintenance_service_1.recordExpense)(societyId, presidentUserId, {
        category: 'Security staff salary',
        amountPaise: dto.amountPaise,
        payee: `${guardName} (Watchman Salary)`,
        paymentMode: 'BANK_TRANSFER',
        description: dto.reference ? `Watchman salary for ${dto.month} (Ref: ${dto.reference})` : `Watchman salary for ${dto.month}`,
        proofPhotos: [dto.proofPhoto],
    });
}

async function getSocietyGuards(societyId) {
    const res = await (0, supabase_1.query)(
        `SELECT id, username, full_name, phone FROM users WHERE society_id = $1 AND role = 'guard' ORDER BY COALESCE(full_name, username) ASC`,
        [societyId]
    );
    return res.rows.map((g) => ({
        id: g.id,
        username: g.username,
        fullName: g.full_name || g.username,
        phone: g.phone || '',
    }));
}

/**
 * Returns real watchman/guard salary disbursement records for the society.
 */
async function getGuardSalaryRecords(societyId, _guardUserId) {
    const res = await (0, supabase_1.query)(`SELECT * FROM maintenance_ledgers
     WHERE society_id = $1 AND category = 'Security staff salary'
     ORDER BY transaction_date DESC, created_at DESC`, [societyId]);
    return res.rows.map(r => {
        const desc = r.description || '';
        const monthMatch = desc.match(/\b(\d{4}-\d{2})\b/);
        const payrollMonth = monthMatch
            ? monthMatch[1]
            : r.transaction_date
                ? new Date(r.transaction_date).toISOString().slice(0, 7)
                : undefined;
        return {
            _id: r.id,
            id: r.id,
            entryNumber: r.entry_number,
            date: r.transaction_date,
            payrollMonth,
            amountPaise: Number(r.amount_paise),
            payeeOrPayer: r.payee_or_payer,
            paymentMode: r.payment_mode || 'BANK_TRANSFER',
            status: 'CREDITED',
            description: r.description,
            proofPhotos: r.proof_photos || [],
        };
    });
}

async function getSalaryReceiptPdf(recordId, societyId, lang = 'en') {
    const { normalizePdfLang } = require('../../shared/pdf/pdf-i18n');
    const { generateSalaryReceiptPdf } = require('../../shared/pdf/receipt-pdfs.service');
    const resolvedLang = normalizePdfLang(lang);
    const res = await (0, supabase_1.query)(
        `SELECT ml.*, s.name as society_name
         FROM maintenance_ledgers ml
         LEFT JOIN societies s ON s.id = ml.society_id
         WHERE ml.id = $1 AND ml.society_id = $2 AND ml.category = 'Security staff salary'`,
        [recordId, societyId]
    );
    const row = res.rows[0];
    if (!row) {
        const err = new Error('Salary record not found');
        err.statusCode = 404;
        throw err;
    }
    const desc = row.description || '';
    const monthMatch = desc.match(/\b(\d{4}-\d{2})\b/);
    const payrollMonth = monthMatch
        ? monthMatch[1]
        : row.transaction_date
            ? new Date(row.transaction_date).toISOString().slice(0, 7)
            : '';
    const pdfBuffer = await generateSalaryReceiptPdf({
        societyName: row.society_name || 'Green Valley Apartments',
        entryNumber: row.entry_number || `SAL-${String(row.id).slice(0, 8).toUpperCase()}`,
        date: row.transaction_date || row.created_at,
        payrollMonth,
        amountPaise: Number(row.amount_paise || 0),
        payeeOrPayer: row.payee_or_payer || 'Security Guard',
        paymentMode: row.payment_mode || 'BANK_TRANSFER',
        status: 'CREDITED',
        description: desc,
    }, resolvedLang);
    const suffix = resolvedLang === 'en' ? '' : `-${resolvedLang}`;
    return {
        filename: `salary-slip-${payrollMonth || String(recordId).slice(0, 8)}${suffix}.pdf`,
        pdfBuffer,
    };
}
