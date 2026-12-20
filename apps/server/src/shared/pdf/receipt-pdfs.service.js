"use strict";
const {
    buildPdfBuffer,
    drawHeaderBanner,
    drawKeyValueSection,
    drawVerifiedNoteBox,
    drawFooter,
    renderStandardReceiptPdf,
} = require("./pdf-builder");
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
} = require("./pdf-i18n");

function buildAmountWords(paise, lang) {
    const rupees = Math.round(Number(paise || 0) / 100);
    return `(${numberToIndianWords(rupees, lang)} ${tPdf("rupeesOnly", lang)})`;
}

function buildFooter(lang) {
    return `${tPdf("generatedOn", lang)} ${formatIstDateTime(new Date(), lang)}  |  ${tPdf("brandName", lang)}`;
}

async function generateGroupBuyingReceiptPdf(data, lang = "en") {
    const l = normalizePdfLang(lang);
    const rawSociety = data.societyName || "Green Valley Apartments";
    const rawResident = data.residentName || "Flat Resident";
    const rawProduct = data.productName || "Group Order";
    const rawUnit = data.unit || "units";

    const dynMap = await resolveDynamicMap([rawSociety, rawResident, rawProduct, rawUnit], l);
    const tr = (v) => dynMap.get(String(v).trim()) || String(v);

    const paidPaise = Number(data.totalAmountPaise || 0);
    const unitPricePaise = Number(data.unitPricePaise || 0);
    const individualPaise = Number(data.individualPricePaise || 0);
    const qty = Number(data.quantityWanted || 0);
    const savingsPaise = individualPaise > unitPricePaise ? (individualPaise - unitPricePaise) * qty : 0;
    const isRefunded = String(data.status || "").toUpperCase() === "REFUNDED";

    return renderStandardReceiptPdf({
        societyName: tr(rawSociety),
        subtitle: tPdf("groupBuySubtitle", l),
        tagline: tPdf("groupBuyTagline", l),
        badgeText: formatStatus(data.status || "PAID", l),
        badgeBg: isRefunded ? "#E0F2FE" : "#DCFCE7",
        badgeColor: isRefunded ? "#0369A1" : "#15803D",
        amountLabel: tPdf("totalAmountReceived", l),
        amountPaise: paidPaise,
        amountWordsText: buildAmountWords(paidPaise, l),
        sectionTitle: tPdf("orderSummary", l),
        rows: [
            [tPdf("receiptNumber", l), data.receiptNumber || "-"],
            [tPdf("orderReference", l), data.orderId || "-"],
            [tPdf("societyName", l), tr(rawSociety)],
            [tPdf("residentName", l), tr(rawResident)],
            [tPdf("flatUnit", l), data.flatNumber || "-"],
            [tPdf("productName", l), tr(rawProduct)],
            [tPdf("quantityOrdered", l), `${qty} ${tr(rawUnit)}`],
            [tPdf("lockedUnitPrice", l), formatCurrency(unitPricePaise, l)],
            ...(individualPaise > 0 ? [[tPdf("individualMarketPrice", l), formatCurrency(individualPaise, l)]] : []),
            ...(savingsPaise > 0 ? [[tPdf("estimatedSavings", l), formatCurrency(savingsPaise, l)]] : []),
            [tPdf("paymentMode", l), formatPaymentMode(data.paymentMode || "RAZORPAY", l)],
            [tPdf("paymentStatus", l), formatStatus(data.status || "PAID", l)],
            ...(data.razorpayOrderId ? [[tPdf("razorpayOrderId", l), String(data.razorpayOrderId)]] : []),
            ...(data.razorpayPaymentId ? [[tPdf("razorpayPaymentId", l), String(data.razorpayPaymentId)]] : []),
            [tPdf("dateTimePaid", l), formatIstDateTime(data.paidAt, l)],
        ],
        noteTitle: tPdf("verifiedDigitalReceipt", l),
        noteBody: tPdf("escrowProtectedNote", l),
        footerText: buildFooter(l),
        formatAmountFn: (p, useRupee) => formatCurrency(p, l, useRupee),
    });
}

