"use strict";

const renderedTextsByCall = [];

jest.mock("pdfkit", () => {
    const { EventEmitter } = require("events");
    return class MockPDFDocument extends EventEmitter {
        constructor() {
            super();
            this.page = { width: 595.28, height: 841.89 };
            this._texts = [];
            renderedTextsByCall.push(this._texts);
        }
        registerFont() { return this; }
        font() { return this; }
        fontSize() { return this; }
        fillColor() { return this; }
        strokeColor() { return this; }
        rect() { return this; }
        roundedRect() { return this; }
        moveTo() { return this; }
        lineTo() { return this; }
        fill() { return this; }
        stroke() { return this; }
        fillAndStroke() { return this; }
        addPage() { return this; }
        heightOfString(str) {
            return Math.max(12, Math.ceil(String(str || "").length / 40) * 12);
        }
        text(str) {
            if (str !== undefined && str !== null) {
                this._texts.push(String(str));
            }
            return this;
        }
        end() {
            this.emit("data", Buffer.from("%PDF-1.7\n%MockLocalizedPdf\n"));
            this.emit("end");
        }
    };
});

jest.mock("../src/config/supabase", () => ({
    query: jest.fn(),
}));

jest.mock("../src/shared/notifications/notification.service", () => ({
    sendNotification: jest.fn().mockResolvedValue({ id: "notif-1" }),
    sendSocietyNotification: jest.fn().mockResolvedValue({ id: "notif-2" }),
}));

jest.mock("../src/config/socket", () => ({
    io: {
        to: jest.fn(() => ({ emit: jest.fn() })),
    },
}));

const { execFileSync } = require("child_process");
const path = require("path");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const database = require("../src/config/supabase");
const app = require("../src/app").default;
const { resetAllRateLimiters, shutdownRateLimiters } = require("../src/middleware/rateLimiter");
const pdfI18n = require("../src/shared/pdf/pdf-i18n");
const maintPdf = require("../src/modules/society-help/services/maintenance-pdf.service");
const receiptPdfs = require("../src/shared/pdf/receipt-pdfs.service");

