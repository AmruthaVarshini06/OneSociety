"use strict";

jest.mock("../src/config/supabase", () => ({
    query: jest.fn(),
}));

const mockSendNotification = jest.fn().mockResolvedValue({ id: "notif-1" });
jest.mock("../src/shared/notifications/notification.service", () => ({
    sendNotification: mockSendNotification,
}));

const request = require("supertest");
const jwt = require("jsonwebtoken");
const argon2 = require("argon2");
const database = require("../src/config/supabase");
const app = require("../src/app").default;
const { resetAllRateLimiters, shutdownRateLimiters } = require("../src/middleware/rateLimiter");

describe("Resident registration, president approval, and flat-number login", () => {
    const societyId = "11111111-1111-1111-1111-111111111111";
    const presidentId = "22222222-2222-2222-2222-222222222222";
    const residentId = "33333333-3333-3333-3333-333333333333";
    const flatId = "44444444-4444-4444-4444-444444444444";

    let presidentToken;
    let residentToken;

    beforeAll(() => {
        process.env.JWT_ACCESS_SECRET = "test-access-secret";
        process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
        presidentToken = jwt.sign({ userId: presidentId, role: "president", societyId }, process.env.JWT_ACCESS_SECRET);
        residentToken = jwt.sign({ userId: residentId, role: "resident", societyId }, process.env.JWT_ACCESS_SECRET);
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await resetAllRateLimiters();
        // Default: ensureResidentRegistrationSchema ALTER TABLE calls resolve cleanly
        database.query.mockResolvedValue({ rows: [] });
    });

    afterAll(() => {
        shutdownRateLimiters();
    });

    describe("POST /api/v1/auth/register", () => {
        it("rejects invalid email, phone, weak password, and missing flat number", async () => {
            const res = await request(app)
                .post("/api/v1/auth/register")
                .send({
                    fullName: "A",
                    flatNumber: "",
                    email: "not-an-email",
                    phone: "123",
                    password: "weak",
                    societyId,
                });

            expect(res.status).toBe(422);
            expect(res.body.message).toBe("Validation error");
            const paths = res.body.errors.map((e) => e.path);
            expect(paths).toEqual(expect.arrayContaining(["fullName", "flatNumber", "email", "phone", "password"]));
        });

        it("creates a pending inactive resident account with hashed password and notifies president", async () => {
            database.query
                .mockResolvedValueOnce({ rows: [] }) // ALTER 1
                .mockResolvedValueOnce({ rows: [] }) // ALTER 2
                .mockResolvedValueOnce({ rows: [] }) // ALTER 3
                .mockResolvedValueOnce({ rows: [] }) // ALTER 4
                .mockResolvedValueOnce({ rows: [] }) // ALTER 5
                .mockResolvedValueOnce({ rows: [] }) // ALTER 6
                .mockResolvedValueOnce({ rows: [] }) // ALTER 7
                .mockResolvedValueOnce({ rows: [] }) // CREATE UNIQUE INDEX
                .mockResolvedValueOnce({ rows: [{ id: societyId, name: "Green Valley Apartments" }] }) // society exists
                .mockResolvedValueOnce({ rows: [] }) // flat unoccupied
                .mockResolvedValueOnce({ rows: [] }) // email unused
                .mockResolvedValueOnce({
                    rows: [{
                        id: residentId,
                        username: "res.a104.abcd1234",
                        full_name: "Ananya Sharma",
                        email: "ananya@example.com",
                        phone: "9876543210",
                        role: "resident",
                        society_id: societyId,
                        requested_flat_number: "A-104",
                        approval_status: "PENDING",
                        is_active: false,
                        created_at: "2026-12-17T06:00:00.000Z",
                    }],
                })
                .mockResolvedValueOnce({ rows: [{ id: presidentId }] }); // active presidents

            const res = await request(app)
                .post("/api/v1/auth/register")
                .send({
                    fullName: "Ananya Sharma",
                    flatNumber: "a-104",
                    email: "Ananya@Example.com",
                    phone: "9876543210",
                    password: "Strong@123",
                    societyId,
                });

            expect(res.status).toBe(201);
            expect(res.body.request.approvalStatus).toBe("PENDING");
            expect(res.body.request.flatNumber).toBe("A-104");
            expect(res.body.request.isActive).toBe(false);

            // Verify password passed to INSERT was argon2-hashed, never plaintext
            const insertCall = database.query.mock.calls.find(([sql]) => typeof sql === "string" && sql.includes("INSERT INTO users"));
            expect(insertCall).toBeTruthy();
            const storedHash = insertCall[1][4];
            expect(storedHash).not.toBe("Strong@123");
            expect(storedHash.startsWith("$argon2")).toBe(true);
            await expect(argon2.verify(storedHash, "Strong@123")).resolves.toBe(true);

            expect(mockSendNotification).toHaveBeenCalledWith(
                presidentId,
                "New Resident Registration Request",
                expect.stringContaining("A-104"),
                "RESIDENT_REGISTRATION_REQUEST",
                residentId,
                expect.objectContaining({
                    fullName: "Ananya Sharma",
                    flatNumber: "A-104",
                    email: "ananya@example.com",
                    phone: "9876543210",
                }),
            );
        });

        it("blocks duplicate registration when flat number already has an active or pending resident", async () => {
            database.query
                .mockResolvedValueOnce({ rows: [{ id: societyId, name: "Green Valley Apartments" }] }) // schema already ensured
                .mockResolvedValueOnce({ rows: [{ id: "existing-res", approval_status: "APPROVED", is_active: true }] });

            const res = await request(app)
                .post("/api/v1/auth/register")
                .send({
                    fullName: "Duplicate Resident",
                    flatNumber: "A-102",
                    email: "dup@example.com",
                    phone: "9876543211",
                    password: "Strong@123",
                    societyId,
                });

            expect(res.status).toBe(409);
            expect(res.body.message).toMatch(/flat number/i);
        });
    });

    describe("President approval & rejection", () => {
        it("rejects non-president access to resident approval queue", async () => {
            const res = await request(app)
                .get("/api/v1/auth/resident-requests")
                .set("Authorization", `Bearer ${residentToken}`);

            expect(res.status).toBe(403);
        });

        it("returns pending resident details to president", async () => {
            database.query
                .mockResolvedValueOnce({
                    rows: [{
                        id: residentId,
                        full_name: "Ananya Sharma",
                        email: "ananya@example.com",
                        phone: "9876543210",
                        requested_flat_number: "A-104",
                        approval_status: "PENDING",
                        rejection_reason: null,
                        is_active: false,
                        created_at: "2026-12-17T06:00:00.000Z",
                        reviewed_at: null,
                    }],
                })
                .mockResolvedValueOnce({ rows: [{ pending: 1, approved: 0, rejected: 0 }] });

            const res = await request(app)
                .get("/api/v1/auth/resident-requests?status=PENDING")
                .set("Authorization", `Bearer ${presidentToken}`);

            expect(res.status).toBe(200);
            expect(res.body.counts.pending).toBe(1);
            expect(res.body.requests[0]).toMatchObject({
                id: residentId,
                fullName: "Ananya Sharma",
                flatNumber: "A-104",
                email: "ananya@example.com",
                phone: "9876543210",
                approvalStatus: "PENDING",
            });
        });

        it("approves pending resident, activates account, links flat, and sends notification", async () => {
            database.query
                .mockResolvedValueOnce({
                    rows: [{
                        id: residentId,
                        society_id: societyId,
                        role: "resident",
                        requested_flat_number: "A-104",
                        approval_status: "PENDING",
                        is_active: false,
                    }],
                })
                .mockResolvedValueOnce({ rows: [] }) // no flat conflict
                .mockResolvedValueOnce({ rows: [{ id: flatId }] }) // existing flat in flats table
                .mockResolvedValueOnce({
                    rows: [{
                        id: residentId,
                        full_name: "Ananya Sharma",
                        email: "ananya@example.com",
                        phone: "9876543210",
                        requested_flat_number: "A-104",
                        approval_status: "APPROVED",
                        rejection_reason: null,
                        is_active: true,
                        created_at: "2026-12-17T06:00:00.000Z",
                        reviewed_at: "2026-12-17T06:10:00.000Z",
                    }],
                });

            const res = await request(app)
                .post(`/api/v1/auth/resident-requests/${residentId}/approve`)
                .set("Authorization", `Bearer ${presidentToken}`);

            expect(res.status).toBe(200);
            expect(res.body.request.approvalStatus).toBe("APPROVED");
            expect(res.body.request.isActive).toBe(true);
            expect(mockSendNotification).toHaveBeenCalledWith(
                residentId,
                "Resident Account Approved",
                expect.stringContaining("A-104"),
                "RESIDENT_REGISTRATION_APPROVED",
                residentId,
                expect.objectContaining({ flatNumber: "A-104", approvalStatus: "APPROVED" }),
            );
        });

        it("rejects pending resident, keeps account inactive, and sends notification", async () => {
            database.query
                .mockResolvedValueOnce({
                    rows: [{
                        id: residentId,
                        society_id: societyId,
                        role: "resident",
                        requested_flat_number: "A-104",
                        approval_status: "PENDING",
                        is_active: false,
                    }],
                })
                .mockResolvedValueOnce({
                    rows: [{
                        id: residentId,
                        full_name: "Ananya Sharma",
                        email: "ananya@example.com",
                        phone: "9876543210",
                        requested_flat_number: "A-104",
                        approval_status: "REJECTED",
                        rejection_reason: "Occupant details mismatch",
                        is_active: false,
                        created_at: "2026-12-17T06:00:00.000Z",
                        reviewed_at: "2026-12-17T06:10:00.000Z",
                    }],
                });

            const res = await request(app)
                .post(`/api/v1/auth/resident-requests/${residentId}/reject`)
                .set("Authorization", `Bearer ${presidentToken}`)
                .send({ reason: "Occupant details mismatch" });

            expect(res.status).toBe(200);
            expect(res.body.request.approvalStatus).toBe("REJECTED");
            expect(res.body.request.isActive).toBe(false);
            expect(mockSendNotification).toHaveBeenCalledWith(
                residentId,
                "Resident Registration Rejected",
                expect.stringContaining("Occupant details mismatch"),
                "RESIDENT_REGISTRATION_REJECTED",
                residentId,
                expect.objectContaining({ flatNumber: "A-104", approvalStatus: "REJECTED" }),
            );
        });
    });

    describe("POST /api/v1/auth/login (flat number & approval gating)", () => {
        it("blocks login for pending resident account with clear message", async () => {
            const hash = await argon2.hash("Strong@123");
            database.query.mockResolvedValueOnce({
                rows: [{
                    id: residentId,
                    username: "res.a104.abcd1234",
                    password_hash: hash,
                    role: "resident",
                    society_id: societyId,
                    requested_flat_number: "A-104",
                    approval_status: "PENDING",
                    is_active: false,
                }],
            });

            const res = await request(app)
                .post("/api/v1/auth/login")
                .send({ flatNumber: "A-104", password: "Strong@123", societyId });

            expect(res.status).toBe(403);
            expect(res.body.message).toMatch(/pending approval/i);
        });

        it("blocks login for rejected resident account with clear message", async () => {
            const hash = await argon2.hash("Strong@123");
            database.query.mockResolvedValueOnce({
                rows: [{
                    id: residentId,
                    username: "res.a104.abcd1234",
                    password_hash: hash,
                    role: "resident",
                    society_id: societyId,
                    requested_flat_number: "A-104",
                    approval_status: "REJECTED",
                    is_active: false,
                }],
            });

            const res = await request(app)
                .post("/api/v1/auth/login")
                .send({ flatNumber: "A-104", password: "Strong@123", societyId });

            expect(res.status).toBe(403);
            expect(res.body.message).toMatch(/rejected/i);
        });

        it("returns generic 401 Invalid credentials when pending account has wrong password", async () => {
            const hash = await argon2.hash("Strong@123");
            database.query.mockResolvedValueOnce({
                rows: [{
                    id: residentId,
                    username: "res.a104.abcd1234",
                    password_hash: hash,
                    role: "resident",
                    society_id: societyId,
                    requested_flat_number: "A-104",
                    approval_status: "PENDING",
                    is_active: false,
                }],
            });

            const res = await request(app)
                .post("/api/v1/auth/login")
                .send({ flatNumber: "A-104", password: "Wrong@Password", societyId });

            expect(res.status).toBe(401);
            expect(res.body.message).toBe("Invalid credentials");
        });

        it("allows approved resident to sign in with flat number and password", async () => {
            const hash = await argon2.hash("Strong@123");
            database.query.mockResolvedValueOnce({
                rows: [{
                    id: residentId,
                    username: "res.a104.abcd1234",
                    full_name: "Ananya Sharma",
                    email: "ananya@example.com",
                    phone: "9876543210",
                    password_hash: hash,
                    role: "resident",
                    society_id: societyId,
                    requested_flat_number: "A-104",
                    approval_status: "APPROVED",
                    is_active: true,
                    must_change_password: false,
                }],
            });

            const res = await request(app)
                .post("/api/v1/auth/login")
                .send({ flatNumber: "a-104", password: "Strong@123", societyId });

            expect(res.status).toBe(200);
            expect(res.body.accessToken).toBeTruthy();
            expect(res.body.user.role).toBe("resident");
            expect(res.body.user.flatNumber).toBe("A-104");
        });

        it("rejects resident login attempted with username instead of flat number", async () => {
            const hash = await argon2.hash("Demo@1234");
            database.query.mockResolvedValueOnce({
                rows: [{
                    id: residentId,
                    username: "suresh.kumar",
                    password_hash: hash,
                    role: "resident",
                    society_id: societyId,
                    approval_status: "APPROVED",
                    is_active: true,
                }],
            });

            const res = await request(app)
                .post("/api/v1/auth/login")
                .send({ username: "suresh.kumar", password: "Demo@1234", societyId });

            expect(res.status).toBe(403);
            expect(res.body.message).toMatch(/flat number/i);
        });

        it("fails flat-number login with wrong password or unknown flat", async () => {
            database.query.mockResolvedValueOnce({ rows: [] });
            const notFoundRes = await request(app)
                .post("/api/v1/auth/login")
                .send({ flatNumber: "Z-999", password: "Strong@123", societyId });
            expect(notFoundRes.status).toBe(401);

            const hash = await argon2.hash("Strong@123");
            database.query.mockResolvedValueOnce({
                rows: [{
                    id: residentId,
                    username: "res.a104.abcd1234",
                    password_hash: hash,
                    role: "resident",
                    society_id: societyId,
                    requested_flat_number: "A-104",
                    approval_status: "APPROVED",
                    is_active: true,
                }],
            });
            const badPassRes = await request(app)
                .post("/api/v1/auth/login")
                .send({ flatNumber: "A-104", password: "Wrong@Password", societyId });
            expect(badPassRes.status).toBe(401);
        });
    });

    describe("POST /api/v1/auth/register-president (single president per society)", () => {
        const newSocietyId = "55555555-5555-5555-5555-555555555555";

        it("creates an active president account when the society has no president", async () => {
            database.query
                .mockResolvedValueOnce({ rows: [{ id: newSocietyId, name: "Sunrise Residency" }] }) // society exists
                .mockResolvedValueOnce({ rows: [] }) // no active president
                .mockResolvedValueOnce({ rows: [] }) // username available
                .mockResolvedValueOnce({ rows: [] }) // email available
                .mockResolvedValueOnce({
                    rows: [{
                        id: presidentId,
                        username: "president.sunrise",
                        full_name: "Kiran Rao",
                        email: "kiran@sunrise.local",
                        phone: "9876543219",
                        role: "president",
                        society_id: newSocietyId,
                        approval_status: "APPROVED",
                        is_active: true,
                        created_at: "2026-12-17T07:00:00.000Z",
                    }],
                });

            const res = await request(app)
                .post("/api/v1/auth/register-president")
                .send({
                    fullName: "Kiran Rao",
                    username: "president.sunrise",
                    email: "Kiran@Sunrise.local",
                    phone: "9876543219",
                    password: "Strong@123",
                    societyId: newSocietyId,
                });

            expect(res.status).toBe(201);
            expect(res.body.user.role).toBe("president");
            expect(res.body.user.isActive).toBe(true);
            expect(res.body.user.approvalStatus).toBe("APPROVED");

            const insertCall = database.query.mock.calls.find(([sql]) => typeof sql === "string" && sql.includes("INSERT INTO users"));
            expect(insertCall).toBeTruthy();
            expect(insertCall[1][4]).not.toBe("Strong@123");
            expect(insertCall[1][4].startsWith("$argon2")).toBe(true);
        });

        it("blocks creating a second president for the same society", async () => {
            database.query
                .mockResolvedValueOnce({ rows: [{ id: newSocietyId, name: "Sunrise Residency" }] })
                .mockResolvedValueOnce({ rows: [{ id: presidentId, username: "president.sunrise" }] });

            const res = await request(app)
                .post("/api/v1/auth/register-president")
                .send({
                    fullName: "Second President",
                    username: "president.sunrise2",
                    email: "second@sunrise.local",
                    phone: "9876543218",
                    password: "Strong@123",
                    societyId: newSocietyId,
                });

            expect(res.status).toBe(409);
            expect(res.body.message).toMatch(/only one president/i);
        });

        it("allows the newly created president to sign in with username and password", async () => {
            const hash = await argon2.hash("Strong@123");
            database.query.mockResolvedValueOnce({
                rows: [{
                    id: presidentId,
                    username: "president.sunrise",
                    full_name: "Kiran Rao",
                    email: "kiran@sunrise.local",
                    phone: "9876543219",
                    password_hash: hash,
                    role: "president",
                    society_id: newSocietyId,
                    approval_status: "APPROVED",
                    is_active: true,
                    must_change_password: false,
                }],
            });

            const res = await request(app)
                .post("/api/v1/auth/login")
                .send({ username: "president.sunrise", password: "Strong@123", societyId: newSocietyId });

            expect(res.status).toBe(200);
            expect(res.body.accessToken).toBeTruthy();
            expect(res.body.user.role).toBe("president");
        });
    });
});