async function generateServicePaymentReceiptPdf(data, lang = "en") {
    const l = normalizePdfLang(lang);
    const rawSociety = data.societyName || "Green Valley Apartments";
    const rawSeeker = data.seekerName || "Resident";
    const rawProvider = data.providerName || "Service Provider";
    const rawCategory = data.category || "Service";

    const dynMap = await resolveDynamicMap([rawSociety, rawSeeker, rawProvider, rawCategory], l);
    const tr = (v) => dynMap.get(String(v).trim()) || String(v);
    const paidPaise = Number(data.amountPaise || 0);
    const isConfirmed = String(data.status || "").toUpperCase() === "CONFIRMED";

    const rows = [
        [tPdf("receiptNumber", l), data.receiptNumber || "-"],
        [tPdf("societyName", l), tr(rawSociety)],
        [tPdf("residentName", l), tr(rawSeeker)],
        [tPdf("serviceProvider", l), tr(rawProvider)],
        [tPdf("serviceCategory", l), tr(rawCategory)],
    ];
    if (data.cycleMonth) {
        rows.push([tPdf("billingCycle", l), formatBillingMonth(data.cycleMonth, l)]);
    }
    rows.push(
        [tPdf("paymentMode", l), formatPaymentMode(data.mode || "IN_APP", l)],
        [tPdf("paymentStatus", l), formatStatus(data.status || "CONFIRMED", l)],
        [tPdf("dateTimePaid", l), formatIstDateTime(data.paidAt, l)]
    );
    if (data.confirmedAt) {
        rows.push([tPdf("confirmedAt", l), formatIstDateTime(data.confirmedAt, l)]);
    }
    if (data.offlineReference) {
        rows.push([tPdf("transactionReference", l), String(data.offlineReference)]);
    }

    return renderStandardReceiptPdf({
        societyName: tr(rawSociety),
        subtitle: tPdf("servicePaySubtitle", l),
        tagline: tPdf("servicePayTagline", l),
        badgeText: formatStatus(data.status || "CONFIRMED", l),
        badgeBg: isConfirmed ? "#DCFCE7" : "#E0F2FE",
        badgeColor: isConfirmed ? "#15803D" : "#0369A1",
        amountLabel: tPdf("totalAmountReceived", l),
        amountPaise: paidPaise,
        amountWordsText: buildAmountWords(paidPaise, l),
        sectionTitle: tPdf("serviceDetails", l),
        rows,
        noteTitle: tPdf("verifiedDigitalReceipt", l),
        noteBody: tPdf("serviceReceiptNote", l),
        footerText: buildFooter(l),
        formatAmountFn: (p, useRupee) => formatCurrency(p, l, useRupee),
    });
}

