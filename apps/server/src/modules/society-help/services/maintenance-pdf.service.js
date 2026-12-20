"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateDueReceiptPdf = generateDueReceiptPdf;
exports.generateMonthlyStatementPdf = generateMonthlyStatementPdf;

const {
    buildPdfBuffer,
    drawHeaderBanner,
    drawAmountHighlightCard,
    drawKeyValueSection,
    drawVerifiedNoteBox,
    drawFooter,
} = require("../../../shared/pdf/pdf-builder");
const {
    normalizePdfLang,
    resolveDynamicMap,
    tPdf,
    formatStatus,
    formatPaymentMode,
    formatCurrency,
    formatBillingMonth,
    formatIstDateTime,
    formatIsoDateLocalized,
    numberToIndianWords,
} = require("../../../shared/pdf/pdf-i18n");

async function generateDueReceiptPdf(due, societyName, lang = "en") {
    const l = normalizePdfLang(lang);
    const rawSociety = societyName || "Green Valley Apartments";
    const rawResident = due.residentName || "Flat Resident";
    const rawMonthCode = due.billingMonth || "-";
    const dynMap = await resolveDynamicMap([rawSociety, rawResident], l);

    const locSociety = dynMap.get(rawSociety) || rawSociety;
    const locResident = dynMap.get(rawResident) || rawResident;
    const locBillingMonth = formatBillingMonth(due.billingMonth, l);
    const locChargeDesc = `${tPdf("monthlyMaintenanceFee", l)} (${rawMonthCode})`;

    return buildPdfBuffer((doc, fonts) => {
        const useRupee = fonts.regular !== "Helvetica";
        const paidPaise = Number(due.paidAmountPaise || due.amountPaise || 0);
        const paidRupees = Math.round(paidPaise / 100);
        const amountWords = `(${numberToIndianWords(paidRupees, l)} ${tPdf("rupeesOnly", l)})`;

        drawHeaderBanner(doc, fonts, {
            title: locSociety,
            subtitle: tPdf("officialMaintenanceSubtitle", l),
            tagline: tPdf("transparentLedgerTagline", l),
            badgeText: formatStatus(due.status || "PAID", l),
        });

        const afterAmountY = drawAmountHighlightCard(doc, fonts, {
            y: 128,
            label: tPdf("totalAmountReceived", l),
            amountText: formatCurrency(paidPaise, l, useRupee),
            rightNote: amountWords,
        });

        const rows = [
            [tPdf("receiptNumber", l), due.receiptNumber || "-"],
            [tPdf("societyName", l), locSociety],
            [tPdf("residentName", l), locResident],
            [tPdf("flatUnit", l), due.flatCode || "-"],
            [tPdf("billingPeriod", l), locBillingMonth],
            [tPdf("chargeDescription", l), locChargeDesc],
            [tPdf("paymentMode", l), formatPaymentMode(due.paymentMode, l)],
            [tPdf("paymentStatus", l), formatStatus(due.status || "PAID", l)],
            [tPdf("dateTimePaid", l), formatIstDateTime(due.paidAt, l)],
        ];
        if (due.referenceId) {
            rows.push([tPdf("transactionReference", l), String(due.referenceId)]);
        }

        const afterTableY = drawKeyValueSection(doc, fonts, {
            startY: afterAmountY + 22,
            sectionTitle: tPdf("paymentResidentDetails", l),
            rows,
        });

        drawVerifiedNoteBox(doc, fonts, {
            y: afterTableY,
            title: tPdf("verifiedDigitalReceipt", l),
            body: tPdf("verifiedDigitalReceiptNote", l),
        });

        drawFooter(
            doc,
            fonts,
            `${tPdf("generatedOn", l)} ${formatIstDateTime(new Date(), l)}  |  ${tPdf("brandName", l)}`
        );
    });
}

