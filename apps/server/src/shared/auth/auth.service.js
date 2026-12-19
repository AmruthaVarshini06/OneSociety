"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = login;
exports.registerResident = registerResident;
exports.registerPresident = registerPresident;
exports.listResidentRequests = listResidentRequests;
exports.approveResidentRequest = approveResidentRequest;
exports.rejectResidentRequest = rejectResidentRequest;
exports.refreshAccessToken = refreshAccessToken;
exports.logout = logout;
exports.changePassword = changePassword;
exports.createAccount = createAccount;
exports.createSecondaryMember = createSecondaryMember;
exports.listSecondaryMembers = listSecondaryMembers;
exports.updateSecondaryMemberStatus = updateSecondaryMemberStatus;
exports.deleteSecondaryMember = deleteSecondaryMember;
exports.updateFcmToken = updateFcmToken;
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const argon2_1 = __importDefault(require("argon2"));
const supabase_1 = require("../../config/supabase");

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let residentSchemaEnsured = false;
let secondaryMemberSchemaEnsured = false;

async function ensureSecondaryMemberSchema() {
    if (secondaryMemberSchemaEnsured)
        return;
    try {
        await (0, supabase_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS primary_resident_id UUID REFERENCES users(id) ON DELETE CASCADE`);
        await (0, supabase_1.query)(`CREATE INDEX IF NOT EXISTS idx_users_primary_resident ON users(primary_resident_id)`);
        secondaryMemberSchemaEnsured = true;
    }
    catch {
    }
}

async function ensureResidentRegistrationSchema() {
    if (residentSchemaEnsured)
        return;
    try {
        await (0, supabase_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(255)`);
        await (0, supabase_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(50)`);
        await (0, supabase_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS requested_flat_number VARCHAR(50)`);
        await (0, supabase_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) NOT NULL DEFAULT 'APPROVED'`);
        await (0, supabase_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS rejection_reason TEXT`);
        await (0, supabase_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL`);
        await (0, supabase_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITH TIME ZONE`);
        await (0, supabase_1.query)(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_one_president_per_society ON users(society_id) WHERE role = 'president' AND is_active = TRUE`);
        residentSchemaEnsured = true;
    }
    catch {
    }
}

function normalizeFlatNumber(flatNumber) {
    return String(flatNumber || '').trim().replace(/\s+/g, '').toUpperCase();
}

function parseFlatNumber(normalizedFlat) {
    const hyphenIdx = normalizedFlat.indexOf('-');
    if (hyphenIdx > 0 && hyphenIdx < normalizedFlat.length - 1) {
        return {
            blockName: normalizedFlat.slice(0, hyphenIdx),
            flatNum: normalizedFlat.slice(hyphenIdx + 1),
        };
    }
    return {
        blockName: 'Main',
        flatNum: normalizedFlat,
    };
}

function buildGeneratedResidentUsername(normalizedFlat) {
    const slug = normalizedFlat.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'flat';
    const suffix = crypto_1.default.randomBytes(4).toString('hex');
    return `res.${slug}.${suffix}`;
}

function sendNotificationSafe(userId, title, body, type, referenceId, data) {
    try {
        // Lazy require avoids circular import with notification.service -> auth.service
        const notificationService = require('../notifications/notification.service');
        if (notificationService && typeof notificationService.sendNotification === 'function') {
            return notificationService.sendNotification(userId, title, body, type, referenceId, data).catch(() => null);
        }
    }
    catch {
    }
    return Promise.resolve(null);
}
function createHttpError(statusCode, message) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}
function getAccessSecret() {
    const s = process.env.JWT_ACCESS_SECRET;
    if (!s)
        throw new Error('JWT_ACCESS_SECRET not set');
    return s;
}
function getRefreshSecret() {
    const s = process.env.JWT_REFRESH_SECRET;
    if (!s)
        throw new Error('JWT_REFRESH_SECRET not set');
    return s;
}
function signAccessToken(payload) {
    return jsonwebtoken_1.default.sign(payload, getAccessSecret(), {
        expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN ?? '15m'),
    });
}
function signRefreshToken(payload) {
    return jsonwebtoken_1.default.sign(payload, getRefreshSecret(), {
        expiresIn: (process.env.JWT_REFRESH_EXPIRES_IN ?? '7d'),
    });
}
/*
 * Flat-number uniqueness rule:
 * Within a society, each flat number may belong to at most ONE active approved resident
 * (approval_status = 'APPROVED' AND is_active = TRUE) or ONE pending registration request
 * (approval_status = 'PENDING'). Rejected requests do not hold the flat, allowing a new or
 * corrected registration for that flat number.
 */
async function findOccupyingResidentForFlat(societyId, normalizedFlat, excludeUserId) {
    const params = [societyId, normalizedFlat];
    let excludeClause = '';
    if (excludeUserId) {
        params.push(excludeUserId);
        excludeClause = ` AND u.id <> $3`;
    }
    const res = await (0, supabase_1.query)(`SELECT u.id, u.approval_status, u.is_active
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.society_id = $1
         AND u.role = 'resident'
         AND (
           COALESCE(u.approval_status, 'APPROVED') = 'PENDING'
           OR (COALESCE(u.approval_status, 'APPROVED') = 'APPROVED' AND u.is_active = TRUE)
         )
         AND (
           UPPER(btrim(COALESCE(u.requested_flat_number, ''))) = $2
           OR UPPER(btrim(COALESCE(b.name || '-' || f.number, ''))) = $2
           OR (POSITION('-' IN $2) = 0 AND UPPER(btrim(COALESCE(f.number, ''))) = $2)
         )${excludeClause}
       LIMIT 1`, params);
    return res.rows[0] || null;
}

async function resolveOrCreateFlatId(societyId, normalizedFlat) {
    const { blockName, flatNum } = parseFlatNumber(normalizedFlat);
    const existingFlat = await (0, supabase_1.query)(`SELECT f.id
       FROM flats f
       JOIN blocks b ON f.block_id = b.id
       WHERE f.society_id = $1
         AND (
           UPPER(btrim(b.name || '-' || f.number)) = $2
           OR (UPPER(btrim(b.name)) = UPPER($3) AND UPPER(btrim(f.number)) = UPPER($4))
         )
       LIMIT 1`, [societyId, normalizedFlat, blockName, flatNum]);
    if (existingFlat.rows[0]) {
        return existingFlat.rows[0].id;
    }
    let blockRes = await (0, supabase_1.query)(`SELECT id FROM blocks WHERE society_id = $1 AND UPPER(btrim(name)) = UPPER($2) LIMIT 1`, [societyId, blockName]);
    let blockId = blockRes.rows[0]?.id;
    if (!blockId) {
        const createdBlock = await (0, supabase_1.query)(`INSERT INTO blocks (society_id, name) VALUES ($1, $2) RETURNING id`, [societyId, blockName]);
        blockId = createdBlock.rows[0].id;
    }
    const createdFlat = await (0, supabase_1.query)(`INSERT INTO flats (society_id, block_id, number, floor, is_at_home)
       VALUES ($1, $2, $3, 1, TRUE)
       ON CONFLICT (block_id, number) DO UPDATE SET number = EXCLUDED.number
       RETURNING id`, [societyId, blockId, flatNum]);
    return createdFlat.rows[0].id;
}

function mapResidentRequestRow(row) {
    const flatNumber = row.requested_flat_number || (row.block_name && row.flat_num ? `${row.block_name}-${row.flat_num}` : row.flat_num || null);
    return {
        id: row.id,
        fullName: row.full_name,
        flatNumber,
        email: row.email,
        phone: row.phone,
        approvalStatus: row.approval_status || (row.is_active ? 'APPROVED' : 'REJECTED'),
        rejectionReason: row.rejection_reason || null,
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
        reviewedAt: row.reviewed_at || null,
    };
}

async function registerResident(input) {
    await ensureResidentRegistrationSchema();
    const societyRes = await (0, supabase_1.query)('SELECT id, name FROM societies WHERE id = $1 LIMIT 1', [input.societyId]);
    if (societyRes.rows.length === 0) {
        throw createHttpError(404, 'Selected society not found');
    }
    const normalizedFlat = normalizeFlatNumber(input.flatNumber);
    const normalizedEmail = input.email.toLowerCase().trim();
    const normalizedPhone = input.phone.trim();
    const fullName = input.fullName.trim();

    const occupyingResident = await findOccupyingResidentForFlat(input.societyId, normalizedFlat);
    if (occupyingResident) {
        const msg = occupyingResident.approval_status === 'PENDING'
            ? 'A pending registration request already exists for this flat number'
            : 'An active resident account is already registered for this flat number';
        throw createHttpError(409, msg);
    }

    const emailConflict = await (0, supabase_1.query)(`SELECT id FROM users
       WHERE LOWER(email) = LOWER($1)
         AND (
           COALESCE(approval_status, 'APPROVED') = 'PENDING'
           OR (COALESCE(approval_status, 'APPROVED') = 'APPROVED' AND is_active = TRUE)
         )
       LIMIT 1`, [normalizedEmail]);
    if (emailConflict.rows.length > 0) {
        throw createHttpError(409, 'An account or pending request with this email already exists');
    }

    const passwordHash = await argon2_1.default.hash(input.password);
    const generatedUsername = buildGeneratedResidentUsername(normalizedFlat);
    const insertRes = await (0, supabase_1.query)(`INSERT INTO users (
         username, full_name, email, phone, password_hash, role, society_id,
         requested_flat_number, approval_status, must_change_password, is_active
       ) VALUES ($1, $2, $3, $4, $5, 'resident', $6, $7, 'PENDING', FALSE, FALSE)
       RETURNING id, username, full_name, email, phone, role, society_id, requested_flat_number, approval_status, is_active, created_at`, [generatedUsername, fullName, normalizedEmail, normalizedPhone, passwordHash, input.societyId, normalizedFlat]);
    const created = insertRes.rows[0];

    const presidentsRes = await (0, supabase_1.query)(`SELECT id FROM users WHERE society_id = $1 AND role = 'president' AND is_active = TRUE`, [input.societyId]);
    for (const president of presidentsRes.rows) {
        await sendNotificationSafe(
            president.id,
            'New Resident Registration Request',
            `${fullName} (Flat ${normalizedFlat}) submitted a resident account request for approval.`,
            'RESIDENT_REGISTRATION_REQUEST',
            created.id,
            {
                requestId: created.id,
                fullName,
                flatNumber: normalizedFlat,
                email: normalizedEmail,
                phone: normalizedPhone,
            },
        );
    }

    return {
        message: 'Registration submitted. Your account is pending approval by the Society President.',
        request: mapResidentRequestRow(created),
    };
}

/*
 * Single-president rule:
 * Each society/apartment may have at most ONE active president account.
 * Enforced both in application logic and via the partial unique index
 * `idx_users_one_president_per_society` on (society_id) WHERE role = 'president' AND is_active = TRUE.
 */
async function findActivePresidentForSociety(societyId) {
    const res = await (0, supabase_1.query)(`SELECT id, username, full_name FROM users WHERE society_id = $1 AND role = 'president' AND is_active = TRUE LIMIT 1`, [societyId]);
    return res.rows[0] || null;
}

async function registerPresident(input) {
    await ensureResidentRegistrationSchema();
    const societyRes = await (0, supabase_1.query)('SELECT id, name FROM societies WHERE id = $1 LIMIT 1', [input.societyId]);
    if (societyRes.rows.length === 0) {
        throw createHttpError(404, 'Selected society not found');
    }
    const existingPresident = await findActivePresidentForSociety(input.societyId);
    if (existingPresident) {
        throw createHttpError(409, 'A president account already exists for this society. Only one president is allowed per society.');
    }
    const normalizedUsername = input.username.toLowerCase().trim();
    const normalizedEmail = input.email.toLowerCase().trim();
    const normalizedPhone = input.phone.trim();
    const fullName = input.fullName.trim();

    const usernameConflict = await (0, supabase_1.query)('SELECT id FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1', [normalizedUsername]);
    if (usernameConflict.rows.length > 0) {
        throw createHttpError(409, 'This username is already taken');
    }
    const emailConflict = await (0, supabase_1.query)(`SELECT id FROM users
       WHERE LOWER(email) = LOWER($1)
         AND (
           COALESCE(approval_status, 'APPROVED') = 'PENDING'
           OR (COALESCE(approval_status, 'APPROVED') = 'APPROVED' AND is_active = TRUE)
         )
       LIMIT 1`, [normalizedEmail]);
    if (emailConflict.rows.length > 0) {
        throw createHttpError(409, 'An account or pending request with this email already exists');
    }

    const passwordHash = await argon2_1.default.hash(input.password);
    try {
        const insertRes = await (0, supabase_1.query)(`INSERT INTO users (
             username, full_name, email, phone, password_hash, role, society_id,
             approval_status, must_change_password, is_active
           ) VALUES ($1, $2, $3, $4, $5, 'president', $6, 'APPROVED', FALSE, TRUE)
           RETURNING id, username, full_name, email, phone, role, society_id, approval_status, is_active, created_at`, [normalizedUsername, fullName, normalizedEmail, normalizedPhone, passwordHash, input.societyId]);
        const created = insertRes.rows[0];
        return {
            message: 'President account created successfully. You can now sign in with your username and password.',
            user: {
                id: created.id,
                username: created.username,
                fullName: created.full_name,
                email: created.email,
                phone: created.phone,
                role: created.role,
                societyId: created.society_id,
                approvalStatus: created.approval_status,
                isActive: Boolean(created.is_active),
                createdAt: created.created_at,
            },
        };
    }
    catch (err) {
        if (err && err.code === '23505' && String(err.constraint || err.detail || '').includes('president')) {
            throw createHttpError(409, 'A president account already exists for this society. Only one president is allowed per society.');
        }
        throw err;
    }
}

async function listResidentRequests(societyId, statusFilter) {
    await ensureResidentRegistrationSchema();
    const params = [societyId];
    let statusClause = '';
    if (statusFilter && statusFilter !== 'ALL') {
        params.push(statusFilter);
        statusClause = ` AND COALESCE(u.approval_status, 'APPROVED') = $2`;
    }
    const [listRes, countsRes] = await Promise.all([
        (0, supabase_1.query)(`SELECT u.id, u.full_name, u.email, u.phone, u.requested_flat_number, u.approval_status,
                u.rejection_reason, u.is_active, u.created_at, u.reviewed_at,
                b.name AS block_name, f.number AS flat_num
         FROM users u
         LEFT JOIN flats f ON u.flat_id = f.id
         LEFT JOIN blocks b ON f.block_id = b.id
         WHERE u.society_id = $1
           AND u.role = 'resident'
           AND (u.requested_flat_number IS NOT NULL OR COALESCE(u.approval_status, 'APPROVED') IN ('PENDING', 'REJECTED'))
           ${statusClause}
         ORDER BY
           CASE COALESCE(u.approval_status, 'APPROVED') WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END,
           u.created_at DESC`, params),
        (0, supabase_1.query)(`SELECT
           COUNT(*) FILTER (WHERE COALESCE(approval_status, 'APPROVED') = 'PENDING')::int AS pending,
           COUNT(*) FILTER (WHERE COALESCE(approval_status, 'APPROVED') = 'APPROVED' AND requested_flat_number IS NOT NULL)::int AS approved,
           COUNT(*) FILTER (WHERE COALESCE(approval_status, 'APPROVED') = 'REJECTED')::int AS rejected
         FROM users
         WHERE society_id = $1 AND role = 'resident'`, [societyId]),
    ]);
    return {
        requests: listRes.rows.map(mapResidentRequestRow),
        counts: countsRes.rows[0] || { pending: 0, approved: 0, rejected: 0 },
    };
}

async function approveResidentRequest(requestUserId, presidentUserId, societyId) {
    await ensureResidentRegistrationSchema();
    if (!UUID_REGEX.test(String(requestUserId || ''))) {
        throw createHttpError(400, 'Invalid registration request ID');
    }
    const res = await (0, supabase_1.query)(`SELECT u.*, b.name AS block_name, f.number AS flat_num
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1 AND u.society_id = $2 AND u.role = 'resident'
       LIMIT 1`, [requestUserId, societyId]);
    const target = res.rows[0];
    if (!target) {
        throw createHttpError(404, 'Resident registration request not found');
    }
    if ((target.approval_status || 'APPROVED') !== 'PENDING') {
        throw createHttpError(400, `Request has already been ${String(target.approval_status).toLowerCase()}`);
    }
    const flatNumber = normalizeFlatNumber(target.requested_flat_number || (target.block_name && target.flat_num ? `${target.block_name}-${target.flat_num}` : target.flat_num));
    if (!flatNumber) {
        throw createHttpError(400, 'Resident flat number is missing on this request');
    }
    const conflict = await findOccupyingResidentForFlat(societyId, flatNumber, target.id);
    if (conflict) {
        throw createHttpError(409, 'Another active resident is already assigned to this flat number');
    }
    const flatId = await resolveOrCreateFlatId(societyId, flatNumber);
    const updatedRes = await (0, supabase_1.query)(`UPDATE users
       SET approval_status = 'APPROVED',
           is_active = TRUE,
           flat_id = $1,
           requested_flat_number = $2,
           rejection_reason = NULL,
           reviewed_by = $3,
           reviewed_at = NOW()
       WHERE id = $4 AND society_id = $5
       RETURNING id, full_name, email, phone, requested_flat_number, approval_status, rejection_reason, is_active, created_at, reviewed_at`, [flatId, flatNumber, presidentUserId, target.id, societyId]);
    const updated = updatedRes.rows[0];

    await sendNotificationSafe(
        target.id,
        'Resident Account Approved',
        `Your resident account for Flat ${flatNumber} has been approved by the Society President. You can now sign in with your flat number.`,
        'RESIDENT_REGISTRATION_APPROVED',
        target.id,
        { flatNumber, approvalStatus: 'APPROVED' },
    );

    return {
        message: `Approved resident account for Flat ${flatNumber}`,
        request: mapResidentRequestRow(updated),
    };
}

async function rejectResidentRequest(requestUserId, presidentUserId, societyId, reason) {
    await ensureResidentRegistrationSchema();
    if (!UUID_REGEX.test(String(requestUserId || ''))) {
        throw createHttpError(400, 'Invalid registration request ID');
    }
    const res = await (0, supabase_1.query)(`SELECT u.*, b.name AS block_name, f.number AS flat_num
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1 AND u.society_id = $2 AND u.role = 'resident'
       LIMIT 1`, [requestUserId, societyId]);
    const target = res.rows[0];
    if (!target) {
        throw createHttpError(404, 'Resident registration request not found');
    }
    if ((target.approval_status || 'APPROVED') !== 'PENDING') {
        throw createHttpError(400, `Request has already been ${String(target.approval_status).toLowerCase()}`);
    }
    const cleanReason = typeof reason === 'string' && reason.trim() ? reason.trim() : null;
    const flatNumber = normalizeFlatNumber(target.requested_flat_number || (target.block_name && target.flat_num ? `${target.block_name}-${target.flat_num}` : target.flat_num));
    const updatedRes = await (0, supabase_1.query)(`UPDATE users
       SET approval_status = 'REJECTED',
           is_active = FALSE,
           rejection_reason = $1,
           reviewed_by = $2,
           reviewed_at = NOW()
       WHERE id = $3 AND society_id = $4
       RETURNING id, full_name, email, phone, requested_flat_number, approval_status, rejection_reason, is_active, created_at, reviewed_at`, [cleanReason, presidentUserId, target.id, societyId]);
    const updated = updatedRes.rows[0];

    await sendNotificationSafe(
        target.id,
        'Resident Registration Rejected',
        cleanReason
            ? `Your registration request for Flat ${flatNumber} was rejected: ${cleanReason}`
            : `Your registration request for Flat ${flatNumber} was rejected by the Society President.`,
        'RESIDENT_REGISTRATION_REJECTED',
        target.id,
        { flatNumber, approvalStatus: 'REJECTED', reason: cleanReason },
    );

    return {
        message: `Rejected resident registration for Flat ${flatNumber}`,
        request: mapResidentRequestRow(updated),
    };
}

async function login(identifier, password, societyId, expectedProviderCategory, options = {}) {
    const loginMode = options.loginMode || null;
    let rows;
    if (loginMode === 'flat') {
        await ensureResidentRegistrationSchema();
        const normalizedFlat = normalizeFlatNumber(identifier);
        const res = await (0, supabase_1.query)(`SELECT u.*, b.name AS block_name, f.number AS flat_num
           FROM users u
           LEFT JOIN flats f ON u.flat_id = f.id
           LEFT JOIN blocks b ON f.block_id = b.id
           WHERE u.society_id = $2
             AND u.role = 'resident'
             AND (
               UPPER(btrim(COALESCE(u.requested_flat_number, ''))) = $1
               OR UPPER(btrim(COALESCE(b.name || '-' || f.number, ''))) = $1
               OR (POSITION('-' IN $1) = 0 AND UPPER(btrim(COALESCE(f.number, ''))) = $1)
             )
           ORDER BY
             CASE
               WHEN COALESCE(u.approval_status, 'APPROVED') = 'APPROVED' AND u.is_active = TRUE THEN 0
               WHEN COALESCE(u.approval_status, 'APPROVED') = 'PENDING' THEN 1
               ELSE 2
             END,
             u.created_at DESC
           LIMIT 1`, [normalizedFlat, societyId]);
        rows = res.rows;
    }
    else if (loginMode === 'username') {
        await ensureResidentRegistrationSchema();
        const res = await (0, supabase_1.query)(`SELECT u.*, b.name AS block_name, f.number AS flat_num
           FROM users u
           LEFT JOIN flats f ON u.flat_id = f.id
           LEFT JOIN blocks b ON f.block_id = b.id
           WHERE LOWER(u.username) = LOWER($1) AND u.society_id = $2
           LIMIT 1`, [identifier.trim(), societyId]);
        rows = res.rows;
    }
    else {
        const res = await (0, supabase_1.query)('SELECT * FROM users WHERE LOWER(username) = LOWER($1) AND society_id = $2', [identifier.trim(), societyId]);
        rows = res.rows;
    }
    const user = rows[0];
    if (!user) {
        throw createHttpError(401, 'Invalid credentials');
    }
    const passwordValid = await argon2_1.default.verify(user.password_hash, password);
    if (!passwordValid) {
        throw createHttpError(401, 'Invalid credentials');
    }
    if (options.expectedRole && user.role !== options.expectedRole) {
        throw createHttpError(403, 'Role mismatch: You are not authorized to log in as this role.');
    }
    if (loginMode === 'username' && user.role === 'resident') {
        throw createHttpError(403, 'Residents must sign in with their flat number and password');
    }
    // Check approval state only after password verification so wrong-password probes cannot enumerate pending/rejected accounts.
    const approvalStatus = String(user.approval_status || (user.is_active === false ? 'REJECTED' : 'APPROVED')).toUpperCase();
    if (approvalStatus === 'PENDING') {
        throw createHttpError(403, 'Your account is pending approval by the Society President.');
    }
    if (approvalStatus === 'REJECTED') {
        throw createHttpError(403, 'Your registration request was rejected by the Society President.');
    }
    if (user.is_active === false) {
        throw createHttpError(403, 'Your account is inactive. Please contact your Society President.');
    }
    const resolvedFlatCode = user.requested_flat_number || (user.block_name && user.flat_num ? `${user.block_name}-${user.flat_num}` : user.flat_num || null);
    user.flatCode = resolvedFlatCode;
    user.approvalStatus = approvalStatus;
    const EXTERNAL_PROVIDER_ROLES = ['provider_external', 'maid_external', 'tutor_external'];
    const WORKER_CATEGORY_TO_ROLE = {
        PLUMBER: 'plumber',
        ELECTRICIAN: 'electrician',
        SECURITY: 'security',
        HOUSEKEEPING: 'housekeeping',
        OTHER: 'other',
    };
    const ROLE_TO_WORKER_CATEGORY = {
        plumber: 'PLUMBER',
        electrician: 'ELECTRICIAN',
        security: 'SECURITY',
        housekeeping: 'HOUSEKEEPING',
        other: 'OTHER',
    };
    let providerCategory = null;
    if (expectedProviderCategory && WORKER_CATEGORY_TO_ROLE[expectedProviderCategory]) {
        const expectedRole = WORKER_CATEGORY_TO_ROLE[expectedProviderCategory];
        if (user.role !== expectedRole) {
            const actualLabel = ROLE_TO_WORKER_CATEGORY[user.role]
                || (EXTERNAL_PROVIDER_ROLES.includes(user.role) ? 'MAID/TUTOR' : user.role.toUpperCase());
            throw createHttpError(403, `This account is registered as ${actualLabel}, not ${expectedProviderCategory}`);
        }
        providerCategory = expectedProviderCategory;
    }
    else if (!expectedProviderCategory && ROLE_TO_WORKER_CATEGORY[user.role]) {
        providerCategory = ROLE_TO_WORKER_CATEGORY[user.role];
    }
    else if (EXTERNAL_PROVIDER_ROLES.includes(user.role) || expectedProviderCategory) {
        if (expectedProviderCategory && !EXTERNAL_PROVIDER_ROLES.includes(user.role)) {
            throw createHttpError(403, 'This login is only for external Maid or Tutor accounts');
        }
        if (expectedProviderCategory === 'MAID' && user.role === 'tutor_external') {
            throw createHttpError(403, 'This account is registered as a TUTOR, not a MAID');
        }
        if (expectedProviderCategory === 'TUTOR' && user.role === 'maid_external') {
            throw createHttpError(403, 'This account is registered as a MAID, not a TUTOR');
        }
        const spRes = await (0, supabase_1.query)(`SELECT category, is_active, is_removed FROM service_providers WHERE user_id = $1 AND society_id = $2 AND COALESCE(is_removed, false) = false LIMIT 1`, [user.id, societyId]);
        const sp = spRes.rows[0];
        if (!sp || sp.is_active === false) {
            throw createHttpError(403, 'Provider account is inactive or removed');
        }
        const catUpper = String(sp.category || '').toUpperCase();
        providerCategory = user.role === 'tutor_external'
            ? 'TUTOR'
            : user.role === 'maid_external'
                ? 'MAID'
                : (catUpper.includes('TUTOR') || catUpper.includes('EDUCATION') ? 'TUTOR' : 'MAID');
        if (expectedProviderCategory && providerCategory !== expectedProviderCategory) {
            throw createHttpError(403, `This account is registered as a ${providerCategory}, not a ${expectedProviderCategory}`);
        }
    }
    const accessToken = signAccessToken({
        userId: user.id,
        role: user.role,
        societyId: user.society_id,
        serviceCategory: user.service_category || null,
    });
    const refreshToken = signRefreshToken({ userId: user.id });
    return {
        accessToken,
        refreshToken,
        mustChangePassword: user.must_change_password || false,
        role: user.role,
        providerCategory,
        user,
    };
}
async function getDemoAccounts(societyId) {
    const demoUsernames = ['suresh.kumar', 'ramesh.naidu', 'guard.gate1', 'supplier.fresh'];
    const [demoUsers, providers, presidentCheck] = await Promise.all([
        (0, supabase_1.query)(
            'SELECT username FROM users WHERE society_id = $1 AND is_active = TRUE AND username = ANY($2::text[])',
            [societyId, demoUsernames],
        ),
        (0, supabase_1.query)(
            `SELECT EXISTS (
               SELECT 1 FROM users
               WHERE society_id = $1 AND is_active = TRUE AND role IN ('provider_external', 'maid_external', 'tutor_external', 'plumber', 'electrician', 'security', 'housekeeping', 'other')
             ) AS available`,
            [societyId],
        ),
        (0, supabase_1.query)(
            `SELECT EXISTS (
               SELECT 1 FROM users
               WHERE society_id = $1 AND is_active = TRUE AND role = 'president'
             ) AS has_president`,
            [societyId],
        ),
    ]);
    return {
        usernames: demoUsers.rows.map((row) => row.username),
        hasServiceProviders: providers.rows[0]?.available === true,
        hasPresident: presidentCheck.rows[0]?.has_president === true,
    };
}
exports.getDemoAccounts = getDemoAccounts;
async function refreshAccessToken(refreshToken) {
    let payload;
    try {
        payload = jsonwebtoken_1.default.verify(refreshToken, getRefreshSecret());
    }
    catch {
        throw createHttpError(401, 'Invalid or expired refresh token');
    }
    const { rows } = await (0, supabase_1.query)('SELECT * FROM users WHERE id = $1 AND is_active = TRUE', [payload.userId]);
    const user = rows[0];
    if (!user) {
        throw createHttpError(401, 'Refresh token revoked or user not found');
    }
    const approvalStatus = String(user.approval_status || 'APPROVED').toUpperCase();
    if (approvalStatus === 'PENDING' || approvalStatus === 'REJECTED') {
        throw createHttpError(403, 'Account is not approved');
    }
    const accessToken = signAccessToken({
        userId: user.id,
        role: user.role,
        societyId: user.society_id,
        serviceCategory: user.service_category || null,
    });
    return { accessToken };
}
async function logout(userId) {
    console.info(`[SUPABASE AUTH] User ${userId} logged out`);
}
async function changePassword(userId, currentPassword, newPassword) {
    const { rows } = await (0, supabase_1.query)('SELECT * FROM users WHERE id = $1', [userId]);
    const user = rows[0];
    if (!user) {
        throw createHttpError(404, 'User not found');
    }
    const valid = await argon2_1.default.verify(user.password_hash, currentPassword);
    if (!valid) {
        throw createHttpError(400, 'Current password incorrect');
    }
    const newHash = await argon2_1.default.hash(newPassword);
    await (0, supabase_1.query)('UPDATE users SET password_hash = $1, must_change_password = FALSE WHERE id = $2', [
        newHash,
        userId,
    ]);
}
async function createAccount(input, societyId) {
    if (input.role === 'president') {
        const existingPresident = await findActivePresidentForSociety(societyId);
        if (existingPresident) {
            throw createHttpError(409, 'A president account already exists for this society. Only one president is allowed per society.');
        }
    }
    const generatedPassword = input.password || 'Initial@1234';
    const passwordHash = await argon2_1.default.hash(generatedPassword);
    const isActive = input.isActive !== undefined ? input.isActive : true;
    const { rows } = await (0, supabase_1.query)(`INSERT INTO users (username, email, password_hash, role, society_id, flat_id, full_name, phone, service_category, is_active, must_change_password)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE)
     RETURNING id, username, email, role, society_id, flat_id, full_name, phone, service_category, is_active, must_change_password, created_at;`, [
        input.username.toLowerCase().trim(),
        input.email?.toLowerCase().trim() || null,
        passwordHash,
        input.role,
        societyId,
        input.flatId || null,
        input.fullName?.trim() || null,
        input.phone?.trim() || null,
        input.serviceCategory || null,
        isActive,
    ]);
    return {
        user: rows[0],
        initialPassword: generatedPassword,
    };
}

function mapSecondaryMemberRow(row) {
    const flatNumber = row.requested_flat_number || (row.block_name && row.flat_num ? `${row.block_name}-${row.flat_num}` : row.flat_num || null);
    return {
        id: row.id,
        userId: row.id,
        fullName: row.full_name,
        username: row.username,
        phone: row.phone || null,
        role: row.role,
        primaryResidentId: row.primary_resident_id,
        societyId: row.society_id,
        flatId: row.flat_id || null,
        flatNumber,
        flatCode: flatNumber,
        isActive: Boolean(row.is_active),
        approvalStatus: row.approval_status || 'APPROVED',
        createdAt: row.created_at,
    };
}

async function createSecondaryMember(primaryResidentId, societyId, input) {
    await ensureResidentRegistrationSchema();
    await ensureSecondaryMemberSchema();
    const primaryRes = await (0, supabase_1.query)(`SELECT u.*, b.name AS block_name, f.number AS flat_num
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.id = $1 AND u.society_id = $2
       LIMIT 1`, [primaryResidentId, societyId]);
    const primary = primaryRes.rows[0];
    if (!primary || primary.role !== 'resident' || primary.is_active === false) {
        throw createHttpError(403, 'Only active primary residents can create secondary family member accounts');
    }
    const flatCode = normalizeFlatNumber(primary.requested_flat_number || (primary.block_name && primary.flat_num ? `${primary.block_name}-${primary.flat_num}` : primary.flat_num || ''));
    let flatId = primary.flat_id || null;
    if (!flatId && flatCode) {
        flatId = await resolveOrCreateFlatId(societyId, flatCode);
    }
    if (!flatId || !flatCode) {
        throw createHttpError(400, 'Primary resident account must be linked to a flat before adding family members');
    }
    const normalizedUsername = input.username.toLowerCase().trim();
    const usernameConflict = await (0, supabase_1.query)('SELECT id FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1', [normalizedUsername]);
    if (usernameConflict.rows.length > 0) {
        throw createHttpError(409, 'This username is already taken');
    }
    const passwordHash = await argon2_1.default.hash(input.password);
    const fullName = input.fullName.trim();
    const phone = input.phone ? input.phone.trim() || null : null;
    const insertRes = await (0, supabase_1.query)(`INSERT INTO users (
         username, full_name, phone, password_hash, role, society_id, flat_id,
         primary_resident_id, requested_flat_number, approval_status, must_change_password, is_active
       ) VALUES ($1, $2, $3, $4, 'secondary_member', $5, $6, $7, $8, 'APPROVED', FALSE, TRUE)
       RETURNING id, username, full_name, phone, role, society_id, flat_id, primary_resident_id, requested_flat_number, approval_status, is_active, created_at`, [normalizedUsername, fullName, phone, passwordHash, societyId, flatId, primaryResidentId, flatCode]);
    const created = mapSecondaryMemberRow(insertRes.rows[0]);
    try {
        const auditService = require('../audit/audit.service');
        auditService.log(primaryResidentId, societyId, 'SECONDARY_MEMBER_CREATED', created.id, 'User', {
            username: normalizedUsername,
            flatCode,
        });
    }
    catch {
    }
    return {
        message: `Secondary family member account created for ${fullName} (Flat ${flatCode})`,
        member: created,
    };
}

async function listSecondaryMembers(primaryResidentId, societyId) {
    await ensureSecondaryMemberSchema();
    const res = await (0, supabase_1.query)(`SELECT u.id, u.username, u.full_name, u.phone, u.role, u.society_id, u.flat_id,
              u.primary_resident_id, u.requested_flat_number, u.approval_status, u.is_active, u.created_at,
              b.name AS block_name, f.number AS flat_num
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.primary_resident_id = $1
         AND u.society_id = $2
         AND u.role = 'secondary_member'
       ORDER BY u.created_at DESC`, [primaryResidentId, societyId]);
    return {
        members: res.rows.map(mapSecondaryMemberRow),
    };
}

async function updateSecondaryMemberStatus(memberId, primaryResidentId, societyId, isActive) {
    await ensureSecondaryMemberSchema();
    if (!UUID_REGEX.test(String(memberId || ''))) {
        throw createHttpError(400, 'Invalid family member ID');
    }
    const res = await (0, supabase_1.query)(`UPDATE users
       SET is_active = $1
       WHERE id = $2 AND primary_resident_id = $3 AND society_id = $4 AND role = 'secondary_member'
       RETURNING id, username, full_name, phone, role, society_id, flat_id, primary_resident_id, requested_flat_number, approval_status, is_active, created_at`, [Boolean(isActive), memberId, primaryResidentId, societyId]);
    if (res.rows.length === 0) {
        throw createHttpError(404, 'Secondary family member not found');
    }
    return {
        message: isActive ? 'Family member account activated' : 'Family member account deactivated',
        member: mapSecondaryMemberRow(res.rows[0]),
    };
}

async function deleteSecondaryMember(memberId, primaryResidentId, societyId) {
    await ensureSecondaryMemberSchema();
    if (!UUID_REGEX.test(String(memberId || ''))) {
        throw createHttpError(400, 'Invalid family member ID');
    }
    const res = await (0, supabase_1.query)(`DELETE FROM users
       WHERE id = $1 AND primary_resident_id = $2 AND society_id = $3 AND role = 'secondary_member'
       RETURNING id`, [memberId, primaryResidentId, societyId]);
    if (res.rows.length === 0) {
        throw createHttpError(404, 'Secondary family member not found');
    }
    return {
        message: 'Secondary family member removed',
        memberId: res.rows[0].id,
    };
}
const pushTokenCache = new Map();
let pushTokenColumnEnsured = false;

async function ensurePushTokenColumn() {
    if (pushTokenColumnEnsured)
        return;
    try {
        await (0, supabase_1.query)('ALTER TABLE users ADD COLUMN IF NOT EXISTS push_token TEXT');
        pushTokenColumnEnsured = true;
    }
    catch {
    }
}

async function updateFcmToken(userId, fcmToken) {
    if (!userId || !fcmToken)
        return;
    pushTokenCache.set(userId.toString(), fcmToken);
    try {
        await ensurePushTokenColumn();
        await (0, supabase_1.query)('UPDATE users SET push_token = $1 WHERE id = $2', [fcmToken, userId]);
    }
    catch (err) {
        console.warn('[AUTH] Could not persist push token in DB, using memory cache:', err && err.message ? err.message : err);
    }
}

async function getUserPushToken(userId) {
    const uid = userId ? userId.toString() : '';
    if (pushTokenCache.has(uid))
        return pushTokenCache.get(uid);
    try {
        await ensurePushTokenColumn();
        const { rows } = await (0, supabase_1.query)('SELECT push_token FROM users WHERE id = $1', [uid]);
        const token = rows[0]?.push_token || null;
        if (token)
            pushTokenCache.set(uid, token);
        return token;
    }
    catch {
        return null;
    }
}

exports.getUserPushToken = getUserPushToken;
