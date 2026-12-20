"use strict";
const fs = require("fs");

let PDFDocument = null;
function getPdfDocument() {
    if (!PDFDocument) {
        PDFDocument = require("pdfkit");
    }
    return PDFDocument;
}

const FONT_CANDIDATES = [
    {
        path: "C:/Windows/Fonts/Nirmala.ttc",
        regularFamily: "NirmalaUI",
        boldFamily: "NirmalaUI-Bold",
    },
    {
        path: "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
        regularFamily: null,
        boldFamily: null,
    },
];

function configurePdfFonts(doc) {
    for (const candidate of FONT_CANDIDATES) {
        if (fs.existsSync(candidate.path)) {
            try {
                if (candidate.regularFamily) {
                    doc.registerFont("DocRegular", candidate.path, candidate.regularFamily);
                    doc.registerFont("DocBold", candidate.path, candidate.boldFamily || candidate.regularFamily);
                } else {
                    doc.registerFont("DocRegular", candidate.path);
                    doc.registerFont("DocBold", candidate.path);
                }
                return { regular: "DocRegular", bold: "DocBold" };
            } catch {
                // Fall back to standard fonts if OS font fails to load
            }
        }
    }
    return { regular: "Helvetica", bold: "Helvetica-Bold" };
}

function buildPdfBuffer(renderFn) {
    return new Promise((resolve, reject) => {
        const PdfDoc = getPdfDocument();
        const doc = new PdfDoc({ margin: 42, size: "A4" });
        const fonts = configurePdfFonts(doc);
        const chunks = [];
        doc.on("data", (c) => chunks.push(c));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
        renderFn(doc, fonts);
        doc.end();
    });
}

function drawHeaderBanner(doc, fonts, { title, subtitle, tagline, badgeText, badgeBg = "#DCFCE7", badgeColor = "#15803D" }) {
    const pageW = doc.page.width;
    doc.rect(0, 0, pageW, 108).fill("#1E3A8A");
    const titleMaxW = badgeText ? pageW - 210 : pageW - 84;
    doc.fillColor("#FFFFFF").fontSize(19).font(fonts.bold).text(String(title || "OneSociety"), 42, 24, { width: titleMaxW, ellipsis: true });
    if (subtitle) {
        doc.fontSize(10.5).font(fonts.regular).fillColor("#BFDBFE").text(String(subtitle), 42, 54, { width: titleMaxW });
    }
    if (tagline) {
        doc.fontSize(9).font(fonts.regular).fillColor("#DBEAFE").text(String(tagline), 42, 74, { width: titleMaxW });
    }
    if (badgeText) {
        const badgeW = 118;
        const badgeX = pageW - 42 - badgeW;
        doc.roundedRect(badgeX, 34, badgeW, 30, 15).fill(badgeBg);
        doc.fillColor(badgeColor).fontSize(9.5).font(fonts.bold).text(String(badgeText), badgeX + 6, 42, {
            width: badgeW - 12,
            align: "center",
        });
    }
}

function drawAmountHighlightCard(doc, fonts, { y = 128, label, amountText, rightNote, fill = "#F0FDF4", stroke = "#BBF7D0", labelColor = "#166534", amountColor = "#14532D", noteColor = "#15803D" }) {
    const pageW = doc.page.width;
    const cardW = pageW - 84;
    const noteH = rightNote ? doc.font(fonts.regular).fontSize(9).heightOfString(String(rightNote), { width: 250 }) : 0;
    const boxH = Math.max(68, Math.ceil(noteH) + 38);
    doc.roundedRect(42, y, cardW, boxH, 10).fillAndStroke(fill, stroke);
    doc.fillColor(labelColor).fontSize(9.5).font(fonts.bold).text(String(label || ""), 58, y + 12, { width: cardW - 32 });
    doc.fillColor(amountColor).fontSize(21).font(fonts.bold).text(String(amountText || ""), 58, y + 29, { width: 240 });
    if (rightNote) {
        doc.fillColor(noteColor).fontSize(9).font(fonts.regular).text(String(rightNote), pageW - 308, y + 32, {
            width: 250,
            align: "right",
        });
    }
    return y + boxH;
}

