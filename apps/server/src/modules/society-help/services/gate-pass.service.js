"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GateVerificationError = exports.GuardPassCreationForbiddenError = void 0;
exports.getOrCreateFamilyPass = getOrCreateFamilyPass;
exports.getOrCreatePresidentPass = getOrCreatePresidentPass;
exports.getOrCreateProviderPass = getOrCreateProviderPass;
exports.generateResidentEntryQr = generateResidentEntryQr;
exports.createVisitorPass = createVisitorPass;
exports.revokePass = revokePass;
exports.scanPassByGuard = scanPassByGuard;
exports.confirmPassScan = confirmPassScan;
exports.getGateScanLogs = getGateScanLogs;
exports.getLiveGateDashboard = getLiveGateDashboard;
const crypto_1 = __importDefault(require("crypto"));
const supabase_1 = require("../../../config/supabase");
const audit_service_1 = require("../../../shared/audit/audit.service");

const RESIDENT_QR_PREFIX = 'RQR1.';
const VISITOR_QR_PREFIX = 'VQR1.';
const DEFAULT_RESIDENT_QR_TTL_SECONDS = 300;
const MAX_RESIDENT_QR_TTL_SECONDS = 900;
let visitorQrSchemaEnsured = false;

async function ensureVisitorQrPassSchema() {
    if (visitorQrSchemaEnsured)
        return;
    try {
        await (0, supabase_1.query)(`ALTER TABLE qr_passes ADD COLUMN IF NOT EXISTS created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL`);
        await (0, supabase_1.query)(`ALTER TABLE qr_passes ADD COLUMN IF NOT EXISTS visit_date DATE`);
        await (0, supabase_1.query)(`ALTER TABLE qr_passes ADD COLUMN IF NOT EXISTS entry_time_start VARCHAR(20)`);
        await (0, supabase_1.query)(`ALTER TABLE qr_passes ADD COLUMN IF NOT EXISTS exit_time_end VARCHAR(20)`);
        await (0, supabase_1.query)(`ALTER TABLE qr_passes ADD COLUMN IF NOT EXISTS single_use BOOLEAN DEFAULT TRUE`);
        await (0, supabase_1.query)(`ALTER TABLE qr_passes ADD COLUMN IF NOT EXISTS qr_signature TEXT`);
        visitorQrSchemaEnsured = true;
    }
    catch {
    }
}

function computeVisitorPassSignature(passCode, societyId, flatCode, validFromIso, validUntilIso) {
    return computeHmacSignature(
        toBase64Url(JSON.stringify({
            v: 1,
            typ: 'VQR',
            code: String(passCode),
            sid: String(societyId),
            flat: String(flatCode || ''),
            vf: validFromIso ? new Date(validFromIso).toISOString() : '',
            vu: validUntilIso ? new Date(validUntilIso).toISOString() : '',
        }))
    );
}

function buildVisitorQrPayload(passCode, societyId, flatCode, validFromIso, validUntilIso) {
    const encoded = toBase64Url(JSON.stringify({
        v: 1,
        typ: 'VQR',
        code: String(passCode),
        sid: String(societyId),
        flat: String(flatCode || ''),
        vf: validFromIso ? new Date(validFromIso).toISOString() : '',
        vu: validUntilIso ? new Date(validUntilIso).toISOString() : '',
    }));
    const sig = computeHmacSignature(encoded);
    return `${VISITOR_QR_PREFIX}${encoded}.${sig}`;
}

function parseSignedVisitorToken(token) {
    if (typeof token !== 'string' || !token.startsWith(VISITOR_QR_PREFIX))
        return null;
    const body = token.slice(VISITOR_QR_PREFIX.length);
    const parts = body.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return { ok: false, reason: 'Malformed visitor QR token structure.' };
    }
    const [encodedPayload, providedSig] = parts;
    const expectedSig = computeHmacSignature(encodedPayload);
    if (!constantTimeEqualStrings(providedSig, expectedSig)) {
        return { ok: false, reason: 'Visitor QR signature verification failed.' };
    }
    try {
        const claims = JSON.parse(fromBase64Url(encodedPayload));
        if (!claims || claims.v !== 1 || claims.typ !== 'VQR' || !claims.code || !claims.sid) {
            return { ok: false, reason: 'Invalid visitor QR claims.' };
        }
        return { ok: true, claims };
    }
    catch {
        return { ok: false, reason: 'Corrupted visitor QR payload.' };
    }
}

class GuardPassCreationForbiddenError extends Error {
    constructor(message = 'Security guards are not allowed to create visitor passes. Only residents can issue passes.') {
        super(message);
        this.name = 'GuardPassCreationForbiddenError';
    }
}
exports.GuardPassCreationForbiddenError = GuardPassCreationForbiddenError;

class GateVerificationError extends Error {
    constructor(message, { statusCode = 400, verificationStatus = 'INVALID', pass = null, resident = null, alertLogged = false } = {}) {
        super(message);
        this.name = 'GateVerificationError';
        this.statusCode = statusCode;
        this.verificationStatus = verificationStatus;
        this.pass = pass;
        this.resident = resident;
        this.alertLogged = alertLogged;
    }
}
exports.GateVerificationError = GateVerificationError;

function getQrSigningSecret() {
    return process.env.QR_SIGNING_SECRET || process.env.JWT_ACCESS_SECRET || 'dev_qr_signing_secret_onesociety_2026';
}

function toBase64Url(input) {
    return Buffer.from(input).toString('base64url');
}

function fromBase64Url(input) {
    return Buffer.from(String(input), 'base64url').toString('utf8');
}

function computeHmacSignature(encodedPayload) {
    return crypto_1.default
        .createHmac('sha256', getQrSigningSecret())
        .update(encodedPayload)
        .digest('base64url');
}

function constantTimeEqualStrings(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string')
        return false;
    const digestA = crypto_1.default.createHash('sha256').update(a).digest();
    const digestB = crypto_1.default.createHash('sha256').update(b).digest();
    return a.length === b.length && crypto_1.default.timingSafeEqual(digestA, digestB);
}

function unwrapQrInput(rawInput) {
    let trimmed = String(rawInput || '').trim();
    if (!trimmed)
        return '';
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
            const parsed = JSON.parse(trimmed);
            const candidate = parsed?.qrPayload || parsed?.token || parsed?.passCode || parsed?.code;
            if (typeof candidate === 'string' && candidate.trim()) {
                return candidate.trim();
            }
        }
        catch {
            return trimmed;
        }
    }
    return trimmed;
}

