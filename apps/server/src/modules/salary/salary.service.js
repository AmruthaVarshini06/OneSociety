"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordWatchmanSalaryPayment = recordWatchmanSalaryPayment;
exports.getGuardSalaryRecords = getGuardSalaryRecords;
exports.getSocietyGuards = getSocietyGuards;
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