describe("Multilingual PDF & Receipt Generation (EN / HI / TE)", () => {
    const societyId = "11111111-1111-1111-1111-111111111111";
    const residentId = "22222222-2222-2222-2222-222222222222";
    const presidentId = "33333333-3333-3333-3333-333333333333";
    const guardId = "44444444-4444-4444-4444-444444444444";
    const dueId = "55555555-5555-5555-5555-555555555555";
    const orderId = "66666666-6666-6666-6666-666666666666";
    const paymentId = "77777777-7777-7777-7777-777777777777";
    const bookingId = "88888888-8888-8888-8888-888888888888";
    const salaryId = "99999999-9999-9999-9999-999999999999";

    let residentToken;
    let presidentToken;
    let guardToken;

    beforeAll(() => {
        process.env.JWT_ACCESS_SECRET = "test-access-secret";
        process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
        residentToken = jwt.sign({ userId: residentId, role: "resident", societyId }, process.env.JWT_ACCESS_SECRET);
        presidentToken = jwt.sign({ userId: presidentId, role: "president", societyId }, process.env.JWT_ACCESS_SECRET);
        guardToken = jwt.sign({ userId: guardId, role: "guard", societyId }, process.env.JWT_ACCESS_SECRET);
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        renderedTextsByCall.length = 0;
        await resetAllRateLimiters();
    });

    afterAll(() => {
        shutdownRateLimiters();
    });

    describe("pdf-i18n helpers", () => {
        it("resolves language preference from query, x-language, or accept-language", () => {
            expect(pdfI18n.resolveRequestLang({ query: { lang: "te" }, headers: { "x-language": "hi" } })).toBe("te");
            expect(pdfI18n.resolveRequestLang({ query: {}, headers: { "x-language": "hi" } })).toBe("hi");
            expect(pdfI18n.resolveRequestLang({ query: {}, headers: { "accept-language": "te-IN,te;q=0.9" } })).toBe("te");
            expect(pdfI18n.resolveRequestLang({ query: {}, headers: {} })).toBe("en");
        });

        it("converts Indian rupees to words cleanly across EN, HI, and TE", () => {
            expect(pdfI18n.numberToIndianWords(2500, "en")).toBe("Two Thousand Five Hundred");
            expect(pdfI18n.numberToIndianWords(2500, "hi")).toBe("दो हजार पांच सौ");
            expect(pdfI18n.numberToIndianWords(2500, "te")).toBe("రెండు వేల ఐదు వందల");
        });

        it("translates structured patterns and billing months deterministically", () => {
            expect(pdfI18n.formatBillingMonth("2026-12", "te")).toBe("డిసెంబర్ 2026");
            expect(pdfI18n.formatBillingMonth("2026-12", "hi")).toBe("दिसंबर 2026");
            expect(pdfI18n.translateStaticSync("Monthly maintenance for 2026-12 (Receipt #REC-202612-A-102)", "te")).toContain("డిసెంబర్ 2026");
            expect(pdfI18n.translateStaticSync("Ramu (Watchman Salary)", "hi")).toContain("रामू");
        });
    });

    describe("Localized text verification & real PDFKit binary smoke test", () => {
        it("renders Telugu-only and Hindi-only labels/values without leaking English labels across all 7 generators", async () => {
            await maintPdf.generateDueReceiptPdf({
                receiptNumber: "REC-202612-A-102",
                residentName: "Suresh Kumar",
                flatCode: "A-102",
                billingMonth: "2026-12",
                amountPaise: 250000,
                paidAmountPaise: 250000,
                paymentMode: "RAZORPAY_SANDBOX",
                status: "PAID",
                paidAt: "2026-12-20T08:00:00Z",
            }, "Green Valley Apartments", "te");

            const teDueTexts = renderedTextsByCall.at(-1).join("\n");
            expect(teDueTexts).toContain("అధికారిక నిర్వహణ చెల్లింపు రసీదు");
            expect(teDueTexts).toContain("చెల్లించబడింది");
            expect(teDueTexts).toContain("సురేష్ కుమార్");
            expect(teDueTexts).not.toContain("OFFICIAL MAINTENANCE PAYMENT RECEIPT");
            expect(teDueTexts).not.toContain("Payment & Resident Details");
            expect(teDueTexts).not.toContain("Rupees Only");

            await maintPdf.generateMonthlyStatementPdf({
                currentBalancePaise: 500000,
                entries: [{
                    entryType: "EXPENSE",
                    date: "2026-12-10T00:00:00Z",
                    category: "Electricity for common areas",
                    amountPaise: 1850000,
                    payeeOrPayer: "TSSPDCL Electricity Board",
                    description: "Common area street lights & corridor meter bill",
                    isAnomaly: true,
                    percentAboveAvg: 48,
                    sixMonthAvgPaise: 1250000,
                }],
            }, "2026-12", "Green Valley Apartments", "hi");

            const hiStmtTexts = renderedTextsByCall.at(-1).join("\n");
            expect(hiStmtTexts).toContain("मासिक रखरखाव विवरण");
            expect(hiStmtTexts).toContain("वित्तीय सारांश");
            expect(hiStmtTexts).toContain("सामान्य क्षेत्रों के लिए बिजली");
            expect(hiStmtTexts).not.toContain("Financial Summary");
            expect(hiStmtTexts).not.toContain("Current Treasury Balance");

            const gbBuf = await receiptPdfs.generateGroupBuyingReceiptPdf({
                receiptNumber: "GRP-1",
                orderId,
                societyName: "Green Valley Apartments",
                residentName: "Suresh Kumar",
                flatNumber: "A-102",
                productName: "Rice",
                unit: "kg",
                quantityWanted: 10,
                unitPricePaise: 5000,
                individualPricePaise: 6500,
                totalAmountPaise: 50000,
                status: "PAID",
                paidAt: "2026-12-18T10:00:00Z",
            }, "te");
            expect(gbBuf.subarray(0, 5).toString()).toBe("%PDF-");
            expect(renderedTextsByCall.at(-1).join("\n")).toContain("బియ్యం");

            await receiptPdfs.generateServicePaymentReceiptPdf({
                receiptNumber: "SRV-1",
                societyName: "Green Valley Apartments",
                seekerName: "Suresh Kumar",
                providerName: "Laxmi",
                category: "Maid",
                cycleMonth: "2026-12",
                amountPaise: 200000,
                mode: "IN_APP",
                status: "CONFIRMED",
                paidAt: "2026-12-15T10:00:00Z",
            }, "hi");
            expect(renderedTextsByCall.at(-1).join("\n")).toContain("आधिकारिक सेवा केंद्र भुगतान रसीद");

            await receiptPdfs.generateRentalReceiptPdf({
                receiptNumber: "RNT-1",
                societyName: "Green Valley Apartments",
                itemName: "Rental Item",
                renterName: "Suresh Kumar",
                ownerName: "Arjun",
                billingUnit: "HOURS",
                bookedUnits: 3,
                chargePaise: 30000,
                depositPaise: 50000,
                totalEscrowPaise: 80000,
                status: "PAID_IN_ESCROW",
                createdAt: "2026-12-16T09:00:00Z",
            }, "te");
            expect(renderedTextsByCall.at(-1).join("\n")).toContain("అధికారిక అద్దె & ఎస్క్రో రసీదు");

            await receiptPdfs.generateSalaryReceiptPdf({
                societyName: "Green Valley Apartments",
                entryNumber: "TXN-0010",
                date: "2026-12-01",
                payrollMonth: "2026-11",
                amountPaise: 2600000,
                payeeOrPayer: "Ramu (Watchman Salary)",
                paymentMode: "BANK_TRANSFER",
                status: "CREDITED",
                description: "Watchman salary for 2026-11",
            }, "hi");
            expect(renderedTextsByCall.at(-1).join("\n")).toContain("आधिकारिक वेतन भुगतान रसीद");

            await receiptPdfs.generateAuditReportPdf({
                societyName: "Green Valley Apartments",
                reports: {
                    totalIssues: 4,
                    resolvedCount: 3,
                    reopenRatePercent: 0,
                    byCategory: { Electrical: 2, Plumbing: 2 },
                    byBlock: { A: 3, Common: 1 },
                    spendingByCategory: { Electrical: 150000 },
                    repeatProblemAreas: [],
                },
                dashboard: { totalIssuesCount: 4, solvedCount: 3, totalSpentThisMonthPaise: 150000 },
            }, "te");
            expect(renderedTextsByCall.at(-1).join("\n")).toContain("సౌకర్యాల మరమ్మతులు & ఆడిట్ నివేదిక");
        });

        it("builds real unmocked PDFKit binaries with Nirmala UI fonts for EN, HI, and TE", () => {
            const serverRoot = path.resolve(__dirname, "..");
            const script = `
                process.env.NODE_ENV = 'test';
                const maintPdf = require('./src/modules/society-help/services/maintenance-pdf.service');
                const receiptPdfs = require('./src/shared/pdf/receipt-pdfs.service');
                (async () => {
                    for (const lang of ['en', 'hi', 'te']) {
                        const a = await maintPdf.generateDueReceiptPdf({
                            receiptNumber: 'REC-1', residentName: 'Suresh Kumar', flatCode: 'A-102',
                            billingMonth: '2026-12', amountPaise: 250000, paidAmountPaise: 250000,
                            paymentMode: 'RAZORPAY_SANDBOX', status: 'PAID', paidAt: '2026-12-20T08:00:00Z',
                        }, 'Green Valley Apartments', lang);
                        const b = await receiptPdfs.generateSalaryReceiptPdf({
                            societyName: 'Green Valley Apartments', entryNumber: 'TXN-1',
                            date: '2026-12-01', payrollMonth: '2026-11', amountPaise: 2600000,
                            payeeOrPayer: 'Ramu (Watchman Salary)', paymentMode: 'BANK_TRANSFER',
                            status: 'CREDITED', description: 'Watchman salary for 2026-11',
                        }, lang);
                        if (a.subarray(0, 5).toString() !== '%PDF-' || a.length < 1500) process.exit(2);
                        if (b.subarray(0, 5).toString() !== '%PDF-' || b.length < 1500) process.exit(3);
                    }
                    console.log('REAL_PDF_OK');
                })().catch((e) => { console.error(e); process.exit(1); });
            `;
            const out = execFileSync(process.execPath, ["-e", script], { cwd: serverRoot, encoding: "utf8" });
            expect(out).toContain("REAL_PDF_OK");
        });
    });

    describe("HTTP PDF endpoints honor selected language", () => {
        beforeEach(() => {
            database.query.mockImplementation((sql) => {
                if (typeof sql !== "string") return Promise.resolve({ rows: [] });
                if (sql.includes("FROM maintenance_dues md")) {
                    return Promise.resolve({
                        rows: [{
                            id: dueId,
                            society_id: societyId,
                            flat_code: "A-102",
                            billing_month: "2026-12",
                            amount_paise: 250000,
                            paid_amount_paise: 250000,
                            payment_mode: "RAZORPAY_SANDBOX",
                            status: "PAID",
                            receipt_number: "REC-202612-A-102",
                            paid_at: "2026-12-20T08:00:00Z",
                            resident_full_name: "Suresh Kumar",
                        }],
                    });
                }
                if (sql.includes("FROM commitments c")) {
                    return Promise.resolve({
                        rows: [{
                            id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
                            group_order_id: orderId,
                            society_id: societyId,
                            product_title: "Rice",
                            unit_name: "kg",
                            quantity: 10,
                            price_per_unit_paise: 5000,
                            individual_price_paise: 6500,
                            total_amount_paise: 50000,
                            status: "PAID",
                            receipt_number: "GRP-1001",
                            paid_at: "2026-12-18T10:00:00Z",
                            flat_number: "102",
                            block_name: "A",
                            user_full_name: "Suresh Kumar",
                            society_name: "Green Valley Apartments",
                        }],
                    });
                }
                if (sql.includes("FROM service_payments sp")) {
                    return Promise.resolve({
                        rows: [{
                            id: paymentId,
                            society_id: societyId,
                            seeker_id: residentId,
                            provider_user_id: presidentId,
                            agreement_category: "Maid",
                            cycle_month: "2026-12",
                            amount_paise: 200000,
                            mode: "IN_APP",
                            status: "CONFIRMED",
                            paid_at: "2026-12-15T10:00:00Z",
                            confirmed_at: "2026-12-15T10:00:00Z",
                            seeker_full_name: "Suresh Kumar",
                            provider_full_name: "Laxmi",
                            society_name: "Green Valley Apartments",
                        }],
                    });
                }
                if (sql.includes("FROM rental_bookings rb")) {
                    return Promise.resolve({
                        rows: [{
                            id: bookingId,
                            society_id: societyId,
                            renter_id: residentId,
                            owner_id: presidentId,
                            item_name: "Rental Item",
                            item_category: "Tools",
                            billing_unit: "HOURS",
                            booked_units: 2,
                            rate_per_unit_paise: 10000,
                            charge_paise: 20000,
                            safe_deposit_paise: 50000,
                            total_escrow_paise: 70000,
                            status: "PAID_IN_ESCROW",
                            created_at: "2026-12-16T09:00:00Z",
                            renter_full_name: "Suresh Kumar",
                            owner_full_name: "Arjun",
                            society_name: "Green Valley Apartments",
                        }],
                    });
                }
                if (sql.includes("FROM maintenance_ledgers ml")) {
                    return Promise.resolve({
                        rows: [{
                            id: salaryId,
                            society_id: societyId,
                            entry_number: "TXN-0042",
                            transaction_date: "2026-12-02",
                            amount_paise: 2600000,
                            payee_or_payer: "Ramu (Watchman Salary)",
                            payment_mode: "BANK_TRANSFER",
                            description: "Watchman salary for 2026-11",
                            society_name: "Green Valley Apartments",
                        }],
                    });
                }
                if (sql.includes("FROM societies")) {
                    return Promise.resolve({ rows: [{ name: "Green Valley Apartments" }] });
                }
                return Promise.resolve({ rows: [] });
            });
        });

        it("serves maintenance receipt, statement, group-buy, service, rental, salary, and audit PDFs with localized filenames", async () => {
            const checks = [
                {
                    url: `/api/v1/society-help/maintenance/dues/${dueId}/receipt?lang=te`,
                    token: residentToken,
                    expectedSuffix: "-te.pdf",
                    expectSnippet: "అధికారిక నిర్వహణ చెల్లింపు రసీదు",
                },
                {
                    url: "/api/v1/society-help/maintenance/statement?month=2026-12&lang=hi",
                    token: presidentToken,
                    expectedSuffix: "-hi.pdf",
                    expectSnippet: "मासिक रखरखाव विवरण",
                },
                {
                    url: `/api/v1/group-buying/orders/${orderId}/commitments/mine/receipt?lang=te`,
                    token: residentToken,
                    expectedSuffix: "-te.pdf",
                    expectSnippet: "అధికారిక గ్రూప్ బయింగ్ ఎస్క్రో రసీదు",
                },
                {
                    url: `/api/v1/services/payments/${paymentId}/receipt?lang=hi`,
                    token: residentToken,
                    expectedSuffix: "-hi.pdf",
                    expectSnippet: "आधिकारिक सेवा केंद्र भुगतान रसीद",
                },
                {
                    url: `/api/v1/rentals/bookings/${bookingId}/receipt?lang=te`,
                    token: residentToken,
                    expectedSuffix: "-te.pdf",
                    expectSnippet: "అధికారిక అద్దె & ఎస్క్రో రసీదు",
                },
                {
                    url: `/api/v1/salary/records/${salaryId}/receipt?lang=hi`,
                    token: guardToken,
                    expectedSuffix: "-hi.pdf",
                    expectSnippet: "आधिकारिक वेतन भुगतान रसीद",
                },
                {
                    url: "/api/v1/complaints/admin/reports/pdf?lang=te",
                    token: presidentToken,
                    expectedSuffix: "-te.pdf",
                    expectSnippet: "సౌకర్యాల మరమ్మతులు & ఆడిట్ నివేదిక",
                },
            ];

            for (const c of checks) {
                const res = await request(app)
                    .get(c.url)
                    .set("Authorization", `Bearer ${c.token}`)
                    .buffer(true)
                    .parse((r, callback) => {
                        const chunks = [];
                        r.on("data", (d) => chunks.push(d));
                        r.on("end", () => callback(null, Buffer.concat(chunks)));
                    });

                expect(res.status).toBe(200);
                expect(res.headers["content-type"]).toContain("application/pdf");
                expect(res.headers["cache-control"]).toBe("no-store");
                expect(res.headers["content-disposition"]).toContain(c.expectedSuffix);
                expect(Buffer.isBuffer(res.body) ? res.body.subarray(0, 5).toString() : "").toBe("%PDF-");
                expect(renderedTextsByCall.at(-1).join("\n")).toContain(c.expectSnippet);
            }
        });
    });
});
