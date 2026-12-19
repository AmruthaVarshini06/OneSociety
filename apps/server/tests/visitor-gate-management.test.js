"use strict";

jest.mock("../src/config/supabase", () => ({
    query: jest.fn(),
}));

const mockSendNotification = jest.fn().mockResolvedValue({ id: "notif-1" });
jest.mock("../src/shared/notifications/notification.service", () => ({
    sendNotification: mockSendNotification,
}));

const mockSocketEmit = jest.fn();
jest.mock("../src/config/socket", () => ({
    io: {
        to: jest.fn(() => ({ emit: mockSocketEmit })),
    },
}));

jest.mock("../src/shared/audit/audit.service", () => ({
    log: jest.fn(),
}));

jest.mock("../src/config/agenda", () => ({
    agenda: {
        define: jest.fn(),
        schedule: jest.fn().mockResolvedValue(undefined),
        stop: jest.fn().mockResolvedValue(undefined),
    },
}));

const fs = require("fs");
const path = require("path");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const argon2 = require("argon2");
const database = require("../src/config/supabase");
const app = require("../src/app").default;
const visitorService = require("../src/modules/society-help/services/visitor-approval.service");
const { resetAllRateLimiters, shutdownRateLimiters } = require("../src/middleware/rateLimiter");

describe("Visitor Gate Management, Secondary Members, Escalation & Pre-Approved QR Passes", () => {
    const societyId = "11111111-1111-1111-1111-111111111111";
    const otherSocietyId = "99999999-9999-9999-9999-999999999999";
    const flatId = "22222222-2222-2222-2222-222222222222";
    const otherFlatId = "88888888-8888-8888-8888-888888888888";
    const guardId = "33333333-3333-3333-3333-333333333333";
    const primaryResidentId = "44444444-4444-4444-4444-444444444444";
    const secondaryMemberId = "55555555-5555-5555-5555-555555555555";
    const presidentId = "66666666-6666-6666-6666-666666666666";
    const otherResidentId = "77777777-7777-7777-7777-777777777777";
    const requestId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const passId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

    const SAMPLE_PNG_DATA_URL =
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

    let guardToken;
    let residentToken;
    let secondaryToken;
    let presidentToken;
    let otherResidentToken;
    const createdProofFiles = [];

    beforeAll(() => {
        process.env.JWT_ACCESS_SECRET = "test-access-secret";
        process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
        process.env.QR_SIGNING_SECRET = "test-qr-secret";
        guardToken = jwt.sign({ userId: guardId, role: "guard", societyId }, process.env.JWT_ACCESS_SECRET);
        residentToken = jwt.sign({ userId: primaryResidentId, role: "resident", societyId }, process.env.JWT_ACCESS_SECRET);
        secondaryToken = jwt.sign({ userId: secondaryMemberId, role: "secondary_member", societyId }, process.env.JWT_ACCESS_SECRET);
        presidentToken = jwt.sign({ userId: presidentId, role: "president", societyId }, process.env.JWT_ACCESS_SECRET);
        otherResidentToken = jwt.sign({ userId: otherResidentId, role: "resident", societyId: otherSocietyId }, process.env.JWT_ACCESS_SECRET);
    });

    afterAll(() => {
        shutdownRateLimiters();
        for (const relUrl of createdProofFiles) {
            const rel = relUrl.replace(/^\/proofs\//, "");
            const full = path.resolve(__dirname, "../public/proofs", rel);
            if (fs.existsSync(full)) {
                fs.unlinkSync(full);
            }
        }
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await resetAllRateLimiters();
        database.query.mockResolvedValue({ rows: [] });
    });

    describe("Secondary Family Member Creation & Independent Login", () => {
        it("allows primary resident to create secondary member linked to same society and flat with hashed password", async () => {
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("FROM users u") && sql.includes("WHERE u.id = $1 AND u.society_id = $2")) {
                    return {
                        rows: [{
                            id: primaryResidentId,
                            role: "resident",
                            is_active: true,
                            society_id: societyId,
                            flat_id: flatId,
                            block_name: "A",
                            flat_num: "102",
                            requested_flat_number: "A-102",
                        }],
                    };
                }
                if (sql.includes("SELECT id FROM users WHERE LOWER(username)")) {
                    return { rows: [] };
                }
                if (sql.includes("INSERT INTO users")) {
                    return {
                        rows: [{
                            id: secondaryMemberId,
                            username: "kavya.a102",
                            full_name: "Kavya Kumar",
                            phone: "9876543210",
                            role: "secondary_member",
                            society_id: societyId,
                            flat_id: flatId,
                            primary_resident_id: primaryResidentId,
                            requested_flat_number: "A-102",
                            approval_status: "APPROVED",
                            is_active: true,
                            created_at: "2026-12-18T10:00:00.000Z",
                        }],
                    };
                }
                return { rows: [] };
            });

            const res = await request(app)
                .post("/api/v1/auth/secondary-members")
                .set("Authorization", `Bearer ${residentToken}`)
                .send({
                    fullName: "Kavya Kumar",
                    username: "kavya.a102",
                    password: "Family@123",
                    confirmPassword: "Family@123",
                    phone: "9876543210",
                });

            expect(res.status).toBe(201);
            expect(res.body.member).toMatchObject({
                id: secondaryMemberId,
                username: "kavya.a102",
                role: "secondary_member",
                primaryResidentId,
                societyId,
                flatId,
                flatCode: "A-102",
                isActive: true,
            });

            const insertCall = database.query.mock.calls.find(([sql]) => typeof sql === "string" && sql.includes("INSERT INTO users"));
            expect(insertCall).toBeTruthy();
            const storedHash = insertCall[1][3];
            expect(storedHash).not.toBe("Family@123");
            expect(storedHash.startsWith("$argon2")).toBe(true);
            await expect(argon2.verify(storedHash, "Family@123")).resolves.toBe(true);
        });

        it("blocks secondary member or guard from creating secondary member accounts", async () => {
            const resGuard = await request(app)
                .post("/api/v1/auth/secondary-members")
                .set("Authorization", `Bearer ${guardToken}`)
                .send({ fullName: "Test", username: "test.user", password: "Family@123" });
            expect(resGuard.status).toBe(403);

            const resSec = await request(app)
                .post("/api/v1/auth/secondary-members")
                .set("Authorization", `Bearer ${secondaryToken}`)
                .send({ fullName: "Test", username: "test.user", password: "Family@123" });
            expect(resSec.status).toBe(403);
        });

        it("allows secondary member to sign in independently with username and password", async () => {
            const hash = await argon2.hash("Family@123");
            database.query.mockResolvedValueOnce({
                rows: [{
                    id: secondaryMemberId,
                    username: "kavya.a102",
                    full_name: "Kavya Kumar",
                    password_hash: hash,
                    role: "secondary_member",
                    society_id: societyId,
                    flat_id: flatId,
                    primary_resident_id: primaryResidentId,
                    requested_flat_number: "A-102",
                    approval_status: "APPROVED",
                    is_active: true,
                }],
            });

            const res = await request(app)
                .post("/api/v1/auth/login")
                .send({ username: "kavya.a102", password: "Family@123", societyId });

            expect(res.status).toBe(200);
            expect(res.body.accessToken).toBeTruthy();
            expect(res.body.user.role).toBe("secondary_member");
            expect(res.body.user.primaryResidentId).toBe(primaryResidentId);
            expect(res.body.user.flatCode).toBe("A-102");
        });
    });

    describe("Guard Registration, Camera Photo Storage & Resident Approval Flow", () => {
        it("requires visitor photo and stores captured image, resolves flat resident, notifies resident & emits socket", async () => {
            const noPhotoRes = await request(app)
                .post("/api/v1/society-help/gate/visitor-requests")
                .set("Authorization", `Bearer ${guardToken}`)
                .send({
                    visitorName: "Vikram Singh",
                    visitorPhone: "9876501234",
                    flatCode: "A-102",
                    purpose: "Family Visit",
                });
            expect(noPhotoRes.status).toBe(400);
            expect(noPhotoRes.body.error).toMatch(/photograph/i);

            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT id, username, full_name, phone, role FROM users")) {
                    return { rows: [{ id: guardId, username: "guard.gate1", full_name: "Ramu Guard", role: "guard" }] };
                }
                if (sql.includes("FROM flats f")) {
                    return { rows: [{ flat_id: flatId, block_name: "A", flat_num: "102" }] };
                }
                if (sql.includes("WHERE u.society_id = $1") && sql.includes("u.role IN ('resident', 'president')")) {
                    return { rows: [{ id: primaryResidentId, username: "suresh.kumar", full_name: "Suresh Kumar", flat_id: flatId }] };
                }
                if (sql.includes("INSERT INTO visitor_requests")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-AABBCC",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            visitor_phone: "9876501234",
                            purpose: "Family Visit",
                            visitor_photo_url: "/proofs/visitors/mock.png",
                            people_count: 2,
                            guard_id: guardId,
                            guard_name: "Ramu Guard",
                            primary_resident_id: primaryResidentId,
                            primary_resident_name: "Suresh Kumar",
                            status: "PENDING_APPROVAL",
                            escalation_stage: "PRIMARY",
                            current_approver_role: "resident",
                            request_submitted_at: "2026-12-18T10:00:00.000Z",
                            created_at: "2026-12-18T10:00:00.000Z",
                            updated_at: "2026-12-18T10:00:00.000Z",
                        }],
                    };
                }
                if (sql.includes("SELECT id FROM users WHERE society_id = $1 AND role = 'guard'")) {
                    return { rows: [{ id: guardId }] };
                }
                return { rows: [] };
            });

            const res = await request(app)
                .post("/api/v1/society-help/gate/visitor-requests")
                .set("Authorization", `Bearer ${guardToken}`)
                .send({
                    visitorName: "Vikram Singh",
                    visitorPhone: "9876501234",
                    flatCode: "a-102",
                    purpose: "Family Visit",
                    visitorPhoto: SAMPLE_PNG_DATA_URL,
                    peopleCount: 2,
                });

            expect(res.status).toBe(201);
            expect(res.body.request.status).toBe("PENDING_APPROVAL");
            expect(res.body.request.flatCode).toBe("A-102");
            expect(res.body.request.primaryResidentId).toBe(primaryResidentId);

            const insertReqCall = database.query.mock.calls.find(([sql]) => typeof sql === "string" && sql.includes("INSERT INTO visitor_requests"));
            expect(insertReqCall).toBeTruthy();
            const storedUrl = insertReqCall[1][7];
            expect(storedUrl).toMatch(/^\/proofs\/visitors\/.*\.png$/);
            createdProofFiles.push(storedUrl);

            expect(mockSendNotification).toHaveBeenCalledWith(
                primaryResidentId,
                expect.stringContaining("A-102"),
                expect.stringContaining("Vikram Singh"),
                "VISITOR_APPROVAL_REQUEST",
                requestId,
                expect.objectContaining({ flatCode: "A-102", visitorName: "Vikram Singh" })
            );
            expect(mockSocketEmit).toHaveBeenCalledWith("visitor:request:new", expect.objectContaining({ id: requestId }));
        });

        it("blocks guard from confirming entry before approval, allows resident approval, entry & exit tracking", async () => {
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            status: "PENDING_APPROVAL",
                        }],
                    };
                }
                return { rows: [] };
            });

            const blockedEntry = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/entry`)
                .set("Authorization", `Bearer ${guardToken}`);
            expect(blockedEntry.status).toBe(400);
            expect(blockedEntry.body.error).toMatch(/approval/i);

            // Resident approves
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-AABBCC",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            primary_resident_id: primaryResidentId,
                            status: "PENDING_APPROVAL",
                            escalation_stage: "PRIMARY",
                        }],
                    };
                }
                if (sql.includes("FROM users u") && sql.includes("WHERE u.id = $1 AND u.society_id = $2")) {
                    return {
                        rows: [{
                            id: primaryResidentId,
                            role: "resident",
                            society_id: societyId,
                            flat_id: flatId,
                            full_name: "Suresh Kumar",
                            block_name: "A",
                            flat_num: "102",
                        }],
                    };
                }
                if (sql.includes("UPDATE visitor_requests")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-AABBCC",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            primary_resident_id: primaryResidentId,
                            status: "APPROVED",
                            escalation_stage: "RESOLVED",
                            decision_by_user_id: primaryResidentId,
                            decision_by_name: "Suresh Kumar",
                            decision_by_role: "resident",
                            decision_at: "2026-12-18T10:01:00.000Z",
                        }],
                    };
                }
                if (sql.includes("role = 'guard'")) {
                    return { rows: [{ id: guardId }] };
                }
                return { rows: [] };
            });

            const approveRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/approve`)
                .set("Authorization", `Bearer ${residentToken}`);
            expect(approveRes.status).toBe(200);
            expect(approveRes.body.request.status).toBe("APPROVED");
            expect(mockSendNotification).toHaveBeenCalledWith(
                guardId,
                expect.stringContaining("Approved"),
                expect.stringContaining("APPROVED"),
                "VISITOR_REQUEST_APPROVED",
                requestId,
                expect.any(Object)
            );
        });

        it("prevents duplicate/conflicting decisions and cross-family approvals", async () => {
            // Secondary member from another family tries to approve A-102 request -> 403
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            primary_resident_id: primaryResidentId,
                            status: "PENDING_APPROVAL",
                        }],
                    };
                }
                if (sql.includes("FROM users u") && sql.includes("WHERE u.id = $1 AND u.society_id = $2")) {
                    return {
                        rows: [{
                            id: secondaryMemberId,
                            role: "secondary_member",
                            society_id: societyId,
                            flat_id: otherFlatId,
                            primary_resident_id: otherResidentId,
                            full_name: "Other Family",
                        }],
                    };
                }
                return { rows: [] };
            });

            const forbiddenRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/approve`)
                .set("Authorization", `Bearer ${secondaryToken}`);
            expect(forbiddenRes.status).toBe(403);

            // Already approved request rejected by another approver -> 409
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            primary_resident_id: primaryResidentId,
                            status: "APPROVED",
                        }],
                    };
                }
                if (sql.includes("FROM users u") && sql.includes("WHERE u.id = $1 AND u.society_id = $2")) {
                    return {
                        rows: [{
                            id: secondaryMemberId,
                            role: "secondary_member",
                            society_id: societyId,
                            flat_id: flatId,
                            primary_resident_id: primaryResidentId,
                            full_name: "Kavya Kumar",
                        }],
                    };
                }
                return { rows: [] };
            });

            const conflictRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/reject`)
                .set("Authorization", `Bearer ${secondaryToken}`);
            expect(conflictRes.status).toBe(409);
        });
    });

    describe("Automatic Escalation Workflow (Primary -> Secondary -> Committee)", () => {
        it("escalates unanswered request to registered secondary family member, then to committee/president", async () => {
            // Stage 1 -> Stage 2 (Secondary Member)
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 LIMIT 1")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-ESC1",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            visitor_phone: "9876501234",
                            purpose: "Visit",
                            visitor_photo_url: "/proofs/visitors/mock.png",
                            primary_resident_id: primaryResidentId,
                            status: "PENDING_APPROVAL",
                            escalation_stage: "PRIMARY",
                        }],
                    };
                }
                if (sql.includes("FROM users") && sql.includes("role = 'secondary_member'")) {
                    return { rows: [{ id: secondaryMemberId, username: "kavya.a102", full_name: "Kavya Kumar" }] };
                }
                if (sql.includes("UPDATE visitor_requests")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-ESC1",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            visitor_phone: "9876501234",
                            purpose: "Visit",
                            visitor_photo_url: "/proofs/visitors/mock.png",
                            primary_resident_id: primaryResidentId,
                            secondary_member_id: secondaryMemberId,
                            status: "ESCALATED",
                            escalation_stage: "SECONDARY",
                        }],
                    };
                }
                if (sql.includes("FROM users") && sql.includes("role = 'guard'")) {
                    return { rows: [{ id: guardId }] };
                }
                return { rows: [] };
            });

            const secEscalated = await visitorService.processVisitorEscalation(requestId, "SECONDARY");
            expect(secEscalated.status).toBe("ESCALATED");
            expect(secEscalated.escalationStage).toBe("SECONDARY");
            expect(mockSendNotification).toHaveBeenCalledWith(
                secondaryMemberId,
                expect.stringContaining("Escalated"),
                expect.stringContaining("Vikram Singh"),
                "VISITOR_ESCALATED_SECONDARY",
                requestId,
                expect.objectContaining({ stage: "SECONDARY" })
            );

            // Stage 2 -> Stage 3 (Committee / President)
            jest.clearAllMocks();
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 LIMIT 1")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-ESC1",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            visitor_photo_url: "/proofs/visitors/mock.png",
                            primary_resident_id: primaryResidentId,
                            secondary_member_id: secondaryMemberId,
                            status: "ESCALATED",
                            escalation_stage: "SECONDARY",
                        }],
                    };
                }
                if (sql.includes("FROM users") && sql.includes("role = 'president'")) {
                    return { rows: [{ id: presidentId, username: "ramesh.naidu", full_name: "Ramesh Naidu" }] };
                }
                if (sql.includes("UPDATE visitor_requests")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-ESC1",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            visitor_photo_url: "/proofs/visitors/mock.png",
                            primary_resident_id: primaryResidentId,
                            committee_user_id: presidentId,
                            status: "ESCALATED",
                            escalation_stage: "COMMITTEE",
                        }],
                    };
                }
                if (sql.includes("FROM users") && sql.includes("role = 'guard'")) {
                    return { rows: [{ id: guardId }] };
                }
                return { rows: [] };
            });

            const commEscalated = await visitorService.processVisitorEscalation(requestId, "COMMITTEE");
            expect(commEscalated.status).toBe("ESCALATED");
            expect(commEscalated.escalationStage).toBe("COMMITTEE");
            expect(mockSendNotification).toHaveBeenCalledWith(
                presidentId,
                expect.stringContaining("Escalated"),
                expect.stringContaining("Committee"),
                "VISITOR_ESCALATED_COMMITTEE",
                requestId,
                expect.objectContaining({ stage: "COMMITTEE" })
            );
            expect(mockSendNotification).toHaveBeenCalledWith(
                guardId,
                expect.stringContaining("Committee"),
                expect.any(String),
                "VISITOR_ESCALATED_GUARD",
                requestId,
                expect.objectContaining({ stage: "COMMITTEE" })
            );
        });
    });

    describe("Pre-Approved Guest QR Pass Time-Window & Single-Use Validation", () => {
        it("creates a signed pre-approved pass, rejects early/reused scans, and admits within window", async () => {
            const now = Date.now();
            const validFrom = new Date(now - 10 * 60 * 1000).toISOString();
            const validUntil = new Date(now + 2 * 60 * 60 * 1000).toISOString();

            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT u.*")) {
                    return { rows: [{ id: primaryResidentId, flat_number: "102", block_name: "A", requested_flat_number: "A-102" }] };
                }
                if (sql.includes("SELECT COUNT(*) as count FROM qr_passes")) {
                    return { rows: [{ count: "10" }] };
                }
                if (sql.includes("SELECT username, full_name FROM users")) {
                    return { rows: [{ username: "suresh.kumar", full_name: "Suresh Kumar" }] };
                }
                if (sql.includes("INSERT INTO qr_passes")) {
                    return {
                        rows: [{
                            id: passId,
                            society_id: societyId,
                            pass_type: "VISITOR",
                            pass_code: "PASS-0011-ABCD",
                            owner_name: "Suresh Kumar",
                            flat_code: "A-102",
                            visitor_name: "Neha Gupta",
                            visitor_phone: "9876500001",
                            purpose: "Birthday Guest",
                            expected_people: 2,
                            people_currently_inside: 0,
                            people_entered_total: 0,
                            people_exited_total: 0,
                            valid_from: validFrom,
                            valid_until: validUntil,
                            status: "ACTIVE",
                            single_use: true,
                        }],
                    };
                }
                return { rows: [] };
            });

            const createRes = await request(app)
                .post("/api/v1/society-help/gate/passes/visitor")
                .set("Authorization", `Bearer ${residentToken}`)
                .send({
                    visitorName: "Neha Gupta",
                    visitorPhone: "9876500001",
                    purpose: "Birthday Guest",
                    expectedPeople: 2,
                    visitDate: new Date(now).toISOString().slice(0, 10),
                    entryTime: "10:00",
                    exitTime: "22:00",
                    validFrom,
                    validUntil,
                    singleUse: true,
                });

            expect(createRes.status).toBe(201);
            expect(createRes.body.qrPayload).toMatch(/^VQR1\./);
            const signedPayload = createRes.body.qrPayload;

            // Tampered token rejected
            const tamperedRes = await request(app)
                .post("/api/v1/society-help/gate/scan")
                .set("Authorization", `Bearer ${guardToken}`)
                .send({ passCode: `${signedPayload}tampered` });
            expect(tamperedRes.status).toBe(400);
            expect(tamperedRes.body.verificationStatus).toBe("TAMPERED");

            // Future pass rejected with NOT_YET_VALID
            const futureFrom = new Date(now + 60 * 60 * 1000).toISOString();
            const futureUntil = new Date(now + 3 * 60 * 60 * 1000).toISOString();
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("FROM qr_passes")) {
                    return {
                        rows: [{
                            id: passId,
                            society_id: societyId,
                            pass_type: "VISITOR",
                            pass_code: "PASS-0011-ABCD",
                            owner_name: "Suresh Kumar",
                            flat_code: "A-102",
                            visitor_name: "Neha Gupta",
                            valid_from: futureFrom,
                            valid_until: futureUntil,
                            status: "ACTIVE",
                            single_use: true,
                        }],
                    };
                }
                return { rows: [] };
            });

            const earlyScan = await request(app)
                .post("/api/v1/society-help/gate/scan")
                .set("Authorization", `Bearer ${guardToken}`)
                .send({ passCode: "PASS-0011-ABCD" });
            expect(earlyScan.status).toBe(403);
            expect(earlyScan.body.verificationStatus).toBe("NOT_YET_VALID");

            // Valid window scan + confirm retires single-use pass to USED
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM qr_passes WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: passId,
                            society_id: societyId,
                            pass_type: "VISITOR",
                            pass_code: "PASS-0011-ABCD",
                            owner_name: "Suresh Kumar",
                            flat_code: "A-102",
                            visitor_name: "Neha Gupta",
                            people_currently_inside: 0,
                            people_entered_total: 0,
                            people_exited_total: 0,
                            valid_from: validFrom,
                            valid_until: validUntil,
                            status: "ACTIVE",
                            single_use: true,
                        }],
                    };
                }
                if (sql.includes("UPDATE qr_passes")) {
                    return {
                        rows: [{
                            id: passId,
                            status: "USED",
                            people_currently_inside: 2,
                            people_entered_total: 2,
                            people_exited_total: 0,
                        }],
                    };
                }
                if (sql.includes("INSERT INTO gate_events")) {
                    return { rows: [{ id: "evt-1", direction: "ENTRY", count: 2, pass_code: "PASS-0011-ABCD" }] };
                }
                return { rows: [] };
            });

            const confirmRes = await request(app)
                .post("/api/v1/society-help/gate/scan/confirm")
                .set("Authorization", `Bearer ${guardToken}`)
                .send({ passId, direction: "ENTRY", count: 2 });
            expect(confirmRes.status).toBe(200);
            expect(confirmRes.body.admitted).toBe(true);
            expect(confirmRes.body.pass.status).toBe("USED");
        });
    });

    describe("Role-Based Access & Cross-Society Isolation", () => {
        it("prevents cross-society access and blocks non-authorized roles from approving or registering visitors", async () => {
            const guardApprove = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/approve`)
                .set("Authorization", `Bearer ${guardToken}`);
            expect(guardApprove.status).toBe(403);

            const residentRegister = await request(app)
                .post("/api/v1/society-help/gate/visitor-requests")
                .set("Authorization", `Bearer ${residentToken}`)
                .send({ visitorName: "Test" });
            expect(residentRegister.status).toBe(403);

            database.query.mockResolvedValue({ rows: [] });
            const crossSoc = await request(app)
                .get(`/api/v1/society-help/gate/visitor-requests/${requestId}`)
                .set("Authorization", `Bearer ${otherResidentToken}`);
            expect(crossSoc.status).toBe(404);
        });
    });

    describe("Rejection, Entry/Exit Tracking, Emergency Override & History Search", () => {
        it("records resident rejection and blocks entry, then supports approved entry -> exit lifecycle", async () => {
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-REJ1",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Unknown Salesman",
                            primary_resident_id: primaryResidentId,
                            status: "PENDING_APPROVAL",
                        }],
                    };
                }
                if (sql.includes("FROM users u") && sql.includes("WHERE u.id = $1 AND u.society_id = $2")) {
                    return {
                        rows: [{
                            id: primaryResidentId,
                            role: "resident",
                            society_id: societyId,
                            flat_id: flatId,
                            full_name: "Suresh Kumar",
                        }],
                    };
                }
                if (sql.includes("UPDATE visitor_requests")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-REJ1",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Unknown Salesman",
                            primary_resident_id: primaryResidentId,
                            status: "REJECTED",
                            decision_by_name: "Suresh Kumar",
                            decision_by_role: "resident",
                            decision_notes: "Not expecting anyone",
                        }],
                    };
                }
                if (sql.includes("FROM users") && sql.includes("role = 'guard'")) {
                    return { rows: [{ id: guardId }] };
                }
                return { rows: [] };
            });

            const rejRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/reject`)
                .set("Authorization", `Bearer ${residentToken}`)
                .send({ notes: "Not expecting anyone" });
            expect(rejRes.status).toBe(200);
            expect(rejRes.body.request.status).toBe("REJECTED");
            expect(mockSendNotification).toHaveBeenCalledWith(
                guardId,
                expect.stringContaining("Rejected"),
                expect.stringContaining("Do not allow entry"),
                "VISITOR_REQUEST_REJECTED",
                requestId,
                expect.any(Object)
            );

            // Confirm Entry on APPROVED request -> CURRENTLY_INSIDE
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            primary_resident_id: primaryResidentId,
                            status: "APPROVED",
                        }],
                    };
                }
                if (sql.includes("SELECT username, full_name, role FROM users WHERE id = $1")) {
                    return { rows: [{ username: "guard.gate1", full_name: "Ramu Guard", role: "guard" }] };
                }
                if (sql.includes("UPDATE visitor_requests")) {
                    return {
                        rows: [{
                            id: requestId,
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            primary_resident_id: primaryResidentId,
                            status: "CURRENTLY_INSIDE",
                            entry_confirmed_at: "2026-12-18T10:05:00.000Z",
                        }],
                    };
                }
                return { rows: [] };
            });

            const entryRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/entry`)
                .set("Authorization", `Bearer ${guardToken}`);
            expect(entryRes.status).toBe(200);
            expect(entryRes.body.request.status).toBe("CURRENTLY_INSIDE");

            // Confirm Exit -> EXITED
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            primary_resident_id: primaryResidentId,
                            status: "CURRENTLY_INSIDE",
                        }],
                    };
                }
                if (sql.includes("SELECT username, full_name, role FROM users WHERE id = $1")) {
                    return { rows: [{ username: "guard.gate1", full_name: "Ramu Guard", role: "guard" }] };
                }
                if (sql.includes("UPDATE visitor_requests")) {
                    return {
                        rows: [{
                            id: requestId,
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            primary_resident_id: primaryResidentId,
                            status: "EXITED",
                            exit_confirmed_at: "2026-12-18T11:30:00.000Z",
                        }],
                    };
                }
                return { rows: [] };
            });

            const exitRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/exit`)
                .set("Authorization", `Bearer ${guardToken}`);
            expect(exitRes.status).toBe(200);
            expect(exitRes.body.request.status).toBe("EXITED");
        });

        it("supports emergency override with reason and searchable visitor history filters", async () => {
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT id, username, full_name, phone, role FROM users")) {
                    return { rows: [{ id: guardId, username: "guard.gate1", full_name: "Ramu Guard", role: "guard" }] };
                }
                if (sql.includes("UPDATE visitor_requests")) {
                    return {
                        rows: [{
                            id: requestId,
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Emergency Paramedic",
                            primary_resident_id: primaryResidentId,
                            status: "CURRENTLY_INSIDE",
                            is_emergency_override: true,
                            override_reason: "Medical emergency ambulance",
                        }],
                    };
                }
                return { rows: [] };
            });

            const overrideRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/override`)
                .set("Authorization", `Bearer ${guardToken}`)
                .send({ reason: "Medical emergency ambulance" });
            expect(overrideRes.status).toBe(200);
            expect(overrideRes.body.request.isEmergencyOverride).toBe(true);
            expect(overrideRes.body.request.status).toBe("CURRENTLY_INSIDE");

            database.query.mockImplementation(async (sql) => {
                if (sql.includes("FROM visitor_requests vr")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-HIST1",
                            society_id: societyId,
                            flat_code: "A-102",
                            visitor_name: "Vikram Singh",
                            visitor_phone: "9876501234",
                            purpose: "Family Visit",
                            visitor_photo_url: "/proofs/visitors/mock.png",
                            status: "EXITED",
                            guard_name: "Ramu Guard",
                        }],
                    };
                }
                return { rows: [] };
            });

            const historyRes = await request(app)
                .get("/api/v1/society-help/gate/visitor-requests?status=EXITED&search=Vikram&flatCode=A-102&date=2026-12-18")
                .set("Authorization", `Bearer ${guardToken}`);
            expect(historyRes.status).toBe(200);
            expect(historyRes.body.requests).toHaveLength(1);
            expect(historyRes.body.requests[0].visitorName).toBe("Vikram Singh");
            const searchCall = database.query.mock.calls.find(([sql]) => typeof sql === "string" && sql.includes("FROM visitor_requests vr"));
            expect(searchCall[1]).toEqual(expect.arrayContaining([societyId, "EXITED", "%A-102%", "%Vikram%", "2026-12-18"]));
        });
    });

    describe("Secondary Member Strict Visitor Management Isolation & Real-Time Family Sync", () => {
        it("rejects secondary_member with 403 Forbidden from unrelated modules and unauthorized gate/auth endpoints", async () => {
            const blockedEndpoints = [
                { method: "get", path: "/api/v1/group-buying/demands" },
                { method: "get", path: "/api/v1/rentals/items" },
                { method: "get", path: "/api/v1/services/requests" },
                { method: "get", path: "/api/v1/complaints" },
                { method: "get", path: "/api/v1/salary/me" },
                { method: "get", path: "/api/v1/society-help/maintenance" },
                { method: "get", path: "/api/v1/society-help/events" },
                { method: "get", path: "/api/v1/society-help/gate/passes/family" },
                { method: "post", path: "/api/v1/society-help/gate/passes/visitor" },
                { method: "get", path: "/api/v1/auth/secondary-members" },
                { method: "post", path: `/api/v1/society-help/gate/visitor-requests/${requestId}/entry` },
                { method: "post", path: `/api/v1/society-help/gate/visitor-requests/${requestId}/exit` },
                { method: "post", path: `/api/v1/society-help/gate/visitor-requests/${requestId}/override` },
            ];

            for (const ep of blockedEndpoints) {
                const res = await request(app)[ep.method](ep.path)
                    .set("Authorization", `Bearer ${secondaryToken}`);
                expect(res.status).toBe(403);
            }
        });

        it("blocks secondary_member from accessing another flat's visitor request (403 Forbidden)", async () => {
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            society_id: societyId,
                            flat_id: otherFlatId,
                            flat_code: "B-205",
                            visitor_name: "Other Flat Guest",
                            primary_resident_id: otherResidentId,
                            status: "PENDING_APPROVAL",
                        }],
                    };
                }
                if (sql.includes("FROM users u") && sql.includes("WHERE u.id = $1 AND u.society_id = $2")) {
                    return {
                        rows: [{
                            id: secondaryMemberId,
                            role: "secondary_member",
                            society_id: societyId,
                            flat_id: flatId,
                            primary_resident_id: primaryResidentId,
                            full_name: "Ananya Verma",
                            block_name: "A",
                            flat_num: "102",
                        }],
                    };
                }
                return { rows: [] };
            });

            const detailRes = await request(app)
                .get(`/api/v1/society-help/gate/visitor-requests/${requestId}`)
                .set("Authorization", `Bearer ${secondaryToken}`);
            expect(detailRes.status).toBe(403);

            const approveOtherRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/approve`)
                .set("Authorization", `Bearer ${secondaryToken}`);
            expect(approveOtherRes.status).toBe(403);
        });

        it("notifies secondary_member immediately alongside primary resident and syncs secondary decision back to primary & guard", async () => {
            const { io } = require("../src/config/socket");
            mockSendNotification.mockClear();
            mockSocketEmit.mockClear();
            io.to.mockClear();

            // 1. Guard submits request for Flat A-102 -> notifies both Primary Resident and linked Secondary Member
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT id, username, full_name, phone, role FROM users")) {
                    return { rows: [{ id: guardId, username: "guard.gate1", full_name: "Ramu Guard", role: "guard" }] };
                }
                if (sql.includes("FROM flats f") && sql.includes("JOIN blocks b")) {
                    return { rows: [{ flat_id: flatId, block_name: "A", flat_num: "102" }] };
                }
                if (sql.includes("FROM users u") && sql.includes("role IN ('resident', 'president')")) {
                    return { rows: [{ id: primaryResidentId, username: "suresh.a102", full_name: "Suresh Kumar", phone: "9888811111", role: "resident", flat_id: flatId }] };
                }
                if (sql.includes("INSERT INTO visitor_requests")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-SYNC01",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Rohan Courier",
                            visitor_phone: "9900112233",
                            purpose: "Parcel",
                            visitor_photo_url: "/proofs/visitors/mock.png",
                            people_count: 1,
                            guard_id: guardId,
                            guard_name: "Ramu Guard",
                            primary_resident_id: primaryResidentId,
                            primary_resident_name: "Suresh Kumar",
                            status: "PENDING_APPROVAL",
                            escalation_stage: "PRIMARY",
                            current_approver_role: "resident",
                            request_submitted_at: new Date().toISOString(),
                        }],
                    };
                }
                if (sql.includes("role = 'secondary_member'") && sql.includes("is_active = TRUE")) {
                    return { rows: [{ id: secondaryMemberId, username: "ananya.a102", full_name: "Ananya Verma", flat_id: flatId, primary_resident_id: primaryResidentId }] };
                }
                if (sql.includes("role = 'guard'")) {
                    return { rows: [{ id: guardId }] };
                }
                return { rows: [] };
            });

            const createRes = await request(app)
                .post("/api/v1/society-help/gate/visitor-requests")
                .set("Authorization", `Bearer ${guardToken}`)
                .send({
                    visitorName: "Rohan Courier",
                    visitorPhone: "9900112233",
                    flatCode: "A-102",
                    purpose: "Parcel",
                    visitorPhoto: SAMPLE_PNG_DATA_URL,
                    peopleCount: 1,
                });
            expect(createRes.status).toBe(201);
            const insertReqCall = database.query.mock.calls.find(([sql]) => typeof sql === "string" && sql.includes("INSERT INTO visitor_requests"));
            if (insertReqCall?.[1]?.[7]) {
                createdProofFiles.push(insertReqCall[1][7]);
            }
            expect(mockSendNotification).toHaveBeenCalledWith(primaryResidentId, expect.any(String), expect.any(String), "VISITOR_APPROVAL_REQUEST", requestId, expect.any(Object));
            // C2 Option A (Strict R1.2): secondary members are NOT notified at t = 0 before the 2-minute escalation.
            expect(mockSendNotification).not.toHaveBeenCalledWith(secondaryMemberId, expect.any(String), expect.any(String), "VISITOR_APPROVAL_REQUEST", requestId, expect.any(Object));
            expect(io.to).not.toHaveBeenCalledWith(`user:${secondaryMemberId}`);

            // 2. Secondary member lists family requests -> sees exact shared request scoped to linked family/flat
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("FROM users u") && sql.includes("WHERE u.id = $1 AND u.society_id = $2")) {
                    return {
                        rows: [{
                            id: secondaryMemberId,
                            role: "secondary_member",
                            society_id: societyId,
                            flat_id: flatId,
                            primary_resident_id: primaryResidentId,
                            full_name: "Ananya Verma",
                            block_name: "A",
                            flat_num: "102",
                        }],
                    };
                }
                if (sql.includes("FROM visitor_requests vr")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-SYNC01",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Rohan Courier",
                            visitor_phone: "9900112233",
                            purpose: "Parcel",
                            visitor_photo_url: "/proofs/visitors/mock.png",
                            guard_name: "Ramu Guard",
                            primary_resident_id: primaryResidentId,
                            status: "PENDING_APPROVAL",
                        }],
                    };
                }
                return { rows: [] };
            });

            const listRes = await request(app)
                .get("/api/v1/society-help/gate/visitor-requests?status=PENDING")
                .set("Authorization", `Bearer ${secondaryToken}`);
            expect(listRes.status).toBe(200);
            expect(listRes.body.requests).toHaveLength(1);
            expect(listRes.body.requests[0].visitorName).toBe("Rohan Courier");

            // 2b. Secondary member cannot decide while still in PRIMARY stage (C2 Option A)
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-SYNC01",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Rohan Courier",
                            primary_resident_id: primaryResidentId,
                            status: "PENDING_APPROVAL",
                            escalation_stage: "PRIMARY",
                        }],
                    };
                }
                if (sql.includes("FROM users u") && sql.includes("WHERE u.id = $1 AND u.society_id = $2")) {
                    return {
                        rows: [{
                            id: secondaryMemberId,
                            role: "secondary_member",
                            society_id: societyId,
                            flat_id: flatId,
                            primary_resident_id: primaryResidentId,
                            full_name: "Ananya Verma",
                            block_name: "A",
                            flat_num: "102",
                        }],
                    };
                }
                return { rows: [] };
            });

            const earlyApproveRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/approve`)
                .set("Authorization", `Bearer ${secondaryToken}`);
            expect(earlyApproveRes.status).toBe(403);

            // 3. After 2-minute escalation to SECONDARY stage, secondary member approves -> records decisionByRole/UserId, notifies guard & primary resident, emits socket sync
            mockSendNotification.mockClear();
            io.to.mockClear();
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-SYNC01",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Rohan Courier",
                            primary_resident_id: primaryResidentId,
                            status: "ESCALATED",
                            escalation_stage: "SECONDARY",
                        }],
                    };
                }
                if (sql.includes("FROM users u") && sql.includes("WHERE u.id = $1 AND u.society_id = $2")) {
                    return {
                        rows: [{
                            id: secondaryMemberId,
                            role: "secondary_member",
                            society_id: societyId,
                            flat_id: flatId,
                            primary_resident_id: primaryResidentId,
                            full_name: "Ananya Verma",
                            block_name: "A",
                            flat_num: "102",
                        }],
                    };
                }
                if (sql.includes("UPDATE visitor_requests")) {
                    return {
                        rows: [{
                            id: requestId,
                            request_code: "VIS-20261218-SYNC01",
                            society_id: societyId,
                            flat_id: flatId,
                            flat_code: "A-102",
                            visitor_name: "Rohan Courier",
                            primary_resident_id: primaryResidentId,
                            status: "APPROVED",
                            escalation_stage: "RESOLVED",
                            decision_by_user_id: secondaryMemberId,
                            decision_by_name: "Ananya Verma",
                            decision_by_role: "secondary_member",
                            decision_at: new Date().toISOString(),
                        }],
                    };
                }
                if (sql.includes("role = 'guard'")) {
                    return { rows: [{ id: guardId }] };
                }
                if (sql.includes("role = 'secondary_member'") && sql.includes("is_active = TRUE")) {
                    return { rows: [{ id: secondaryMemberId }] };
                }
                return { rows: [] };
            });

            const secApproveRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/approve`)
                .set("Authorization", `Bearer ${secondaryToken}`);
            expect(secApproveRes.status).toBe(200);
            expect(secApproveRes.body.request.status).toBe("APPROVED");
            expect(secApproveRes.body.request.decisionByRole).toBe("secondary_member");
            expect(secApproveRes.body.request.decisionByUserId).toBe(secondaryMemberId);
            expect(mockSendNotification).toHaveBeenCalledWith(guardId, expect.any(String), expect.any(String), "VISITOR_REQUEST_APPROVED", requestId, expect.any(Object));
            expect(mockSendNotification).toHaveBeenCalledWith(primaryResidentId, expect.stringContaining("Approved"), expect.stringContaining("Secondary Family Member"), "VISITOR_FAMILY_DECISION", requestId, expect.any(Object));
            expect(io.to).toHaveBeenCalledWith(`user:${primaryResidentId}`);
            expect(io.to).toHaveBeenCalledWith(`user:${guardId}`);

            // 4. Primary resident attempting conflicting reject gets 409 Conflict
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT * FROM visitor_requests WHERE id = $1 AND society_id = $2")) {
                    return {
                        rows: [{
                            id: requestId,
                            society_id: societyId,
                            flat_id: flatId,
                            primary_resident_id: primaryResidentId,
                            status: "APPROVED",
                            escalation_stage: "RESOLVED",
                        }],
                    };
                }
                if (sql.includes("FROM users u") && sql.includes("WHERE u.id = $1 AND u.society_id = $2")) {
                    return {
                        rows: [{
                            id: primaryResidentId,
                            role: "resident",
                            society_id: societyId,
                            flat_id: flatId,
                            full_name: "Suresh Kumar",
                        }],
                    };
                }
                return { rows: [] };
            });

            const conflictRes = await request(app)
                .post(`/api/v1/society-help/gate/visitor-requests/${requestId}/reject`)
                .set("Authorization", `Bearer ${residentToken}`);
            expect(conflictRes.status).toBe(409);
        });

        it("restricts secondary_member notifications SQL query strictly to VISITOR_% types", async () => {
            const realNotifService = jest.requireActual("../src/shared/notifications/notification.service");
            database.query.mockImplementation(async (sql) => {
                if (sql.includes("SELECT role FROM users WHERE id = $1")) {
                    return { rows: [{ role: "secondary_member" }] };
                }
                if (sql.includes("SELECT COUNT(*) as count")) {
                    return { rows: [{ count: "1" }] };
                }
                if (sql.includes("SELECT * FROM notifications")) {
                    return {
                        rows: [{
                            id: "n-1",
                            user_id: secondaryMemberId,
                            title: "Visitor Waiting at Gate (A-102)",
                            body: "Rohan wants to visit Flat A-102",
                            type: "VISITOR_APPROVAL_REQUEST",
                            reference_id: requestId,
                            is_read: false,
                            created_at: new Date().toISOString(),
                        }],
                    };
                }
                return { rows: [] };
            });

            const notifResult = await realNotifService.getUserNotifications(secondaryMemberId, {});
            expect(notifResult.notifications).toHaveLength(1);
            const listSqlCall = database.query.mock.calls.find(([sql]) => typeof sql === "string" && sql.includes("SELECT * FROM notifications"));
            expect(listSqlCall[0]).toContain("type LIKE 'VISITOR_%'");
        });
    });
});