async function generateRentalReceiptPdf(data, lang = "en") {
    const l = normalizePdfLang(lang);
    const rawSociety = data.societyName || "Green Valley Apartments";
    const rawItem = data.itemName || "Rental Item";
    const rawOwner = data.ownerName || "Owner";
    const rawRenter = data.renterName || "Renter";

    const dynMap = await resolveDynamicMap([rawSociety, rawItem, rawOwner, rawRenter], l);
    const tr = (v) => dynMap.get(String(v).trim()) || String(v);

    const chargePaise = Number(data.chargePaise || 0);
    const depositPaise = Number(data.depositPaise || 0);
    const totalPaise = Number(data.totalEscrowPaise || (chargePaise + depositPaise));
    const unitKey = String(data.billingUnit || "").toUpperCase().startsWith("DAY") ? "daysUnit" : "hoursUnit";

    const rows = [
        [tPdf("receiptNumber", l), data.receiptNumber || "-"],
        [tPdf("societyName", l), tr(rawSociety)],
        [tPdf("rentalItem", l), tr(rawItem)],
        [tPdf("renterName", l), tr(rawRenter)],
        [tPdf("ownerName", l), tr(rawOwner)],
        [tPdf("bookedDuration", l), `${Number(data.bookedUnits || 1)} ${tPdf(unitKey, l)}`],
        [tPdf("rentalCharge", l), formatCurrency(chargePaise, l)],
        [tPdf("securityDeposit", l), formatCurrency(depositPaise, l)],
        [tPdf("totalEscrowAmount", l), formatCurrency(totalPaise, l)],
    ];
    if (Number(data.extraChargePaise || 0) > 0) {
        rows.push([tPdf("overtimeCharges", l), formatCurrency(data.extraChargePaise, l)]);
    }
    if (Number(data.depositRefundedPaise || 0) > 0) {
        rows.push([tPdf("refundToRenter", l), formatCurrency(data.depositRefundedPaise, l)]);
    }
    if (Number(data.finalChargeReleasedPaise || 0) > 0) {
        rows.push([tPdf("payoutToOwner", l), formatCurrency(data.finalChargeReleasedPaise, l)]);
    }
    rows.push(
        [tPdf("paymentStatus", l), formatStatus(data.status || "PAID_IN_ESCROW", l)],
        [tPdf("dateTimePaid", l), formatIstDateTime(data.settledAt || data.createdAt, l)]
    );

    return renderStandardReceiptPdf({
        societyName: tr(rawSociety),
        subtitle: tPdf("rentalSubtitle", l),
        tagline: tPdf("rentalTagline", l),
        badgeText: formatStatus(data.status || "PAID_IN_ESCROW", l),
        amountLabel: tPdf("totalEscrowAmount", l),
        amountPaise: totalPaise,
        amountWordsText: buildAmountWords(totalPaise, l),
        sectionTitle: tPdf("rentalDetails", l),
        rows,
        noteTitle: tPdf("verifiedDigitalReceipt", l),
        noteBody: tPdf("rentalReceiptNote", l),
        footerText: buildFooter(l),
        formatAmountFn: (p, useRupee) => formatCurrency(p, l, useRupee),
    });
}

async function generateSalaryReceiptPdf(data, lang = "en") {
    const l = normalizePdfLang(lang);
    const rawSociety = data.societyName || "Green Valley Apartments";
    const rawPayee = data.payeeOrPayer || "Security Guard";
    const rawDesc = data.description || "";
    const dynMap = await resolveDynamicMap([rawSociety, rawPayee, rawDesc], l);
    const tr = (v) => dynMap.get(String(v).trim()) || String(v);
    const paidPaise = Number(data.amountPaise || 0);

    const rows = [
        [tPdf("voucherEntryNumber", l), data.entryNumber || "-"],
        [tPdf("societyName", l), tr(rawSociety)],
        [tPdf("staffMember", l), tr(rawPayee)],
        [tPdf("payrollMonth", l), formatBillingMonth(data.payrollMonth, l)],
        [tPdf("paymentMode", l), formatPaymentMode(data.paymentMode || "BANK_TRANSFER", l)],
        [tPdf("paymentStatus", l), formatStatus(data.status || "CREDITED", l)],
        [tPdf("dateCredited", l), formatIsoDateLocalized(data.date, l)],
    ];
    if (rawDesc) {
        rows.push([tPdf("descriptionLabel", l), tr(rawDesc)]);
    }

    return renderStandardReceiptPdf({
        societyName: tr(rawSociety),
        subtitle: tPdf("salarySubtitle", l),
        tagline: tPdf("salaryTagline", l),
        badgeText: formatStatus(data.status || "CREDITED", l),
        amountLabel: tPdf("totalAmountReceived", l),
        amountPaise: paidPaise,
        amountWordsText: buildAmountWords(paidPaise, l),
        sectionTitle: tPdf("salaryDetails", l),
        rows,
        noteTitle: tPdf("verifiedDigitalReceipt", l),
        noteBody: tPdf("salaryReceiptNote", l),
        footerText: buildFooter(l),
        formatAmountFn: (p, useRupee) => formatCurrency(p, l, useRupee),
    });
}