function parseSignedResidentToken(token) {
    if (typeof token !== 'string' || !token)
        return null;
    if (token.startsWith(RESIDENT_QR_PREFIX)) {
        const body = token.slice(RESIDENT_QR_PREFIX.length);
        const parts = body.split('.');
        if (parts.length !== 2 || !parts[0] || !parts[1]) {
            return { ok: false, status: 'TAMPERED', reason: 'Malformed resident QR payload structure.' };
        }
        const [encodedPayload, providedSig] = parts;
        const expectedSig = computeHmacSignature(encodedPayload);
        if (!constantTimeEqualStrings(providedSig, expectedSig)) {
            return { ok: false, status: 'TAMPERED', reason: 'QR signature verification failed.' };
        }
        try {
            const claims = JSON.parse(fromBase64Url(encodedPayload));
            if (!claims || claims.v !== 1 || claims.typ !== 'RQR' || !claims.jti || !claims.sub || !claims.sid || !claims.exp || !claims.iat) {
                return { ok: false, status: 'TAMPERED', reason: 'Invalid resident QR claims.' };
            }
            return { ok: true, claims };
        }
        catch {
            return { ok: false, status: 'TAMPERED', reason: 'Corrupted resident QR payload.' };
        }
    }
    if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(token) && token.includes('.')) {
        return { ok: false, status: 'TAMPERED', reason: 'Unrecognized or tampered QR token signature.' };
    }
    return null;
}

async function resolveGuardName(guardUserId) {
    if (!guardUserId)
        return 'Security Guard';
    try {
        const guardRes = await (0, supabase_1.query)('SELECT username, full_name FROM users WHERE id = $1', [guardUserId]);
        const guard = guardRes.rows[0];
        return guard?.full_name || guard?.username || 'Security Guard';
    }
    catch {
        return 'Security Guard';
    }
}

async function recordGateScanAlert(societyId, guardUserId, { passId = null, passCode = 'UNKNOWN', passType = 'UNKNOWN', direction = 'DENIED_INVALID', flatCode = null, label = 'Invalid QR Scan' }) {
    if (!societyId)
        return false;
    try {
        const guardName = await resolveGuardName(guardUserId);
        const safeCode = String(passCode || 'UNKNOWN').slice(0, 96);
        const safeDir = String(direction || 'DENIED_INVALID').slice(0, 20);
        const safeType = String(passType || 'UNKNOWN').slice(0, 50);
        const safeOwner = String(label || 'Unknown Entry').slice(0, 250);
        await (0, supabase_1.query)(`INSERT INTO gate_events (
        society_id, pass_id, pass_code, pass_type, direction, count, guard_name, flat_code, owner_name, scanned_at
      ) VALUES ($1, $2, $3, $4, $5, 0, $6, $7, $8, NOW())`, [societyId, passId, safeCode, safeType, safeDir, guardName, flatCode, safeOwner]);
        (0, audit_service_1.log)(guardUserId, societyId, safeDir, passId || safeCode, 'GateScan', { passCode: safeCode, passType: safeType });
        return true;
    }
    catch {
        return false;
    }
}

function mapGateEvent(row) {
    if (!row)
        return {};
    const direction = row.direction || 'ENTRY';
    const isDenied = direction.startsWith('DENIED_');
    return {
        _id: row.id,
        id: row.id,
        societyId: row.society_id,
        passId: row.pass_id,
        passCode: row.pass_code,
        passType: row.pass_type,
        direction,
        count: row.count ?? 0,
        guardName: row.guard_name,
        flatCode: row.flat_code,
        visitorOrOwnerName: row.owner_name,
        ownerName: row.owner_name,
        scannedAt: row.scanned_at,
        isDenied,
        denialReason: isDenied ? direction.replace(/^DENIED_/, '') : null,
    };
}

async function generatePassCode(societyId) {
    const countRes = await (0, supabase_1.query)('SELECT COUNT(*) as count FROM qr_passes WHERE society_id = $1', [societyId]);
    const count = parseInt(countRes.rows[0].count, 10);
    const randomSuffix = crypto_1.default.randomBytes(2).toString('hex').toUpperCase();
    return `PASS-${String(count + 1).padStart(4, '0')}-${randomSuffix}`;
}

function mapPass(row) {
    if (!row)
        return {};
    return {
        _id: row.id,
        id: row.id,
        societyId: row.society_id,
        passType: row.pass_type,
        passCode: row.pass_code,
        ownerName: row.owner_name,
        flatCode: row.flat_code,
        visitorName: row.visitor_name,
        visitorPhone: row.visitor_phone,
        purpose: row.purpose,
        expectedPeople: row.expected_people,
        peopleCurrentlyInside: row.people_currently_inside,
        peopleEnteredTotal: row.people_entered_total,
        peopleExitedTotal: row.people_exited_total,
        validFrom: row.valid_from,
        validUntil: row.valid_until,
        status: row.status,
        serviceCategory: row.service_category,
        createdByUserId: row.created_by_user_id || null,
        visitDate: row.visit_date || null,
        entryTimeStart: row.entry_time_start || null,
        exitTimeEnd: row.exit_time_end || null,
        singleUse: row.single_use !== undefined && row.single_use !== null ? Boolean(row.single_use) : true,
        qrPayload: row.pass_type === 'VISITOR'
            ? buildVisitorQrPayload(row.pass_code, row.society_id, row.flat_code, row.valid_from, row.valid_until)
            : row.pass_code,
        createdAt: row.created_at,
    };
}

