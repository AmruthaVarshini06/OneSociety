"use strict";

const { computeCategoryAnomalies } = require('../src/modules/society-help/services/maintenance.service');

describe('R2.3 Maintenance Expense Anomaly Detection (12-month sample data)', () => {
    function makeExpense(id, dateIso, category, amountRupees) {
        return {
            id,
            entryType: 'EXPENSE',
            date: dateIso,
            category,
            amountPaise: Math.round(amountRupees * 100),
        };
    }

    test('flags monthly-total spike (>30% over 6-month avg) even when split across multiple small entries', () => {
        const entries = [];
        // 6 baseline months: ₹10,000/month (2 entries of ₹5,000 each)
        for (let m = 1; m <= 6; m++) {
            const mm = String(m).padStart(2, '0');
            entries.push(makeExpense(`m${m}a`, `2026-${mm}-05T06:00:00Z`, 'Electricity', 5000));
            entries.push(makeExpense(`m${m}b`, `2026-${mm}-20T06:00:00Z`, 'Electricity', 5000));
        }
        // Months 7-11 normal: ₹10,000/month
        for (let m = 7; m <= 11; m++) {
            const mm = String(m).padStart(2, '0');
            entries.push(makeExpense(`m${m}a`, `2026-${mm}-05T06:00:00Z`, 'Electricity', 5000));
            entries.push(makeExpense(`m${m}b`, `2026-${mm}-20T06:00:00Z`, 'Electricity', 5000));
        }
        // Month 12: 3 entries of ₹5,000 = ₹15,000 (+50% monthly total, while each entry is ₹5,000 = normal per-entry!)
        entries.push(makeExpense('m12a', '2026-12-03T06:00:00Z', 'Electricity', 5000));
        entries.push(makeExpense('m12b', '2026-12-10T06:00:00Z', 'Electricity', 5000));
        entries.push(makeExpense('m12c', '2026-12-18T06:00:00Z', 'Electricity', 5000));

        const result = computeCategoryAnomalies(entries);
        const decEntries = result.entries.filter((e) => e.id.startsWith('m12'));
        expect(decEntries.every((e) => e.isAnomaly)).toBe(true);
        expect(decEntries.every((e) => e.isMonthlyAnomaly)).toBe(true);
        expect(decEntries.every((e) => !e.isEntryAnomaly)).toBe(true);
        expect(decEntries[0].anomalyType).toBe('MONTHLY_TOTAL');
        expect(decEntries[0].percentAboveAvg).toBe(50);
    });

    test('flags individual-entry spike (>30% over 6-month per-entry avg) even if monthly total stays normal', () => {
        const entries = [];
        for (let m = 1; m <= 6; m++) {
            const mm = String(m).padStart(2, '0');
            // Monthly total ₹10,000 across 2 entries of ₹5,000 each
            entries.push(makeExpense(`p${m}a`, `2026-${mm}-05T06:00:00Z`, 'Plumbing', 5000));
            entries.push(makeExpense(`p${m}b`, `2026-${mm}-20T06:00:00Z`, 'Plumbing', 5000));
        }
        // Month 7: single entry of ₹9,000 -> below monthly avg ₹10,000, BUT +80% above per-entry avg ₹5,000!
        entries.push(makeExpense('p7_big', '2026-07-10T06:00:00Z', 'Plumbing', 9000));

        const result = computeCategoryAnomalies(entries);
        const p7 = result.entries.find((e) => e.id === 'p7_big');
        expect(p7.isAnomaly).toBe(true);
        expect(p7.isMonthlyAnomaly).toBe(false);
        expect(p7.isEntryAnomaly).toBe(true);
        expect(p7.anomalyType).toBe('INDIVIDUAL_ENTRY');
        expect(p7.percentAboveAvg).toBe(80);
    });

    test('flags BOTH when a single expense spikes both monthly total and per-entry average above 30%', () => {
        const entries = [];
        for (let m = 1; m <= 6; m++) {
            const mm = String(m).padStart(2, '0');
            entries.push(makeExpense(`s${m}`, `2026-${mm}-10T06:00:00Z`, 'Security', 10000));
        }
        // Exactly 30% (₹13,000) should NOT flag; >30% (₹13,100) SHOULD flag BOTH!
        entries.push(makeExpense('s7_exact', '2026-07-10T06:00:00Z', 'Security', 13000));
        entries.push(makeExpense('s8_spike', '2026-08-10T06:00:00Z', 'Security', 16000));

        const result = computeCategoryAnomalies(entries);
        const s7 = result.entries.find((e) => e.id === 's7_exact');
        const s8 = result.entries.find((e) => e.id === 's8_spike');
        expect(s7.isAnomaly).toBe(false);
        expect(s8.isAnomaly).toBe(true);
        expect(s8.anomalyType).toBe('BOTH');
    });
});