async function generateAuditReportPdf(data, lang = "en") {
    const l = normalizePdfLang(lang);
    const reports = data.reports || {};
    const dashboard = data.dashboard || {};
    const rawSociety = data.societyName || "Green Valley Apartments";
    const byCategory = reports.byCategory || {};
    const byBlock = reports.byBlock || {};
    const spendingByCategory = reports.spendingByCategory || {};
    const repeatAreas = reports.repeatProblemAreas || [];

    const dynamicStrings = [
        rawSociety,
        ...Object.keys(byCategory),
        ...Object.keys(spendingByCategory),
        ...repeatAreas.map((r) => r.area),
        ...repeatAreas.map((r) => r.category),
    ];
    const dynMap = await resolveDynamicMap(dynamicStrings, l);
    const tr = (v) => dynMap.get(String(v).trim()) || String(v);

    const totalIssues = Number(reports.totalIssues ?? dashboard.totalIssuesCount ?? 0);
    const resolvedCount = Number(reports.resolvedCount ?? dashboard.solvedCount ?? 0);
    const reopenRate = Number(reports.reopenRatePercent ?? 0);
    const totalSpentPaise =
        Object.values(spendingByCategory).reduce((s, v) => s + (Number(v) || 0), 0) ||
        Number(dashboard.totalSpentThisMonthPaise || 0);

    return buildPdfBuffer((doc, fonts) => {
        const useRupee = fonts.regular !== "Helvetica";
        drawHeaderBanner(doc, fonts, {
            title: tr(rawSociety),
            subtitle: tPdf("auditReportTitle", l),
            tagline: tPdf("auditReportTagline", l),
        });

        let y = drawKeyValueSection(doc, fonts, {
            startY: 128,
            sectionTitle: tPdf("auditOverview", l),
            rows: [
                [tPdf("totalIssuesReported", l), String(totalIssues)],
                [tPdf("issuesSolved", l), String(resolvedCount)],
                [tPdf("reopenRate", l), `${reopenRate}%`],
                [tPdf("totalRepairSpend", l), formatCurrency(totalSpentPaise, l, useRupee)],
            ],
        });

        const catRows = Object.entries(byCategory)
            .sort((a, b) => b[1] - a[1])
            .map(([cat, count]) => [tr(cat), `${count} ${tPdf("issuesCountUnit", l)}`]);
        y = drawKeyValueSection(doc, fonts, {
            startY: y + 18,
            sectionTitle: tPdf("categoryDistribution", l),
            rows: catRows.length > 0 ? catRows : [[tPdf("noDataAvailable", l), "-"]],
        });

        const blockRows = Object.entries(byBlock)
            .sort((a, b) => b[1] - a[1])
            .map(([blk, count]) => [blk === "Common" ? tr("Common") : blk, `${count} ${tPdf("issuesCountUnit", l)}`]);
        y = drawKeyValueSection(doc, fonts, {
            startY: y + 18,
            sectionTitle: tPdf("blockDistribution", l),
            rows: blockRows.length > 0 ? blockRows : [[tPdf("noDataAvailable", l), "-"]],
        });

        const spendRows = Object.entries(spendingByCategory)
            .sort((a, b) => b[1] - a[1])
            .map(([cat, paise]) => [tr(cat), formatCurrency(paise, l, useRupee)]);
        if (spendRows.length > 0) {
            y = drawKeyValueSection(doc, fonts, {
                startY: y + 18,
                sectionTitle: tPdf("repairSpendByCategory", l),
                rows: spendRows,
            });
        }

        if (repeatAreas.length > 0) {
            y = drawKeyValueSection(doc, fonts, {
                startY: y + 18,
                sectionTitle: tPdf("repeatAreas", l),
                rows: repeatAreas.slice(0, 10).map((a) => [`${tr(a.area)} (${tr(a.category)})`, `${a.count} ${tPdf("issuesCountUnit", l)}`]),
            });
        }

        drawVerifiedNoteBox(doc, fonts, {
            y,
            title: tPdf("verifiedDigitalReceipt", l),
            body: tPdf("auditReportNote", l),
        });

        drawFooter(doc, fonts, buildFooter(l));
    });
}

module.exports = {
    generateGroupBuyingReceiptPdf,
    generateServicePaymentReceiptPdf,
    generateRentalReceiptPdf,
    generateSalaryReceiptPdf,
    generateAuditReportPdf,
};
