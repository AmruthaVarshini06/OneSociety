"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = login;
exports.refreshAccessToken = refreshAccessToken;
exports.logout = logout;
exports.changePassword = changePassword;
exports.createAccount = createAccount;
exports.updateFcmToken = updateFcmToken;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const argon2_1 = __importDefault(require("argon2"));
const supabase_1 = require("../../config/supabase");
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
async function login(username, password, societyId) {
    let sql = 'SELECT * FROM users WHERE LOWER(username) = LOWER($1) AND is_active = TRUE';
    const params = [username.trim()];
    if (societyId) {
        sql += ' AND society_id = $2';
        params.push(societyId);
    }
    const { rows } = await (0, supabase_1.query)(sql, params);
    const user = rows[0];
    if (!user) {
        throw createHttpError(401, 'Invalid credentials');
    }
    const passwordValid = await argon2_1.default.verify(user.password_hash, password);
    if (!passwordValid) {
        throw createHttpError(401, 'Invalid credentials');
    }
<<<<<<< Updated upstream
=======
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
>>>>>>> Stashed changes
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
        user,
    };
}
<<<<<<< Updated upstream
=======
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
>>>>>>> Stashed changes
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