async function generateResidentEntryQr(societyId, residentUserId, options = {}) {
    if (!societyId || !residentUserId) {
        throw new GateVerificationError('Society and resident identity are required.', {
            statusCode: 400,
            verificationStatus: 'INVALID',
        });
    }
    const uRes = await (0, supabase_1.query)(`SELECT u.*, COALESCE(f.flat_number, f.number) as flat_number, b.name as block_name
     FROM users u
     LEFT JOIN flats f ON u.flat_id = f.id
     LEFT JOIN blocks b ON f.block_id = b.id
     WHERE u.id = $1`, [residentUserId]);
    const dbUser = uRes.rows[0];
    if (!dbUser || dbUser.is_active === false || dbUser.society_id !== societyId) {
        throw new GateVerificationError('Active resident account not found in this society.', {
            statusCode: 404,
            verificationStatus: 'UNKNOWN',
        });
    }
    if (!dbUser.flat_id && dbUser.role !== 'president') {
        throw new GateVerificationError('Resident is not linked to a flat.', {
            statusCode: 400,
            verificationStatus: 'INVALID',
        });
    }
    const rawTtl = Number(options.ttlSeconds ?? DEFAULT_RESIDENT_QR_TTL_SECONDS);
    const ttlSeconds = Number.isFinite(rawTtl) && rawTtl > 0
        ? Math.min(Math.floor(rawTtl), MAX_RESIDENT_QR_TTL_SECONDS)
        : DEFAULT_RESIDENT_QR_TTL_SECONDS;
    const nowMs = Date.now();
    const iat = Math.floor(nowMs / 1000);
    const exp = iat + ttlSeconds;
    const issuedAt = new Date(iat * 1000).toISOString();
    const expiresAt = new Date(exp * 1000).toISOString();
    const jti = crypto_1.default.randomBytes(16).toString('hex');
    const passCode = `RQR-${jti}`;
    const flatCode = dbUser.flat_number
        ? `${dbUser.block_name ? `${dbUser.block_name}-` : ''}${dbUser.flat_number}`
        : 'Society';
    const ownerName = dbUser.full_name || dbUser.username || 'Resident';

    await (0, supabase_1.query)(`INSERT INTO qr_passes (
      society_id, pass_type, pass_code, owner_name, flat_code, purpose,
      expected_people, valid_from, valid_until, status
    ) VALUES ($1, 'RESIDENT_QR', $2, $3, $4, $5, 1, $6, $7, 'ACTIVE')
    RETURNING *`, [societyId, passCode, ownerName, flatCode, `RESIDENT_USER:${residentUserId}`, issuedAt, expiresAt]);

    const encodedPayload = toBase64Url(JSON.stringify({
        v: 1,
        typ: 'RQR',
        jti,
        sub: String(residentUserId),
        sid: String(societyId),
        iat,
        exp,
    }));
    const sig = computeHmacSignature(encodedPayload);
    const token = `${RESIDENT_QR_PREFIX}${encodedPayload}.${sig}`;

    (0, audit_service_1.log)(residentUserId, societyId, 'RESIDENT_QR_GENERATED', passCode, 'QrPass', {
        flatCode,
        ttlSeconds,
    });

    return {
        token,
        qrPayload: token,
        tokenId: jti,
        passCode,
        passType: 'RESIDENT_QR',
        residentId: String(residentUserId),
        flatCode,
        issuedAt,
        expiresAt,
        ttlSeconds,
        singleUse: true,
    };
}

async function getOrCreateFamilyPass(societyId, residentUserId, flatId, flatCode, ownerName) {
    let existingPass;
    const existing = await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE society_id = $1 AND flat_code = $2 AND pass_type = 'FAMILY' AND status = 'ACTIVE' LIMIT 1`, [societyId, flatCode]);
    if (existing.rows.length > 0) {
        existingPass = mapPass(existing.rows[0]);
    }
    else {
        const passCode = await generatePassCode(societyId);
        const res = await (0, supabase_1.query)(`INSERT INTO qr_passes (
      society_id, pass_type, pass_code, owner_name, flat_code,
      valid_from, valid_until, status, expected_people
    ) VALUES ($1, 'FAMILY', $2, $3, $4, '2026-01-01', '2030-12-31', 'ACTIVE', 6)
    RETURNING *`, [societyId, passCode, `${ownerName} Family`, flatCode]);
        existingPass = mapPass(res.rows[0]);
    }
    if (residentUserId) {
        try {
            const dynamicQr = await generateResidentEntryQr(societyId, residentUserId);
            return {
                ...existingPass,
                residentQrToken: dynamicQr.token,
                residentQrExpiresAt: dynamicQr.expiresAt,
                residentQrTtlSeconds: dynamicQr.ttlSeconds,
                singleUse: true,
            };
        }
        catch {
            return existingPass;
        }
    }
    return existingPass;
}

async function getOrCreatePresidentPass(societyId, presidentUserId, ownerName) {
    const existing = await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE society_id = $1 AND pass_type = 'PRESIDENT' AND status = 'ACTIVE' LIMIT 1`, [societyId]);
    if (existing.rows.length > 0) {
        return mapPass(existing.rows[0]);
    }
    const passCode = await generatePassCode(societyId);
    const res = await (0, supabase_1.query)(`INSERT INTO qr_passes (
      society_id, pass_type, pass_code, owner_name,
      valid_from, valid_until, status, expected_people
    ) VALUES ($1, 'PRESIDENT', $2, $3, '2026-01-01', '2030-12-31', 'ACTIVE', 1)
    RETURNING *`, [societyId, passCode, `${ownerName} (President)`]);
    return mapPass(res.rows[0]);
}

