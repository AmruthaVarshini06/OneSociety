"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateDueReceiptPdf = generateDueReceiptPdf;
exports.generateMonthlyStatementPdf = generateMonthlyStatementPdf;
let PDFDocument = null;
function getPdfDocument() {
    if (!PDFDocument) {
        PDFDocument = require("pdfkit");
    }
    return PDFDocument;
}

function formatRs(paise) {
    const num = Number(paise || 0) / 100;
    return `Rs. ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatBillingMonth(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(String(ym))) return String(ym || '-');
    const [y, m] = String(ym).split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, 1));
    return dt.toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function formatPaymentMode(mode) {
    const key = String(mode || 'RAZORPAY_SANDBOX').toUpperCase();
    if (key === 'RAZORPAY_SANDBOX' || key === 'RAZORPAY') return 'Online Payment (Razorpay)';
    if (key === 'IN_APP') return 'Online Payment (In-App / Razorpay)';
    if (key === 'UPI') return 'UPI Transfer';
    if (key === 'BANK_TRANSFER') return 'Bank Transfer (NEFT / IMPS)';
    if (key === 'CASH') return 'Cash';
    if (key === 'CHEQUE') return 'Cheque';
    return String(mode || 'Online Payment').replace(/_/g, ' ');
}

function formatIstDateTime(val) {
    const dt = val ? new Date(val) : new Date();
    if (Number.isNaN(dt.getTime())) return '-';
    return `${dt.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    })} IST`;
}

function numberToIndianWords(num) {
    const n = Math.floor(Number(num) || 0);
    if (n === 0) return 'Zero';
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
        'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const twoDigits = (x) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ' ' + ones[x % 10] : ''}`);
    const threeDigits = (x) => {
        const h = Math.floor(x / 100);
        const rem = x % 100;
        return `${h ? ones[h] + ' Hundred' : ''}${h && rem ? ' ' : ''}${rem ? twoDigits(rem) : ''}`;
    };
    const parts = [];
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const rest = n % 1000;
    if (crore) parts.push(`${twoDigits(crore)} Crore`);
    if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
    if (rest) parts.push(threeDigits(rest));
    return parts.join(' ').trim();
}