async function generateMonthlyStatementPdf(accounts, monthKey, societyName, lang = "en") {
    const l = normalizePdfLang(lang);
    const targetMonth = monthKey || new Date().toISOString().slice(0, 7);
    const entries = (accounts.entries || []).filter((e) => {
        if (!monthKey) return true;
        const d = new Date(e.date);
        const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
        return ym === targetMonth;
    });

    let periodIncomePaise = 0;
    let periodExpensePaise = 0;
    const categoryTotals = {};
    const flagged = [];

    for (const e of entries) {
        if (e.entryType === "INCOME") {
            periodIncomePaise += e.amountPaise;
        } else {
            periodExpensePaise += e.amountPaise;
            categoryTotals[e.category] = (categoryTotals[e.category] || 0) + e.amountPaise;
            if (e.isAnomaly) flagged.push(e);
        }
    }

    const rawSociety = societyName || "Green Valley Apartments";
    const dynamicStrings = [rawSociety];
    for (const cat of Object.keys(categoryTotals)) dynamicStrings.push(cat);
    for (const a of flagged) dynamicStrings.push(a.category);
    for (const e of entries.slice(0, 60)) {
        if (e.category) dynamicStrings.push(e.category);
        if (e.payeeOrPayer) dynamicStrings.push(e.payeeOrPayer);
        if (e.description) dynamicStrings.push(e.description);
    }
    const dynMap = await resolveDynamicMap(dynamicStrings, l);
    const tr = (v) => (v ? dynMap.get(String(v).trim()) || String(v) : "");

    const periodLabel = monthKey
        ? /^\d{4}-\d{2}$/.test(targetMonth)
            ? formatBillingMonth(targetMonth, l)
            : targetMonth
        : tPdf("allMonths", l);

    return buildPdfBuffer((doc, fonts) => {
        const useRupee = fonts.regular !== "Helvetica";
        const pageW = doc.page.width;

        drawHeaderBanner(doc, fonts, {
            title: tr(rawSociety),
            subtitle: `${tPdf("monthlyStatementTitle", l)} (${periodLabel})`,
            tagline: tPdf("transparentLedgerTagline", l),
        });

        let y = 128;
        const summaryRows = [
            [tPdf("currentTreasuryBalance", l), formatCurrency(accounts.currentBalancePaise, l, useRupee)],
            [tPdf("periodTotalIncome", l), formatCurrency(periodIncomePaise, l, useRupee)],
            [tPdf("periodTotalExpenses", l), formatCurrency(periodExpensePaise, l, useRupee)],
            [tPdf("anomaliesFlaggedCount", l), String(flagged.length)],
        ];

        y = drawKeyValueSection(doc, fonts, {
            startY: y,
            sectionTitle: tPdf("financialSummary", l),
            rows: summaryRows,
        });

        if (flagged.length > 0) {
            y += 18;
            if (y > 700) {
                doc.addPage();
                y = 42;
            }
            doc.fillColor("#B91C1C").fontSize(11.5).font(fonts.bold).text(tPdf("flaggedAnomaliesTitle", l), 42, y, { width: pageW - 84 });
            y += 20;
            for (const a of flagged) {
                const line = `[${tPdf("anomalyTag", l)}] ${tr(a.category)} - ${formatCurrency(a.amountPaise, l, useRupee)} (+${a.percentAboveAvg}% ${tPdf("vsSixMonthAvg", l)} ${formatCurrency(a.sixMonthAvgPaise, l, useRupee)})`;
                const h = doc.font(fonts.bold).fontSize(9.5).heightOfString(line, { width: pageW - 84 });
                if (y + h + 6 > 740) {
                    doc.addPage();
                    y = 42;
                }
                doc.fontSize(9.5).font(fonts.bold).fillColor("#991B1B").text(line, 42, y, { width: pageW - 84 });
                y += Math.max(16, Math.ceil(h) + 5);
            }
        }

        const categoryRows = Object.entries(categoryTotals).map(([cat, paise]) => [
            tr(cat),
            formatCurrency(paise, l, useRupee),
        ]);
        if (categoryRows.length > 0) {
            y = drawKeyValueSection(doc, fonts, {
                startY: y + 18,
                sectionTitle: tPdf("categoryBreakdown", l),
                rows: categoryRows,
            });
        } else {
            y += 20;
            doc.fillColor("#64748B").fontSize(9.5).font(fonts.regular).text(tPdf("noCategoryExpenses", l), 42, y, { width: pageW - 84 });
            y += 18;
        }

        y += 20;
        if (y > 700) {
            doc.addPage();
            y = 42;
        }
        doc.fillColor("#0F172A").fontSize(11.5).font(fonts.bold).text(`${tPdf("ledgerTransactions", l)} (${entries.length})`, 42, y, { width: pageW - 84 });
        y += 18;
        doc.moveTo(42, y).lineTo(pageW - 42, y).strokeColor("#CBD5E1").stroke();
        y += 8;

        if (entries.length === 0) {
            doc.fontSize(9.5).font(fonts.regular).fillColor("#64748B").text(tPdf("noLedgerTransactions", l), 42, y, { width: pageW - 84 });
            y += 18;
        }

        for (const e of entries.slice(0, 60)) {
            const dStr = formatIsoDateLocalized(e.date, l);
            const sign = e.entryType === "INCOME" ? "+" : "-";
            const flagTag = e.isAnomaly ? ` [${tPdf("anomalyTag", l)} +${e.percentAboveAvg}%]` : "";
            const headline = `${dStr} | ${tr(e.category)}${flagTag}`;
            const sublineParts = [tr(e.payeeOrPayer), tr(e.description)].filter(Boolean);
            const subline = sublineParts.join(" - ");
            const h1 = doc.font(fonts.bold).fontSize(9).heightOfString(headline, { width: 345 });
            const h2 = subline ? doc.font(fonts.regular).fontSize(8.5).heightOfString(subline, { width: 490 }) : 0;
            const needed = Math.ceil(h1 + h2) + 12;

            if (y + needed > 740) {
                doc.addPage();
                y = 42;
            }
            doc.fontSize(9).font(fonts.bold).fillColor(e.isAnomaly ? "#B91C1C" : "#0F172A").text(headline, 42, y, { width: 345 });
            doc.fontSize(9).font(fonts.bold).fillColor(e.entryType === "INCOME" ? "#15803D" : "#DC2626").text(
                `${sign}${formatCurrency(e.amountPaise, l, useRupee)}`,
                400,
                y,
                { width: pageW - 442, align: "right" }
            );
            y += Math.max(13, Math.ceil(h1) + 2);
            if (subline) {
                doc.fontSize(8.5).font(fonts.regular).fillColor("#64748B").text(subline, 42, y, { width: pageW - 94 });
                y += Math.max(14, Math.ceil(h2) + 4);
            } else {
                y += 4;
            }
        }

        drawVerifiedNoteBox(doc, fonts, {
            y,
            title: tPdf("verifiedDigitalReceipt", l),
            body: tPdf("statementVerifiedNote", l),
        });

        drawFooter(
            doc,
            fonts,
            `${tPdf("generatedOn", l)} ${formatIstDateTime(new Date(), l)}  |  ${tPdf("brandName", l)}`
        );
    });
}