async function getOrCreateProviderPass(societyId, providerUserId) {
    const profileRes = await (0, supabase_1.query)('SELECT * FROM service_providers WHERE user_id = $1 LIMIT 1', [providerUserId]);
    const profile = profileRes.rows[0];
    const ownerName = profile?.name || 'Service Provider';
    const category = profile?.category || 'Service Provider';
    const existing = await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE society_id = $1 AND owner_name = $2 AND pass_type = 'SERVICE_PROVIDER' AND status = 'ACTIVE' LIMIT 1`, [societyId, ownerName]);
    if (existing.rows.length > 0) {
        return mapPass(existing.rows[0]);
    }
    const passCode = await generatePassCode(societyId);
    const res = await (0, supabase_1.query)(`INSERT INTO qr_passes (
      society_id, pass_type, pass_code, owner_name, service_category,
      valid_from, valid_until, status, expected_people
    ) VALUES ($1, 'SERVICE_PROVIDER', $2, $3, $4, '2026-01-01', '2030-12-31', 'ACTIVE', 1)
    RETURNING *`, [societyId, passCode, ownerName, category]);
    return mapPass(res.rows[0]);
}

async function createVisitorPass(societyId, requesterUser, flatCode, dto) {
    if (requesterUser.role === 'guard') {
        throw new GuardPassCreationForbiddenError();
    }
    await ensureVisitorQrPassSchema();
    const passCode = await generatePassCode(societyId);
    const userRes = await (0, supabase_1.query)('SELECT username, full_name FROM users WHERE id = $1', [requesterUser.userId]);
    const resident = userRes.rows[0];
    const ownerName = resident?.full_name || resident?.username || 'Resident';

    let validFromDate;
    let validUntilDate;
    if (dto.visitDate && dto.entryTime && dto.exitTime) {
        const cleanDate = String(dto.visitDate).trim();
        const cleanStart = String(dto.entryTime).trim();
        const cleanEnd = String(dto.exitTime).trim();
        const tzOffset = process.env.APP_TIMEZONE_OFFSET || '+05:30';
        const parseWithTz = (dateStr, timeStr) => {
            const hhmm = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
            const hasOffset = /[+-]\d{2}:\d{2}|Z$/i.test(hhmm);
            return new Date(`${dateStr}T${hhmm}${hasOffset ? '' : tzOffset}`);
        };
        validFromDate = dto.validFrom ? new Date(dto.validFrom) : parseWithTz(cleanDate, cleanStart);
        validUntilDate = dto.validUntil ? new Date(dto.validUntil) : parseWithTz(cleanDate, cleanEnd);
    }
    else {
        validFromDate = dto.validFrom ? new Date(dto.validFrom) : new Date();
        validUntilDate = dto.validUntil ? new Date(dto.validUntil) : new Date(Date.now() + 24 * 60 * 60 * 1000);
    }
    if (Number.isNaN(validFromDate.getTime()) || Number.isNaN(validUntilDate.getTime())) {
        const err = new Error('Invalid visit date or time window.');
        err.statusCode = 400;
        throw err;
    }
    if (validUntilDate.getTime() <= validFromDate.getTime()) {
        const err = new Error('Permitted exit time must be later than entry time.');
        err.statusCode = 400;
        throw err;
    }
    if (validUntilDate.getTime() <= Date.now()) {
        const err = new Error('Selected visit window has already passed.');
        err.statusCode = 400;
        throw err;
    }

    const validFromIso = validFromDate.toISOString();
    const validUntilIso = validUntilDate.toISOString();
    const singleUse = dto.singleUse !== undefined ? Boolean(dto.singleUse) : true;
    const qrSignature = computeVisitorPassSignature(passCode, societyId, flatCode, validFromIso, validUntilIso);
    const visitDate = dto.visitDate ? String(dto.visitDate).trim() : validFromIso.slice(0, 10);
    const entryTimeStart = dto.entryTime ? String(dto.entryTime).trim() : null;
    const exitTimeEnd = dto.exitTime ? String(dto.exitTime).trim() : null;

    const res = await (0, supabase_1.query)(`INSERT INTO qr_passes (
      society_id, pass_type, pass_code, owner_name, flat_code,
      visitor_name, visitor_phone, purpose, expected_people,
      valid_from, valid_until, status,
      created_by_user_id, visit_date, entry_time_start, exit_time_end, single_use, qr_signature
    ) VALUES ($1, 'VISITOR', $2, $3, $4, $5, $6, $7, $8, $9, $10, 'ACTIVE', $11, $12, $13, $14, $15, $16)
    RETURNING *`, [
        societyId,
        passCode,
        ownerName,
        flatCode,
        dto.visitorName,
        dto.visitorPhone || null,
        dto.purpose,
        dto.expectedPeople || 1,
        validFromIso,
        validUntilIso,
        requesterUser.userId,
        visitDate,
        entryTimeStart,
        exitTimeEnd,
        singleUse,
        qrSignature,
    ]);
    const pass = mapPass(res.rows[0]);
    (0, audit_service_1.log)(requesterUser.userId, societyId, 'VISITOR_PASS_CREATED', pass._id, 'QrPass', {
        passCode,
        visitorName: dto.visitorName,
        flatCode,
        visitDate,
        entryTimeStart,
        exitTimeEnd,
        singleUse,
    });
    return pass;
}

async function revokePass(passId, userId, societyId, reason) {
    const res = await (0, supabase_1.query)(`UPDATE qr_passes SET status = 'REVOKED' WHERE id = $1 AND society_id = $2 RETURNING *`, [passId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Pass not found');
    const pass = mapPass(res.rows[0]);
    (0, audit_service_1.log)(userId, societyId, 'PASS_REVOKED', pass._id, 'QrPass', { passCode: pass.passCode, reason });
    return pass;
}

async function verifySignedResidentQr(parsedToken, guardUserId, societyId, rawToken) {
    if (!parsedToken.ok) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passCode: rawToken.slice(0, 36),
            passType: 'RESIDENT_QR',
            direction: 'DENIED_TAMPERED',
            label: 'Tampered QR Code',
        });
        throw new GateVerificationError(parsedToken.reason || 'Tampered or invalid QR signature. Entry denied.', {
            statusCode: 400,
            verificationStatus: 'TAMPERED',
            alertLogged,
        });
    }
    const { claims } = parsedToken;
    const expectedPassCode = `RQR-${claims.jti}`;
    if (String(claims.sid) !== String(societyId)) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passCode: expectedPassCode,
            passType: 'RESIDENT_QR',
            direction: 'DENIED_UNKNOWN',
            label: 'Unknown Society QR',
        });
        throw new GateVerificationError('Unknown entry: QR code does not belong to this society.', {
            statusCode: 404,
            verificationStatus: 'UNKNOWN',
            alertLogged,
        });
    }
    const passRes = await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE pass_code = $1 AND society_id = $2 LIMIT 1`, [expectedPassCode, societyId]);
    if (passRes.rows.length === 0) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passCode: expectedPassCode,
            passType: 'RESIDENT_QR',
            direction: 'DENIED_UNKNOWN',
            label: 'Unknown Resident QR',
        });
        throw new GateVerificationError('Unknown entry: Resident QR pass not found in society records.', {
            statusCode: 404,
            verificationStatus: 'UNKNOWN',
            alertLogged,
        });
    }
    const pass = mapPass(passRes.rows[0]);
    if (pass.status === 'REVOKED') {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passId: pass.id,
            passCode: pass.passCode,
            passType: pass.passType,
            direction: 'DENIED_REVOKED',
            flatCode: pass.flatCode,
            label: pass.ownerName,
        });
        throw new GateVerificationError('This resident QR pass was revoked. Entry denied.', {
            statusCode: 403,
            verificationStatus: 'REVOKED',
            pass,
            alertLogged,
        });
    }
    if (pass.status === 'USED') {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passId: pass.id,
            passCode: pass.passCode,
            passType: pass.passType,
            direction: 'DENIED_REUSED',
            flatCode: pass.flatCode,
            label: pass.ownerName,
        });
        throw new GateVerificationError('This resident QR code has already been used and cannot be reused.', {
            statusCode: 409,
            verificationStatus: 'REUSED',
            pass,
            alertLogged,
        });
    }
    const now = Date.now();
    const isClaimExpired = Number(claims.exp) * 1000 < now;
    const isRowExpired = pass.validUntil ? new Date(pass.validUntil).getTime() < now : false;
    if (pass.status === 'EXPIRED' || isClaimExpired || isRowExpired) {
        if (pass.status === 'ACTIVE') {
            await (0, supabase_1.query)(`UPDATE qr_passes SET status = 'EXPIRED' WHERE id = $1 AND status = 'ACTIVE'`, [pass.id]).catch(() => undefined);
            pass.status = 'EXPIRED';
        }
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passId: pass.id,
            passCode: pass.passCode,
            passType: pass.passType,
            direction: 'DENIED_EXPIRED',
            flatCode: pass.flatCode,
            label: pass.ownerName,
        });
        throw new GateVerificationError('This resident QR code has expired. Ask the resident to generate a fresh code.', {
            statusCode: 401,
            verificationStatus: 'EXPIRED',
            pass,
            alertLogged,
        });
    }
    const residentRes = await (0, supabase_1.query)(`SELECT u.*, COALESCE(f.flat_number, f.number) as flat_number, b.name as block_name
     FROM users u
     LEFT JOIN flats f ON u.flat_id = f.id
     LEFT JOIN blocks b ON f.block_id = b.id
     WHERE u.id = $1 AND u.society_id = $2`, [claims.sub, societyId]);
    const residentRow = residentRes.rows[0];
    if (!residentRow || residentRow.is_active === false) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passId: pass.id,
            passCode: pass.passCode,
            passType: pass.passType,
            direction: 'DENIED_UNKNOWN',
            flatCode: pass.flatCode,
            label: 'Inactive or Unknown Resident',
        });
        throw new GateVerificationError('Unknown resident or deactivated account. Entry denied.', {
            statusCode: 404,
            verificationStatus: 'UNKNOWN',
            pass,
            alertLogged,
        });
    }
    const resolvedFlatCode = residentRow.flat_number
        ? `${residentRow.block_name ? `${residentRow.block_name}-` : ''}${residentRow.flat_number}`
        : pass.flatCode;
    return {
        valid: true,
        verificationStatus: 'VALID',
        isSingleUse: true,
        isExpired: false,
        isRevoked: false,
        isReused: false,
        isNobodyAtHome: false,
        isProviderWarning: false,
        resident: {
            id: residentRow.id,
            name: residentRow.full_name || residentRow.username || pass.ownerName,
            role: residentRow.role,
            flatCode: resolvedFlatCode,
            blockName: residentRow.block_name || null,
            flatNumber: residentRow.flat_number || null,
            isActive: true,
        },
        pass: {
            ...pass,
            ownerName: residentRow.full_name || residentRow.username || pass.ownerName,
            flatCode: resolvedFlatCode,
        },
        suggestedDirection: 'ENTRY',
    };
}

