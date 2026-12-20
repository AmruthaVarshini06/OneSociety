"use strict";

jest.mock("../src/config/supabase", () => ({
    query: jest.fn(),
}));

jest.mock("../src/shared/notifications/notification.service", () => ({
    sendNotification: jest.fn().mockResolvedValue({ id: "notif-1" }),
}));

jest.mock("../src/config/socket", () => ({
    io: {
        to: jest.fn(() => ({ emit: jest.fn() })),
    },
}));

const request = require("supertest");
const jwt = require("jsonwebtoken");
const database = require("../src/config/supabase");
const app = require("../src/app").default;
const { resetAllRateLimiters, shutdownRateLimiters } = require("../src/middleware/rateLimiter");
const maintenanceService = require("../src/modules/society-help/services/maintenance.service");
const disputeService = require("../src/modules/group-buying/dispute/dispute.service");
const commitmentService = require("../src/modules/group-buying/commitment/commitment.service");

describe("Project Bugfix & Security Regression Suite", () => {
    const societyId = "11111111-1111-1111-1111-111111111111";
    const userId = "22222222-2222-2222-2222-222222222222";
    const dueId = "33333333-3333-3333-3333-333333333333";
    const orderId = "44444444-4444-4444-4444-444444444444";
    const issueId = "55555555-5555-5555-5555-555555555555";

    let providerToken;
    let workerToken;

    beforeAll(() => {
        process.env.JWT_ACCESS_SECRET = "test-access-secret";
        process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
        delete process.env.RAZORPAY_KEY_ID;
        delete process.env.RAZORPAY_KEY_SECRET;
        providerToken = jwt.sign({ userId, role: "provider_external", societyId }, process.env.JWT_ACCESS_SECRET);
        workerToken = jwt.sign({ userId, role: "plumber", societyId }, process.env.JWT_ACCESS_SECRET);
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await resetAllRateLimiters();
        database.query.mockResolvedValue({ rows: [] });
    });

    afterAll(() => {
        shutdownRateLimiters();
    });

    describe("RBAC shared path allowlist for worker & external provider roles", () => {
        it("allows external providers on common paths and blocks unrelated modules", async () => {
            const societyRes = await request(app)
                .get("/api/v1/society/me")
                .set("Authorization", `Bearer ${providerToken}`);
            expect(societyRes.status).not.toBe(403);

            const translateRes = await request(app)
                .post("/api/v1/translate")
                .set("Authorization", `Bearer ${providerToken}`)
                .send({ texts: ["Hello"], targetLang: "te" });
            expect(translateRes.status).not.toBe(403);

            const uploadRes = await request(app)
                .post("/api/v1/uploads/create")
                .set("Authorization", `Bearer ${providerToken}`)
                .send({});
            expect(uploadRes.status).not.toBe(403);

            const blockedRes = await request(app)
                .get("/api/v1/complaints")
                .set("Authorization", `Bearer ${providerToken}`);
            expect(blockedRes.status).toBe(403);
        });

        it("allows workers on society profile and proofs while blocking unrelated modules", async () => {
            const societyRes = await request(app)
                .get("/api/v1/society/me")
                .set("Authorization", `Bearer ${workerToken}`);
            expect(societyRes.status).not.toBe(403);

            const proofsRes = await request(app)
                .get("/proofs/test.png")
                .set("Authorization", `Bearer ${workerToken}`);
            expect(proofsRes.status).not.toBe(403);

            const blockedRes = await request(app)
                .get("/api/v1/rentals")
                .set("Authorization", `Bearer ${workerToken}`);
            expect(blockedRes.status).toBe(403);
        });
    });

    describe("Maintenance Razorpay & In-App payment integrity", () => {
        it("rejects missing Razorpay fields without throwing TypeError", async () => {
            await expect(
                maintenanceService.verifyMaintenanceRazorpayPayment(dueId, userId, societyId, {})
            ).rejects.toThrow("Missing Razorpay order ID, payment ID, or signature.");
        });

        it("rejects underpayment below due.amount_paise", async () => {
            database.query.mockResolvedValueOnce({
                rows: [{
                    id: dueId,
                    society_id: societyId,
                    flat_code: "A-102",
                    billing_month: "2026-12",
                    amount_paise: 250000,
                    status: "PENDING",
                }],
            });

            await expect(
                maintenanceService.payMaintenanceInApp(dueId, userId, societyId, 100)
            ).rejects.toThrow("Paid amount cannot be less than the due amount.");
        });

        it("accepts snake_case Razorpay fields and persists RAZORPAY_SANDBOX mode", async () => {
            database.query.mockImplementation((sql) => {
                if (typeof sql === "string" && sql.includes("SELECT * FROM maintenance_dues")) {
                    return Promise.resolve({
                        rows: [{
                            id: dueId,
                            society_id: societyId,
                            flat_code: "A-102",
                            billing_month: "2026-12",
                            amount_paise: 250000,
                            status: "PENDING",
                        }],
                    });
                }
                if (typeof sql === "string" && sql.includes("COUNT(*)")) {
                    return Promise.resolve({ rows: [{ count: "0" }] });
                }
                if (typeof sql === "string" && sql.includes("SELECT balance_after_paise")) {
                    return Promise.resolve({ rows: [{ balance_after_paise: 0 }] });
                }
                return Promise.resolve({ rows: [] });
            });

            const result = await maintenanceService.verifyMaintenanceRazorpayPayment(dueId, userId, societyId, {
                razorpay_order_id: "order_123",
                razorpay_payment_id: "pay_123",
                razorpay_signature: "MOCK_SIG_valid",
                amountPaise: 250000,
            });

            expect(result.paymentMode).toBe("RAZORPAY_SANDBOX");
            expect(result.razorpayPaymentId).toBe("pay_123");
            expect(database.query).toHaveBeenCalledWith(
                expect.stringContaining("WHERE id = $4 AND society_id = $5"),
                [250000, "RAZORPAY_SANDBOX", "REC-202612-A-102", dueId, societyId]
            );
        });
    });

    describe("Group-buying multi-tenant isolation", () => {
        it("scopes dispute mutations by society_id and returns 404 across societies", async () => {
            database.query.mockResolvedValue({ rows: [] });

            await expect(
                disputeService.supplierRespondIssue(issueId, userId, societyId, { action: "REFUND", note: "ok" })
            ).rejects.toMatchObject({ statusCode: 404 });
            expect(database.query).toHaveBeenLastCalledWith(
                expect.stringContaining("WHERE id = $3 AND society_id = $4"),
                ["RESOLVED", "ok", issueId, societyId]
            );

            await expect(
                disputeService.escalateIssue(issueId, userId, societyId)
            ).rejects.toMatchObject({ statusCode: 404 });
            expect(database.query).toHaveBeenLastCalledWith(
                expect.stringContaining("WHERE id = $1 AND society_id = $2"),
                [issueId, societyId]
            );

            await expect(
                disputeService.presidentResolveIssue(issueId, userId, societyId, { decision: "resolved" })
            ).rejects.toMatchObject({ statusCode: 404 });
            expect(database.query).toHaveBeenLastCalledWith(
                expect.stringContaining("WHERE id = $2 AND society_id = $3"),
                ["resolved", issueId, societyId]
            );
        });

        it("scopes getCommitmentSummary by society_id and returns 404 when missing", async () => {
            database.query.mockResolvedValue({ rows: [] });

            await expect(
                commitmentService.getCommitmentSummary(orderId, societyId)
            ).rejects.toMatchObject({ statusCode: 404 });

            expect(database.query).toHaveBeenCalledWith(
                expect.stringContaining("WHERE id = $1 AND society_id = $2"),
                [orderId, societyId]
            );
        });
    });

    describe("Public unauthenticated translation endpoint", () => {
        it("allows bounded pre-login directory translation requests and rejects oversize batches", async () => {
            const okRes = await request(app)
                .post("/api/v1/translate/public")
                .send({ texts: ["Telangana", "Hyderabad"], targetLang: "te" });
            expect(okRes.status).toBe(200);
            expect(Array.isArray(okRes.body.translations)).toBe(true);
            expect(okRes.body.translations).toHaveLength(2);

            const tooLarge = Array.from({ length: 16 }, (_, i) => `State ${i}`);
            const failRes = await request(app)
                .post("/api/v1/translate/public")
                .send({ texts: tooLarge, targetLang: "te" });
            expect(failRes.status).toBe(422);
        });
    });
});