function buildPdfBuffer(renderFn) {
    return new Promise((resolve, reject) => {
        const PdfDoc = getPdfDocument();
        const doc = new PdfDoc({ margin: 42, size: 'A4' });
        const chunks = [];
        doc.on('data', (c) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
        renderFn(doc);
        doc.end();
    });
}

async function generateDueReceiptPdf(due, societyName) {
    return buildPdfBuffer((doc) => {
        const pageW = doc.page.width;
        const paidPaise = Number(due.paidAmountPaise || due.amountPaise || 0);
        const paidRupees = Math.round(paidPaise / 100);

        doc.rect(0, 0, pageW, 108).fill('#1E3A8A');
        doc.fillColor('#FFFFFF').fontSize(21).font('Helvetica-Bold').text(societyName || 'Green Valley Apartments', 42, 28);
        doc.fontSize(10.5).font('Helvetica').fillColor('#BFDBFE').text('OFFICIAL MAINTENANCE PAYMENT RECEIPT', 42, 56);
        doc.fontSize(9).fillColor('#DBEAFE').text('OneSociety Transparent Maintenance Ledger', 42, 74);

        doc.roundedRect(pageW - 134, 34, 92, 30, 15).fill('#DCFCE7');
        doc.fillColor('#15803D').fontSize(11).font('Helvetica-Bold').text('PAID', pageW - 134, 43, { width: 92, align: 'center' });

        doc.roundedRect(42, 130, pageW - 84, 68, 10).fillAndStroke('#F0FDF4', '#BBF7D0');
        doc.fillColor('#166534').fontSize(9.5).font('Helvetica-Bold').text('TOTAL AMOUNT RECEIVED', 58, 144);
        doc.fillColor('#14532D').fontSize(22).font('Helvetica-Bold').text(formatRs(paidPaise), 58, 159);
        doc.fillColor('#15803D').fontSize(9).font('Helvetica').text(
            `(${numberToIndianWords(paidRupees)} Rupees Only)`,
            260,
            165,
            { width: 270, align: 'right' }
        );

        let y = 224;
        doc.fillColor('#0F172A').fontSize(12).font('Helvetica-Bold').text('Payment & Resident Details', 42, y);
        y += 18;
        doc.moveTo(42, y).lineTo(pageW - 42, y).strokeColor('#CBD5E1').stroke();
        y += 8;

        const rows = [
            ['Receipt Number', due.receiptNumber || '-'],
            ['Society Name', societyName || 'Green Valley Apartments'],
            ['Resident Name', due.residentName || 'Flat Resident'],
            ['Flat / Unit', due.flatCode || '-'],
            ['Billing Period', formatBillingMonth(due.billingMonth)],
            ['Charge Description', `Monthly Maintenance Fee (${due.billingMonth || '-'})`],
            ['Payment Mode', formatPaymentMode(due.paymentMode)],
            ['Payment Status', String(due.status || 'PAID').toUpperCase()],
            ['Date & Time Paid', formatIstDateTime(due.paidAt)],
        ];
        if (due.referenceId) {
            rows.push(['Transaction Reference', String(due.referenceId)]);
        }

        rows.forEach(([label, value], idx) => {
            if (idx % 2 === 0) {
                doc.rect(42, y, pageW - 84, 24).fill('#F8FAFC');
            }
            doc.fontSize(10).font('Helvetica-Bold').fillColor('#475569').text(label, 54, y + 7, { width: 175 });
            doc.fontSize(10).font('Helvetica').fillColor('#0F172A').text(String(value), 235, y + 7, { width: 300 });
            y += 24;
        });

        doc.rect(42, 250, pageW - 84, y - 250).strokeColor('#E2E8F0').stroke();

        y += 28;
        doc.roundedRect(42, y, pageW - 84, 52, 8).fillAndStroke('#EFF6FF', '#BFDBFE');
        doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#1E3A8A').text('Verified Digital Receipt', 54, y + 11);
        doc.fontSize(8.5).font('Helvetica').fillColor('#1E40AF').text(
            'This receipt is digitally recorded in the society transparent double-entry ledger. No physical signature is required.',
            54,
            y + 26,
            { width: pageW - 108 }
        );

        doc.fontSize(8.5).fillColor('#64748B').text(
            `Generated on ${formatIstDateTime(new Date())}  |  OneSociety Platform`,
            42,
            doc.page.height - 54,
            { width: pageW - 84, align: 'center' }
        );
    });
}

async function generateMonthlyStatementPdf(accounts, monthKey, societyName) {
    return buildPdfBuffer((doc) => {
        const targetMonth = monthKey || new Date().toISOString().slice(0, 7);
        const entries = (accounts.entries || []).filter((e) => {
            if (!monthKey) return true;
            const d = new Date(e.date);
            const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
            return ym === targetMonth;
        });

        let periodIncomePaise = 0;
        let periodExpensePaise = 0;
        const categoryTotals = {};
        const flagged = [];

        for (const e of entries) {
            if (e.entryType === 'INCOME') {
                periodIncomePaise += e.amountPaise;
            } else {
                periodExpensePaise += e.amountPaise;
                categoryTotals[e.category] = (categoryTotals[e.category] || 0) + e.amountPaise;
                if (e.isAnomaly) flagged.push(e);
            }
        }

        doc.rect(0, 0, doc.page.width, 96).fill('#1E3A8A');
        doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text(societyName || 'OneSociety', 42, 26);
        doc.fontSize(11).font('Helvetica').fillColor('#DBEAFE').text(
            `MONTHLY MAINTENANCE STATEMENT (${monthKey ? targetMonth : 'ALL MONTHS'})`,
            42,
            54
        );

        let y = 118;
        doc.fillColor('#0F172A').fontSize(12).font('Helvetica-Bold').text('Financial Summary', 42, y);
        y += 18;
        doc.moveTo(42, y).lineTo(553, y).strokeColor('#CBD5E1').stroke();
        y += 12;

        const summaryRows = [
            ['Current Treasury Balance', formatRs(accounts.currentBalancePaise)],
            ['Period Total Income', formatRs(periodIncomePaise)],
            ['Period Total Expenses', formatRs(periodExpensePaise)],
            ['Anomalies Flagged (>30% above 6-mo avg)', String(flagged.length)],
        ];

        for (const [label, val] of summaryRows) {
            doc.fontSize(10).font('Helvetica-Bold').fillColor('#475569').text(label, 42, y);
            doc.fontSize(10).font('Helvetica-Bold').fillColor('#0F172A').text(val, 280, y);
            y += 18;
        }

        if (flagged.length > 0) {
            y += 10;
            doc.fillColor('#B91C1C').fontSize(11.5).font('Helvetica-Bold').text('Flagged Spending Anomalies (>30% above 6-month average)', 42, y);
            y += 18;
            for (const a of flagged) {
                if (y > 740) {
                    doc.addPage();
                    y = 42;
                }
                doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#991B1B').text(
                    `[ANOMALY] ${a.category} - ${formatRs(a.amountPaise)} (+${a.percentAboveAvg}% vs 6-mo avg ${formatRs(a.sixMonthAvgPaise)})`,
                    42,
                    y,
                    { width: 510 }
                );
                y += 15;
            }
        }

        y += 12;
        doc.fillColor('#0F172A').fontSize(11.5).font('Helvetica-Bold').text('Category Breakdown', 42, y);
        y += 16;
        doc.moveTo(42, y).lineTo(553, y).strokeColor('#CBD5E1').stroke();
        y += 8;
        for (const [cat, paise] of Object.entries(categoryTotals)) {
            if (y > 750) {
                doc.addPage();
                y = 42;
            }
            doc.fontSize(9.5).font('Helvetica').fillColor('#334155').text(cat, 42, y, { width: 300 });
            doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#0F172A').text(formatRs(paise), 350, y);
            y += 16;
        }

        y += 12;
        if (y > 720) {
            doc.addPage();
            y = 42;
        }
        doc.fillColor('#0F172A').fontSize(11.5).font('Helvetica-Bold').text(`Ledger Transactions (${entries.length})`, 42, y);
        y += 16;
        doc.moveTo(42, y).lineTo(553, y).strokeColor('#CBD5E1').stroke();
        y += 8;

        for (const e of entries.slice(0, 60)) {
            if (y > 750) {
                doc.addPage();
                y = 42;
            }
            const dStr = new Date(e.date).toISOString().slice(0, 10);
            const sign = e.entryType === 'INCOME' ? '+' : '-';
            const flagTag = e.isAnomaly ? ` [ANOMALY +${e.percentAboveAvg}%]` : '';
            doc.fontSize(9).font('Helvetica-Bold').fillColor(e.isAnomaly ? '#B91C1C' : '#0F172A').text(
                `${dStr} | ${e.category}${flagTag}`,
                42,
                y,
                { width: 360 }
            );
            doc.fontSize(9).font('Helvetica-Bold').fillColor(e.entryType === 'INCOME' ? '#15803D' : '#DC2626').text(
                `${sign}${formatRs(e.amountPaise)}`,
                410,
                y,
                { width: 140, align: 'right' }
            );
            y += 13;
            doc.fontSize(8.5).font('Helvetica').fillColor('#64748B').text(
                `${e.payeeOrPayer || ''} - ${e.description || ''}`,
                42,
                y,
                { width: 500 }
            );
            y += 16;
        }
    });
}