async function scanPassByGuard(rawInput, guardUserId, societyId) {
    const cleanInput = unwrapQrInput(rawInput);
    if (!cleanInput) {
        throw new GateVerificationError('QR pass code or token is required.', {
            statusCode: 400,
            verificationStatus: 'INVALID',
        });
    }
    const signedToken = parseSignedResidentToken(cleanInput);
    if (signedToken) {
        return verifySignedResidentQr(signedToken, guardUserId, societyId, cleanInput);
    }

    let lookupCode = cleanInput;
    const signedVisitorToken = parseSignedVisitorToken(cleanInput);
    if (signedVisitorToken) {
        if (!signedVisitorToken.ok) {
            const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
                passCode: cleanInput.slice(0, 36),
                passType: 'VISITOR',
                direction: 'DENIED_TAMPERED',
                label: 'Tampered Visitor QR',
            });
            throw new GateVerificationError(signedVisitorToken.reason || 'Tampered visitor QR code. Entry denied.', {
                statusCode: 400,
                verificationStatus: 'TAMPERED',
                alertLogged,
            });
        }
        if (String(signedVisitorToken.claims.sid) !== String(societyId)) {
            const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
                passCode: signedVisitorToken.claims.code,
                passType: 'VISITOR',
                direction: 'DENIED_UNKNOWN',
                label: 'Foreign Society Visitor QR',
            });
            throw new GateVerificationError('Visitor QR pass does not belong to this society.', {
                statusCode: 404,
                verificationStatus: 'UNKNOWN',
                alertLogged,
            });
        }
        lookupCode = signedVisitorToken.claims.code;
    }

    const res = await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE UPPER(pass_code) = UPPER($1) AND society_id = $2 LIMIT 1`, [lookupCode, societyId]);
    if (res.rows.length === 0) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passCode: lookupCode.slice(0, 48),
            passType: 'UNKNOWN',
            direction: 'DENIED_UNKNOWN',
            label: 'Unknown Pass Code',
        });
        throw new GateVerificationError('Unknown entry: QR pass code not found in society records.', {
            statusCode: 404,
            verificationStatus: 'UNKNOWN',
            alertLogged,
        });
    }
    const rawRow = res.rows[0];
    const pass = mapPass(rawRow);
    if (pass.passType === 'VISITOR' && rawRow.qr_signature) {
        const expectedSig = computeVisitorPassSignature(rawRow.pass_code, rawRow.society_id, rawRow.flat_code, rawRow.valid_from, rawRow.valid_until);
        if (!constantTimeEqualStrings(rawRow.qr_signature, expectedSig)) {
            const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
                passId: pass.id,
                passCode: pass.passCode,
                passType: pass.passType,
                direction: 'DENIED_TAMPERED',
                flatCode: pass.flatCode,
                label: pass.visitorName || pass.ownerName,
            });
            throw new GateVerificationError('QR pass authenticity check failed. Entry denied.', {
                statusCode: 400,
                verificationStatus: 'TAMPERED',
                pass,
                alertLogged,
            });
        }
    }

    const now = new Date();
    const isNotYetValid = pass.validFrom && new Date(pass.validFrom) > now;
    const isExpired = (pass.validUntil && new Date(pass.validUntil) < now) || pass.status === 'EXPIRED';
    const isRevoked = pass.status === 'REVOKED';
    if (isRevoked) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passId: pass.id,
            passCode: pass.passCode,
            passType: pass.passType,
            direction: 'DENIED_REVOKED',
            flatCode: pass.flatCode,
            label: pass.visitorName || pass.ownerName,
        });
        throw new GateVerificationError('This pass was REVOKED. Entry denied.', {
            statusCode: 403,
            verificationStatus: 'REVOKED',
            pass,
            alertLogged,
        });
    }
    if (pass.status === 'USED' && (!pass.peopleCurrentlyInside || pass.peopleCurrentlyInside <= 0)) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passId: pass.id,
            passCode: pass.passCode,
            passType: pass.passType,
            direction: 'DENIED_REUSED',
            flatCode: pass.flatCode,
            label: pass.visitorName || pass.ownerName,
        });
        throw new GateVerificationError('This QR pass has already been used and cannot be reused.', {
            statusCode: 409,
            verificationStatus: 'REUSED',
            pass,
            alertLogged,
        });
    }
    if (isNotYetValid && (!pass.peopleCurrentlyInside || pass.peopleCurrentlyInside <= 0)) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passId: pass.id,
            passCode: pass.passCode,
            passType: pass.passType,
            direction: 'DENIED_NOT_YET_VALID',
            flatCode: pass.flatCode,
            label: pass.visitorName || pass.ownerName,
        });
        throw new GateVerificationError(`This guest pass is not valid until ${new Date(pass.validFrom).toLocaleString()}. Entry denied.`, {
            statusCode: 403,
            verificationStatus: 'NOT_YET_VALID',
            pass,
            alertLogged,
        });
    }
    if (isExpired && (!pass.peopleCurrentlyInside || pass.peopleCurrentlyInside <= 0)) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passId: pass.id,
            passCode: pass.passCode,
            passType: pass.passType,
            direction: 'DENIED_EXPIRED',
            flatCode: pass.flatCode,
            label: pass.visitorName || pass.ownerName,
        });
        throw new GateVerificationError('This QR pass has expired. Entry denied.', {
            statusCode: 401,
            verificationStatus: 'EXPIRED',
            pass,
            alertLogged,
        });
    }
    const suggestedDirection = pass.peopleCurrentlyInside > 0 ? 'EXIT' : 'ENTRY';
    return {
        valid: true,
        verificationStatus: isExpired ? 'EXPIRED_EXIT_ONLY' : 'VALID',
        isSingleUse: pass.passType === 'VISITOR' ? Boolean(pass.singleUse) : false,
        pass,
        isExpired,
        isNotYetValid: false,
        isRevoked,
        isReused: false,
        isNobodyAtHome: false,
        isProviderWarning: false,
        suggestedDirection,
    };
}

async function confirmPassScan(passId, guardUserId, societyId, direction, count, guardNotes) {
    if (count < 1) {
        throw new GateVerificationError('Count must be at least 1 person.', {
            statusCode: 400,
            verificationStatus: 'INVALID',
        });
    }
    if (direction !== 'ENTRY' && direction !== 'EXIT') {
        throw new GateVerificationError('Direction must be ENTRY or EXIT.', {
            statusCode: 400,
            verificationStatus: 'INVALID',
        });
    }
    const passRes = await (0, supabase_1.query)('SELECT * FROM qr_passes WHERE id = $1 AND society_id = $2', [passId, societyId]);
    if (passRes.rows.length === 0) {
        throw new GateVerificationError('Unknown entry: Pass not found.', {
            statusCode: 404,
            verificationStatus: 'UNKNOWN',
        });
    }
    const pass = mapPass(passRes.rows[0]);
    if (pass.status === 'REVOKED') {
        throw new GateVerificationError('Cannot confirm scan on a revoked pass.', {
            statusCode: 403,
            verificationStatus: 'REVOKED',
            pass,
        });
    }
    if (pass.passType === 'RESIDENT_QR') {
        if (direction !== 'ENTRY') {
            throw new GateVerificationError('Single-use resident entry QR can only be used for admission (ENTRY).', {
                statusCode: 400,
                verificationStatus: 'INVALID',
                pass,
            });
        }
        if (count !== 1) {
            throw new GateVerificationError('Resident entry QR code is valid for 1 verified resident.', {
                statusCode: 400,
                verificationStatus: 'INVALID',
                pass,
            });
        }
        const now = new Date();
        if (pass.validUntil && new Date(pass.validUntil) < now) {
            await (0, supabase_1.query)(`UPDATE qr_passes SET status = 'EXPIRED' WHERE id = $1 AND status = 'ACTIVE'`, [pass.id]).catch(() => undefined);
            const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
                passId: pass.id,
                passCode: pass.passCode,
                passType: pass.passType,
                direction: 'DENIED_EXPIRED',
                flatCode: pass.flatCode,
                label: pass.ownerName,
            });
            throw new GateVerificationError('This resident QR code has expired. Entry cannot be confirmed.', {
                statusCode: 401,
                verificationStatus: 'EXPIRED',
                pass,
                alertLogged,
            });
        }
        const consumedRes = await (0, supabase_1.query)(`UPDATE qr_passes
       SET status = 'USED',
           people_currently_inside = COALESCE(people_currently_inside, 0) + 1,
           people_entered_total = COALESCE(people_entered_total, 0) + 1
       WHERE id = $1 AND society_id = $2 AND status = 'ACTIVE' AND valid_until >= NOW()
       RETURNING *`, [passId, societyId]);
        if (consumedRes.rows.length === 0) {
            const latestRes = await (0, supabase_1.query)('SELECT * FROM qr_passes WHERE id = $1 AND society_id = $2', [passId, societyId]);
            const latest = latestRes.rows[0] ? mapPass(latestRes.rows[0]) : pass;
            if (latest.status === 'USED') {
                const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
                    passId: latest.id,
                    passCode: latest.passCode,
                    passType: latest.passType,
                    direction: 'DENIED_REUSED',
                    flatCode: latest.flatCode,
                    label: latest.ownerName,
                });
                throw new GateVerificationError('This resident QR code has already been used and cannot be reused.', {
                    statusCode: 409,
                    verificationStatus: 'REUSED',
                    pass: latest,
                    alertLogged,
                });
            }
            const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
                passId: latest.id,
                passCode: latest.passCode,
                passType: latest.passType,
                direction: 'DENIED_EXPIRED',
                flatCode: latest.flatCode,
                label: latest.ownerName,
            });
            throw new GateVerificationError('This resident QR code has expired. Entry cannot be confirmed.', {
                statusCode: 401,
                verificationStatus: 'EXPIRED',
                pass: latest,
                alertLogged,
            });
        }
        const updatedPass = mapPass(consumedRes.rows[0]);
        const guardName = await resolveGuardName(guardUserId);
        const eventRes = await (0, supabase_1.query)(`INSERT INTO gate_events (
        society_id, pass_id, pass_code, pass_type, direction, count, guard_name, flat_code, owner_name, scanned_at
      ) VALUES ($1, $2, $3, $4, 'ENTRY', 1, $5, $6, $7, NOW())
      RETURNING *`, [societyId, passId, updatedPass.passCode, updatedPass.passType, guardName, updatedPass.flatCode, updatedPass.ownerName]);
        const event = mapGateEvent(eventRes.rows[0]);
        (0, audit_service_1.log)(guardUserId, societyId, 'RESIDENT_QR_ADMITTED', passId, 'QrPass', {
            flatCode: updatedPass.flatCode,
            guardNotes,
        });
        const summary = `Resident ${updatedPass.ownerName} (${updatedPass.flatCode}) admitted. Single-use QR retired.`;
        return {
            admitted: true,
            verificationStatus: 'ADMITTED',
            gateEvent: event,
            pass: updatedPass,
            summary,
        };
    }

    const now = new Date();
    if (direction === 'ENTRY' && pass.validFrom && new Date(pass.validFrom) > now) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passId: pass.id,
            passCode: pass.passCode,
            passType: pass.passType,
            direction: 'DENIED_NOT_YET_VALID',
            flatCode: pass.flatCode,
            label: pass.visitorName || pass.ownerName,
        });
        throw new GateVerificationError('This pass is not active yet for the scheduled date and time window.', {
            statusCode: 403,
            verificationStatus: 'NOT_YET_VALID',
            pass,
            alertLogged,
        });
    }
    if (pass.validUntil && new Date(pass.validUntil) < now && direction === 'ENTRY') {
        throw new GateVerificationError('This pass has expired. Entry cannot be confirmed.', {
            statusCode: 401,
            verificationStatus: 'EXPIRED',
            pass,
        });
    }
    if (pass.passType === 'VISITOR' && direction === 'ENTRY' && pass.singleUse !== false && (pass.status === 'USED' || pass.peopleEnteredTotal > 0)) {
        const alertLogged = await recordGateScanAlert(societyId, guardUserId, {
            passId: pass.id,
            passCode: pass.passCode,
            passType: pass.passType,
            direction: 'DENIED_REUSED',
            flatCode: pass.flatCode,
            label: pass.visitorName || pass.ownerName,
        });
        throw new GateVerificationError('This single-use guest pass has already been used.', {
            statusCode: 409,
            verificationStatus: 'REUSED',
            pass,
            alertLogged,
        });
    }
    if (direction === 'EXIT' && count > pass.peopleCurrentlyInside) {
        throw new GateVerificationError(`Exit count (${count}) cannot be more than the number of people currently inside on this pass (${pass.peopleCurrentlyInside}).`, {
            statusCode: 400,
            verificationStatus: 'INVALID',
            pass,
        });
    }
    let newInside = pass.peopleCurrentlyInside;
    let newEntered = pass.peopleEnteredTotal;
    let newExited = pass.peopleExitedTotal;
    let nextStatus = pass.status;
    if (direction === 'ENTRY') {
        newEntered += count;
        newInside += count;
        if (pass.passType === 'VISITOR' && pass.singleUse !== false) {
            nextStatus = 'USED';
        }
    }
    else {
        newExited += count;
        newInside = Math.max(0, newInside - count);
    }
    const updateRes = await (0, supabase_1.query)(`UPDATE qr_passes 
     SET people_currently_inside = $1, people_entered_total = $2, people_exited_total = $3, status = $4
     WHERE id = $5 ${pass.passType === 'VISITOR' && direction === 'ENTRY' && pass.singleUse !== false ? "AND status = 'ACTIVE'" : ''}
     RETURNING *`, [newInside, newEntered, newExited, nextStatus, passId]);
    if (updateRes.rows.length === 0) {
        throw new GateVerificationError('This single-use guest pass has already been used.', {
            statusCode: 409,
            verificationStatus: 'REUSED',
            pass,
        });
    }
    const guardName = await resolveGuardName(guardUserId);
    const eventRes = await (0, supabase_1.query)(`INSERT INTO gate_events (
      society_id, pass_id, pass_code, pass_type, direction, count, guard_name, flat_code, owner_name, scanned_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
    RETURNING *`, [
        societyId,
        passId,
        pass.passCode,
        pass.passType,
        direction,
        count,
        guardName,
        pass.flatCode,
        pass.visitorName || pass.ownerName,
    ]);
    const event = mapGateEvent(eventRes.rows[0]);
    // Sync pre-approved visitor QR pass entry/exit into visitor_requests history
    if (pass.passType === 'VISITOR') {
        try {
            const visitorApproval = require('./visitor-approval.service');
            await visitorApproval.ensureVisitorManagementSchema();
            if (direction === 'ENTRY') {
                const reqCode = `QR-${pass.passCode}`;
                await (0, supabase_1.query)(`INSERT INTO visitor_requests (
                     request_code, society_id, flat_code, visitor_name, visitor_phone, purpose,
                     visitor_photo_url, people_count, guard_id, guard_name,
                     primary_resident_id, primary_resident_name,
                     status, escalation_stage, decision_by_user_id, decision_by_name, decision_by_role,
                     decision_at, entry_confirmed_at, entry_confirmed_by_guard_id, qr_pass_id
                   ) VALUES (
                     $1, $2, $3, $4, $5, $6,
                     '/proofs/qr-pass-verified.png', $7, $8, $9,
                     $10, $11,
                     'CURRENTLY_INSIDE', 'RESOLVED', $10, $11, 'resident',
                     $12, NOW(), $8, $13
                   )
                   ON CONFLICT (request_code) DO UPDATE
                     SET status = 'CURRENTLY_INSIDE', entry_confirmed_at = NOW(), updated_at = NOW()`, [
                    reqCode,
                    societyId,
                    pass.flatCode || 'Common',
                    pass.visitorName || pass.ownerName,
                    pass.visitorPhone || 'N/A',
                    pass.purpose || 'Pre-Approved QR Guest',
                    count,
                    guardUserId,
                    guardName,
                    pass.createdByUserId || null,
                    pass.ownerName,
                    pass.createdAt || new Date().toISOString(),
                    pass.id,
                ]);
            }
            else if (direction === 'EXIT' && newInside === 0) {
                await (0, supabase_1.query)(`UPDATE visitor_requests
                   SET status = 'EXITED', exit_confirmed_at = NOW(), exit_confirmed_by_guard_id = $1, updated_at = NOW()
                   WHERE qr_pass_id = $2 AND society_id = $3 AND status = 'CURRENTLY_INSIDE'`, [guardUserId, pass.id, societyId]);
            }
        }
        catch {
        }
    }
    const summary = `${newEntered} entered, ${newExited} exited, ${newInside} inside`;
    return {
        admitted: direction === 'ENTRY',
        verificationStatus: direction === 'ENTRY' ? 'ADMITTED' : 'EXITED',
        gateEvent: event,
        pass: { ...pass, status: nextStatus, peopleCurrentlyInside: newInside, peopleEnteredTotal: newEntered, peopleExitedTotal: newExited },
        summary,
    };
}

async function getGateScanLogs(societyId, statusFilter = 'ALL', limit = 30) {
    const safeLimit = Math.min(Math.max(1, Number(limit) || 30), 100);
    let whereClause = 'society_id = $1';
    if (statusFilter === 'DENIED') {
        whereClause += ` AND direction LIKE 'DENIED_%'`;
    }
    else if (statusFilter === 'VALID') {
        whereClause += ` AND direction IN ('ENTRY', 'EXIT')`;
    }
    const res = await (0, supabase_1.query)(`SELECT * FROM gate_events WHERE ${whereClause} ORDER BY scanned_at DESC LIMIT $2`, [societyId, safeLimit]);
    return res.rows.map(mapGateEvent);
}

async function getLiveGateDashboard(societyId) {
    const activePassesRes = await (0, supabase_1.query)(`SELECT * FROM qr_passes WHERE society_id = $1 AND people_currently_inside > 0`, [societyId]);
    const activePasses = activePassesRes.rows.map(mapPass);
    let residentsInside = 0;
    let visitorsInside = 0;
    let providersInside = 0;
    for (const p of activePasses) {
        if (p.passType === 'FAMILY' || p.passType === 'PRESIDENT' || p.passType === 'RESIDENT_QR') {
            residentsInside += p.peopleCurrentlyInside;
        }
        else if (p.passType === 'VISITOR' || p.passType === 'EVENT_GUEST') {
            visitorsInside += p.peopleCurrentlyInside;
        }
        else if (p.passType === 'SERVICE_PROVIDER') {
            providersInside += p.peopleCurrentlyInside;
        }
    }
    const manualInsideRes = await (0, supabase_1.query)(`SELECT * FROM manual_visitor_logs WHERE society_id = $1 AND status = 'ALLOWED' AND out_time IS NULL`, [societyId]);
    let deliveryInside = 0;
    for (const m of manualInsideRes.rows) {
        if (m.visitor_type === 'DELIVERY') {
            deliveryInside += m.people_count;
        }
        else {
            visitorsInside += m.people_count;
        }
    }
    try {
        const vrInsideRes = await (0, supabase_1.query)(`SELECT COALESCE(SUM(people_count), 0) AS count FROM visitor_requests WHERE society_id = $1 AND status = 'CURRENTLY_INSIDE' AND qr_pass_id IS NULL`, [societyId]);
        visitorsInside += parseInt(vrInsideRes.rows[0]?.count || '0', 10);
    }
    catch {
    }
    const totalPeopleInside = residentsInside + visitorsInside + providersInside + deliveryInside;
    const recentEventsRes = await (0, supabase_1.query)(`SELECT * FROM gate_events WHERE society_id = $1 AND direction IN ('ENTRY', 'EXIT') ORDER BY scanned_at DESC LIMIT 50`, [societyId]);
    const deniedAlertsRes = await (0, supabase_1.query)(`SELECT * FROM gate_events WHERE society_id = $1 AND direction LIKE 'DENIED_%' ORDER BY scanned_at DESC LIMIT 10`, [societyId]);
    const now = new Date();
    const expiredPassesInside = activePasses.filter(p => (p.passType === 'VISITOR' || p.passType === 'EVENT_GUEST') && new Date(p.validUntil) < now);
    const recentScanAlerts = deniedAlertsRes.rows.map(mapGateEvent);
    const alerts = [
        ...expiredPassesInside.map(p => `${p.visitorName || p.ownerName} (${p.passCode}) — visitor pass expired while inside`),
        ...recentScanAlerts.map(a => `Invalid scan alert (${a.denialReason}): ${a.visitorOrOwnerName} [${a.passCode}]`),
    ];
    return {
        totalInside: totalPeopleInside,
        totalPeopleInside,
        breakdown: {
            residents: residentsInside,
            visitors: visitorsInside,
            providers: providersInside,
            delivery: deliveryInside,
            residentsInside,
            visitorsInside,
            providersInside,
            deliveryInside,
        },
        activePassesInsideCount: activePasses.length,
        activePassesList: activePasses.map(p => ({
            _id: p._id,
            passCode: p.passCode,
            passType: p.passType,
            ownerName: p.ownerName,
            visitorName: p.visitorName,
            flatCode: p.flatCode,
            currentlyInside: p.peopleCurrentlyInside,
            validUntil: p.validUntil,
            isExpired: p.validUntil ? new Date(p.validUntil) < now : false,
        })),
        expiredAlertsCount: expiredPassesInside.length,
        expiredPassesInside,
        recentScanAlerts,
        alerts,
        recentEvents: recentEventsRes.rows.map(mapGateEvent),
    };
}