function drawKeyValueSection(doc, fonts, { startY, sectionTitle, rows }) {
    const pageW = doc.page.width;
    const tableW = pageW - 84;
    let y = startY;

    if (y > 680) {
        doc.addPage();
        y = 42;
    }

    doc.fillColor("#0F172A").fontSize(12).font(fonts.bold).text(String(sectionTitle), 42, y, { width: tableW });
    y += 18;
    doc.moveTo(42, y).lineTo(pageW - 42, y).strokeColor("#CBD5E1").stroke();
    y += 8;

    const tableTop = y;
    let blockStart = tableTop;

    rows.forEach(([label, value], idx) => {
        const cleanLabel = String(label ?? "-");
        const cleanValue = String(value ?? "-");
        doc.font(fonts.bold).fontSize(9.5);
        const lh = doc.heightOfString(cleanLabel, { width: 175 });
        doc.font(fonts.regular).fontSize(9.5);
        const vh = doc.heightOfString(cleanValue, { width: 295 });
        const rowH = Math.max(24, Math.ceil(Math.max(lh, vh)) + 12);

        if (y + rowH > 740) {
            doc.rect(42, blockStart, tableW, y - blockStart).strokeColor("#E2E8F0").stroke();
            doc.addPage();
            y = 42;
            blockStart = y;
        }

        if (idx % 2 === 0) {
            doc.rect(42, y, tableW, rowH).fill("#F8FAFC");
        }
        doc.fontSize(9.5).font(fonts.bold).fillColor("#475569").text(cleanLabel, 54, y + 6, { width: 175 });
        doc.fontSize(9.5).font(fonts.regular).fillColor("#0F172A").text(cleanValue, 236, y + 6, { width: 295 });
        y += rowH;
    });

    if (y > blockStart) {
        doc.rect(42, blockStart, tableW, y - blockStart).strokeColor("#E2E8F0").stroke();
    }
    return y;
}

function drawVerifiedNoteBox(doc, fonts, { y, title, body, fill = "#EFF6FF", stroke = "#BFDBFE", titleColor = "#1E3A8A", bodyColor = "#1E40AF" }) {
    const pageW = doc.page.width;
    const boxW = pageW - 84;
    const bodyH = doc.font(fonts.regular).fontSize(8.5).heightOfString(String(body || ""), { width: boxW - 24 });
    const boxH = Math.max(52, Math.ceil(bodyH) + 34);
    let topY = y + 20;
    if (topY + boxH > doc.page.height - 72) {
        doc.addPage();
        topY = 42;
    }
    doc.roundedRect(42, topY, boxW, boxH, 8).fillAndStroke(fill, stroke);
    doc.fontSize(9.5).font(fonts.bold).fillColor(titleColor).text(String(title || ""), 54, topY + 10, { width: boxW - 24 });
    doc.fontSize(8.5).font(fonts.regular).fillColor(bodyColor).text(String(body || ""), 54, topY + 25, { width: boxW - 24 });
    return topY + boxH;
}

function drawFooter(doc, fonts, footerText) {
    const pageW = doc.page.width;
    doc.fontSize(8.5).font(fonts.regular).fillColor("#64748B").text(
        String(footerText || ""),
        42,
        doc.page.height - 54,
        { width: pageW - 84, align: "center" }
    );
}

function renderStandardReceiptPdf({
    societyName,
    subtitle,
    tagline,
    badgeText,
    badgeBg = "#DCFCE7",
    badgeColor = "#15803D",
    amountLabel,
    amountTextFallback,
    amountPaise,
    amountWordsText,
    sectionTitle,
    rows,
    noteTitle,
    noteBody,
    footerText,
    formatAmountFn,
}) {
    return buildPdfBuffer((doc, fonts) => {
        const useRupee = fonts.regular !== "Helvetica";
        const amountText = formatAmountFn
            ? formatAmountFn(amountPaise, useRupee)
            : String(amountTextFallback || "");

        drawHeaderBanner(doc, fonts, {
            title: societyName,
            subtitle,
            tagline,
            badgeText,
            badgeBg,
            badgeColor,
        });

        const afterAmountY = drawAmountHighlightCard(doc, fonts, {
            y: 128,
            label: amountLabel,
            amountText,
            rightNote: amountWordsText,
        });

        const afterTableY = drawKeyValueSection(doc, fonts, {
            startY: afterAmountY + 22,
            sectionTitle,
            rows,
        });

        drawVerifiedNoteBox(doc, fonts, {
            y: afterTableY,
            title: noteTitle,
            body: noteBody,
        });

        drawFooter(doc, fonts, footerText);
    });
}

function sendPdfResponse(res, filename, pdfBuffer) {
    const safeName = String(filename || "document.pdf").replace(/["\r\n]/g, "_");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(pdfBuffer);
}

module.exports = {
    configurePdfFonts,
    buildPdfBuffer,
    drawHeaderBanner,
    drawAmountHighlightCard,
    drawKeyValueSection,
    drawVerifiedNoteBox,
    drawFooter,
    renderStandardReceiptPdf,
    sendPdfResponse,
};
