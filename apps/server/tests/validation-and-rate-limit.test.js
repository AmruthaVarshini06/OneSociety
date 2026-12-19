"use strict";

jest.mock("../src/config/supabase", () => ({
    query: jest.fn(),
}));

const mockSendNotification = jest.fn().mockResolvedValue({ id: "notif-1" });
jest.mock("../src/shared/notifications/notification.service", () => ({
    sendNotification: mockSendNotification,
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

describe("Comprehensive Input Validation (422) & Per-IP / Per-User Rate Limiting (429)", () => {
    const societyId = "11111111-1111-1111-1111-111111111111";
    const userAId = "22222222-2222-2222-2222-222222222222";
    const userBId = "33333333-3333-3333-3333-333333333333";
    const presidentId = "44444444-4444-4444-4444-444444444444";
    const guardId = "55555555-5555-5555-5555-555555555555";
    const validUuid = "66666666-6666-6666-6666-666666666666";

    let residentAToken;
    let residentBToken;
    let presidentToken;
    let guardToken;

    beforeAll(() => {
        process.env.JWT_ACCESS_SECRET = "test-access-secret";
        process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
        residentAToken = jwt.sign({ userId: userAId, role: "resident", societyId }, process.env.JWT_ACCESS_SECRET);
        residentBToken = jwt.sign({ userId: userBId, role: "resident", societyId }, process.env.JWT_ACCESS_SECRET);
        presidentToken = jwt.sign({ userId: presidentId, role: "president", societyId }, process.env.JWT_ACCESS_SECRET);
        guardToken = jwt.sign({ userId: guardId, role: "guard", societyId }, process.env.JWT_ACCESS_SECRET);
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await resetAllRateLimiters();
        database.query.mockResolvedValue({ rows: [] });
    });

    afterAll(() => {
        shutdownRateLimiters();
    });

    describe("HTTP 422 Input Validation Across Modules", () => {
        it("returns 422 with field errors for invalid resident registration", async () => {
            const res = await request(app).post("/api/v1/auth/register").send({
                fullName: "X",
                flatNumber: "bad flat!",
                email: "bad-email",
                phone: "99",
                password: "abc",
                societyId: "not-a-uuid",
            });
            expect(res.status).toBe(422);
            expect(res.body.message).toBe("Validation error");
            expect(res.body.errors.map((e) => e.field)).toEqual(
                expect.arrayContaining(["fullName", "flatNumber", "email", "phone", "password", "societyId"])
            );
        });

        it("returns 422 for invalid complaint submission", async () => {
            const res = await request(app)
                .post("/api/v1/complaints")
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({
                    category: "",
                    location: { specificArea: "" },
                    description: "hi",
                });
            expect(res.status).toBe(422);
            expect(res.body.errors.length).toBeGreaterThanOrEqual(2);
        });

        it("returns 422 for invalid maintenance expense (negative amount & missing payee)", async () => {
            const res = await request(app)
                .post("/api/v1/society-help/maintenance/expenses")
                .set("Authorization", `Bearer ${presidentToken}`)
                .send({
                    category: "Repairs",
                    amountPaise: -500,
                    payee: "",
                });
            expect(res.status).toBe(422);
            expect(res.body.errors.map((e) => e.field)).toEqual(
                expect.arrayContaining(["amountPaise", "payee"])
            );
        });

        it("returns 422 for invalid salary disbursement (bad month & zero amount)", async () => {
            const res = await request(app)
                .post("/api/v1/salary/watchman")
                .set("Authorization", `Bearer ${presidentToken}`)
                .send({
                    guardUserId: guardId,
                    month: "2026-13",
                    amountPaise: 0,
                    proofPhoto: "",
                });
            expect(res.status).toBe(422);
            expect(res.body.errors.map((e) => e.field)).toEqual(
                expect.arrayContaining(["month", "amountPaise", "proofPhoto"])
            );
        });

        it("returns 422 for invalid visitor pass and manual visitor entry", async () => {
            const passRes = await request(app)
                .post("/api/v1/society-help/gate/passes/visitor")
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({
                    visitorName: "A",
                    visitorPhone: "123",
                    expectedPeople: 0,
                    entryTime: "99:99",
                });
            expect(passRes.status).toBe(422);

            const manualRes = await request(app)
                .post("/api/v1/society-help/gate/manual-visitor")
                .set("Authorization", `Bearer ${guardToken}`)
                .send({
                    visitorType: "",
                    visitorName: "X",
                    flatCode: "",
                    purpose: "",
                });
            expect(manualRes.status).toBe(422);
        });

        it("returns 422 for invalid ServiceHub provider, complaint, review, and payment", async () => {
            const provRes = await request(app)
                .post("/api/v1/services/admin/external-accounts")
                .set("Authorization", `Bearer ${presidentToken}`)
                .send({
                    name: "A",
                    username: "x",
                    phone: "12",
                    email: "invalid",
                });
            expect(provRes.status).toBe(422);

            const reviewRes = await request(app)
                .post("/api/v1/services/reviews")
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({
                    agreementId: validUuid,
                    reviewType: "FINAL",
                    overallRating: 9,
                });
            expect(reviewRes.status).toBe(422);

            const payRes = await request(app)
                .post(`/api/v1/services/payments/${validUuid}/pay`)
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({ amountPaise: -10, mode: "" });
            expect(payRes.status).toBe(422);
        });

        it("returns 422 for invalid community event dates (endDate before startDate)", async () => {
            const res = await request(app)
                .post("/api/v1/society-help/events")
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({
                    title: "Annual Meet",
                    eventType: "MEETING",
                    startDate: "2026-12-25",
                    endDate: "2026-12-20",
                });
            expect(res.status).toBe(422);
            expect(res.body.errors[0].field).toBe("endDate");
        });

        it("returns 422 for missing image upload or invalid translate payload", async () => {
            const uploadRes = await request(app)
                .post("/api/v1/uploads")
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({});
            expect(uploadRes.status).toBe(422);

            const transRes = await request(app)
                .post("/api/v1/translate")
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({ targetLang: "hi" });
            expect(transRes.status).toBe(422);
        });
    });

    describe("Rate Limiting (HTTP 429) — Per-IP, Per-User & Concurrency", () => {
        it("rate limits login at 5/minute per IP without blocking different IPs", async () => {
            for (let i = 0; i < 5; i++) {
                const res = await request(app)
                    .post("/api/v1/auth/login")
                    .set("X-Forwarded-For", "203.0.113.10")
                    .send({ username: "nobody", password: "wrongpassword", societyId });
                expect(res.status).not.toBe(429);
            }

            const blocked = await request(app)
                .post("/api/v1/auth/login")
                .set("X-Forwarded-For", "203.0.113.10")
                .send({ username: "nobody", password: "wrongpassword", societyId });
            expect(blocked.status).toBe(429);
            expect(blocked.body.error).toBe("Too many requests");
            expect(blocked.body.retryAfterSeconds).toBeGreaterThan(0);

            // A different IP is still allowed
            const otherIp = await request(app)
                .post("/api/v1/auth/login")
                .set("X-Forwarded-For", "203.0.113.11")
                .send({ username: "nobody", password: "wrongpassword", societyId });
            expect(otherIp.status).not.toBe(429);
        });

        it("rate limits registration at 5/minute per IP", async () => {
            for (let i = 0; i < 5; i++) {
                const res = await request(app).post("/api/v1/auth/register").send({ email: "bad" });
                expect(res.status).toBe(422);
            }
            const blocked = await request(app).post("/api/v1/auth/register").send({ email: "bad" });
            expect(blocked.status).toBe(429);
        });

        it("rate limits password change at 3/minute per user without blocking other users", async () => {
            for (let i = 0; i < 3; i++) {
                const res = await request(app)
                    .post("/api/v1/auth/change-password")
                    .set("Authorization", `Bearer ${residentAToken}`)
                    .send({ currentPassword: "123", newPassword: "123" });
                expect(res.status).toBe(422);
            }
            const blocked = await request(app)
                .post("/api/v1/auth/change-password")
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({ currentPassword: "123", newPassword: "123" });
            expect(blocked.status).toBe(429);

            const userBRes = await request(app)
                .post("/api/v1/auth/change-password")
                .set("Authorization", `Bearer ${residentBToken}`)
                .send({ currentPassword: "123", newPassword: "123" });
            expect(userBRes.status).toBe(422);
        });

        it("rate limits complaint submission at 10/minute per authenticated user independently", async () => {
            for (let i = 0; i < 10; i++) {
                const res = await request(app)
                    .post("/api/v1/complaints")
                    .set("Authorization", `Bearer ${residentAToken}`)
                    .send({});
                expect(res.status).toBe(422);
            }

            const blockedUserA = await request(app)
                .post("/api/v1/complaints")
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({});
            expect(blockedUserA.status).toBe(429);
            expect(blockedUserA.body.error).toBe("Too many requests");

            // User B on same server/IP is NOT blocked
            const allowedUserB = await request(app)
                .post("/api/v1/complaints")
                .set("Authorization", `Bearer ${residentBToken}`)
                .send({});
            expect(allowedUserB.status).toBe(422);
        });

        it("rate limits payment creation at 5/minute per authenticated user independently", async () => {
            for (let i = 0; i < 5; i++) {
                const res = await request(app)
                    .post(`/api/v1/society-help/maintenance/dues/${validUuid}/pay`)
                    .set("Authorization", `Bearer ${residentAToken}`)
                    .send({ amountPaise: -1 });
                expect(res.status).toBe(422);
            }

            const blockedUserA = await request(app)
                .post(`/api/v1/society-help/maintenance/dues/${validUuid}/pay`)
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({ amountPaise: -1 });
            expect(blockedUserA.status).toBe(429);

            const allowedUserB = await request(app)
                .post(`/api/v1/society-help/maintenance/dues/${validUuid}/pay`)
                .set("Authorization", `Bearer ${residentBToken}`)
                .send({ amountPaise: -1 });
            expect(allowedUserB.status).toBe(422);
        });

        it("rate limits visitor entry at 20/minute per authenticated user independently", async () => {
            for (let i = 0; i < 20; i++) {
                const res = await request(app)
                    .post("/api/v1/society-help/gate/passes/visitor")
                    .set("Authorization", `Bearer ${residentAToken}`)
                    .send({});
                expect(res.status).toBe(422);
            }

            const blocked = await request(app)
                .post("/api/v1/society-help/gate/passes/visitor")
                .set("Authorization", `Bearer ${residentAToken}`)
                .send({});
            expect(blocked.status).toBe(429);

            const otherAllowed = await request(app)
                .post("/api/v1/society-help/gate/passes/visitor")
                .set("Authorization", `Bearer ${guardToken}`)
                .send({});
            expect(otherAllowed.status).toBe(422);
        });

        it("handles concurrent requests cleanly under rate limit enforcement", async () => {
            const promises = Array.from({ length: 10 }, () =>
                request(app)
                    .post("/api/v1/auth/login")
                    .send({ username: "concurrent", password: "wrongpassword", societyId })
            );
            const results = await Promise.all(promises);
            const status429Count = results.filter((r) => r.status === 429).length;
            const non429Count = results.filter((r) => r.status !== 429).length;
            expect(non429Count).toBe(5);
            expect(status429Count).toBe(5);
        });
    });
});
