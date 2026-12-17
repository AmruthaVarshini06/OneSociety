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
async function login(username, password, societyId, expectedProviderCategory) {
    const { rows } = await (0, supabase_1.query)(
        'SELECT * FROM users WHERE LOWER(username) = LOWER($1) AND is_active = TRUE AND society_id = $2',
        [username.trim(), societyId],
    );
    const user = rows[0];
    if (!user) {
        throw createHttpError(401, 'Invalid credentials');
    }
    const passwordValid = await argon2_1.default.verify(user.password_hash, password);
    if (!passwordValid) {
        throw createHttpError(401, 'Invalid credentials');
    }
    let providerCategory = null;
    if (user.role === 'provider_external' || expectedProviderCategory) {
        if (expectedProviderCategory && user.role !== 'provider_external') {
            throw createHttpError(403, 'This login is only for external Maid or Tutor accounts');
        }
        const spRes = await (0, supabase_1.query)(`SELECT category, is_active, is_removed FROM service_providers WHERE user_id = $1 AND society_id = $2 AND COALESCE(is_removed, false) = false LIMIT 1`, [user.id, societyId]);
        const sp = spRes.rows[0];
        if (!sp || sp.is_active === false) {
            throw createHttpError(403, 'Provider account is inactive or removed');
        }
        const catUpper = String(sp.category || '').toUpperCase();
        providerCategory = catUpper.includes('TUTOR') || catUpper.includes('EDUCATION') ? 'TUTOR' : 'MAID';
        if (expectedProviderCategory && providerCategory !== expectedProviderCategory) {
            throw createHttpError(403, `This account is registered as a ${providerCategory}, not a ${expectedProviderCategory}`);
        }
    }
    const accessToken = signAccessToken({
        userId: user.id,
        role: user.role,
        societyId: user.society_id,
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
    const [demoUsers, providers] = await Promise.all([
        (0, supabase_1.query)(
            'SELECT username FROM users WHERE society_id = $1 AND is_active = TRUE AND username = ANY($2::text[])',
            [societyId, demoUsernames],
        ),
        (0, supabase_1.query)(
            `SELECT EXISTS (
               SELECT 1 FROM users
               WHERE society_id = $1 AND is_active = TRUE AND role = 'provider_external'
             ) AS available`,
            [societyId],
        ),
    ]);
    return {
        usernames: demoUsers.rows.map((row) => row.username),
        hasServiceProviders: providers.rows[0]?.available === true,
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
    const accessToken = signAccessToken({
        userId: user.id,
        role: user.role,
        societyId: user.society_id,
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
    const { rows } = await (0, supabase_1.query)(`INSERT INTO users (username, email, password_hash, role, society_id, flat_id, must_change_password)
     VALUES ($1, $2, $3, $4, $5, $6, TRUE)
     RETURNING id, username, email, role, society_id, flat_id, must_change_password, created_at;`, [
        input.username.toLowerCase().trim(),
        input.email?.toLowerCase().trim() || null,
        passwordHash,
        input.role,
        societyId,
        input.flatId || null,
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
