"use strict";

jest.mock('../../config/supabase', () => ({
    query: jest.fn(),
}));
jest.mock('../../shared/audit/audit.service', () => ({
    log: jest.fn(),
}));
jest.mock('../society-help/services/maintenance-pdf.service', () => ({
    generateMonthlyStatementPdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-test')),
    generateDueReceiptPdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-test')),
}));

const fs = require('fs');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const supabase = require('../../config/supabase');
const app = require('../../app').default;
const salaryService = require('./salary.service');

describe('Salary Module (Separated)', () => {
    const societyId = '11111111-1111-1111-1111-111111111111';
    const presidentId = '22222222-2222-2222-2222-222222222222';
    const guardId = '33333333-3333-3333-3333-333333333333';

    beforeAll(() => {
        process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret';
    });

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('records watchman salary disbursement via separated salary service', async () => {
        const writeSpy = jest.spyOn(fs, 'writeFileSync').mockImplementation(() => {});
        const mkdirSpy = jest.spyOn(fs, 'mkdirSync').mockImplementation(() => {});
        const ledgerRow = {
            id: '44444444-4444-4444-4444-444444444444',
            entry_number: 'EXP-0005',
            entry_type: 'EXPENSE',
            transaction_date: '2026-12-17',
            category: 'Security staff salary',
            amount_paise: '2600000',
            payee_or_payer: 'Ramu Guard (Watchman Salary)',
            payment_mode: 'BANK_TRANSFER',
            description: 'Watchman salary for 2026-12 (Ref: NEFT-202612)',
            proof_photos: ['https://example.com/receipt.png'],
            balance_after_paise: '12400000',
        };
        supabase.query.mockImplementation(async (sql) => {
            const q = String(sql);
            if (q.includes('SELECT username, full_name FROM users')) {
                return { rows: [{ username: 'guard.gate1', full_name: 'Ramu Guard' }] };
            }
            if (q.includes('SELECT COUNT(*) as count FROM maintenance_ledgers')) {
                return { rows: [{ count: '4' }] };
            }
            if (q.includes('SELECT balance_after_paise FROM maintenance_ledgers')) {
                return { rows: [{ balance_after_paise: '15000000' }] };
            }
            if (q.includes('INSERT INTO maintenance_ledgers')) {
                return { rows: [ledgerRow] };
            }
            if (q.includes('SELECT * FROM maintenance_ledgers')) {
                return { rows: [ledgerRow] };
            }
            if (q.includes('FROM maintenance_dues')) {
                return { rows: [] };
            }
            if (q.includes('SELECT name FROM societies')) {
                return { rows: [{ name: 'Green Valley Apartments' }] };
            }
            return { rows: [] };
        });

        try {
            const result = await salaryService.recordWatchmanSalaryPayment(societyId, presidentId, guardId, {
                month: '2026-12',
                amountPaise: 2600000,
                reference: 'NEFT-202612',
                proofPhoto: 'https://example.com/receipt.png',
            });
            await new Promise((resolve) => setImmediate(resolve));

            expect(result.category).toBe('Security staff salary');
            expect(result.amountPaise).toBe(2600000);
            expect(result.payeeOrPayer).toBe('Ramu Guard (Watchman Salary)');
            expect(result.balanceAfterPaise).toBe(12400000);
        } finally {
            writeSpy.mockRestore();
            mkdirSpy.mockRestore();
        }
    });

    it('serves real salary records on /api/v1/salary/guard without sample flags', async () => {
        supabase.query.mockResolvedValueOnce({
            rows: [{
                id: '55555555-5555-5555-5555-555555555555',
                entry_number: 'EXP-0005',
                transaction_date: '2026-12-17',
                amount_paise: '2600000',
                payee_or_payer: 'Ramu Guard (Watchman Salary)',
                payment_mode: 'BANK_TRANSFER',
                description: 'Watchman salary for 2026-12 (Ref: NEFT-202612)',
                proof_photos: [],
            }],
        });

        const token = jwt.sign({ userId: guardId, role: 'guard', societyId }, process.env.JWT_ACCESS_SECRET);
        const res = await request(app)
            .get('/api/v1/salary/guard')
            .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        expect(res.body).toHaveLength(1);
        expect(res.body[0].payrollMonth).toBe('2026-12');
        expect(res.body[0].amountPaise).toBe(2600000);
        expect(res.body[0].isSample).toBeUndefined();
    });

    it('rejects salary disbursement by non-president on /api/v1/salary/watchman', async () => {
        const token = jwt.sign({ userId: guardId, role: 'guard', societyId }, process.env.JWT_ACCESS_SECRET);
        const res = await request(app)
            .post('/api/v1/salary/watchman')
            .set('Authorization', `Bearer ${token}`)
            .send({ guardUserId: guardId, month: '2026-12', amountPaise: 2600000 });

        expect(res.status).toBe(403);
    });
});
