"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateQrToken = generateQrToken;
exports.verifyQrToken = verifyQrToken;
const crypto_1 = __importDefault(require("crypto"));
let ephemeralDevSecret = null;
function getSecret() {
    if (process.env.JWT_ACCESS_SECRET) {
        return process.env.JWT_ACCESS_SECRET;
    }
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Server misconfiguration: JWT_ACCESS_SECRET is required');
    }
    if (!ephemeralDevSecret) {
        ephemeralDevSecret = crypto_1.default.randomBytes(32).toString('hex');
    }
    return ephemeralDevSecret;
}
function safeEqualHex(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
        return false;
    }
    return crypto_1.default.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}
function generateQrToken(groupOrderId, flatId) {
    const payload = {
        groupOrderId,
        flatId,
        timestamp: Date.now(),
        nonce: crypto_1.default.randomBytes(8).toString('hex'),
    };
    const json = JSON.stringify(payload);
    const dataB64 = Buffer.from(json).toString('base64url');
    const signature = crypto_1.default.createHmac('sha256', getSecret()).update(dataB64).digest('hex');
    return `${dataB64}.${signature}`;
}
function verifyQrToken(token) {
    if (!token || typeof token !== 'string') {
        return { valid: false, reason: 'Missing or invalid token format' };
    }
    const parts = token.split('.');
    if (parts.length !== 2) {
        return { valid: false, reason: 'Invalid token structure' };
    }
    const [dataB64, signature] = parts;
    const expectedSig = crypto_1.default.createHmac('sha256', getSecret()).update(dataB64).digest('hex');
    if (!safeEqualHex(signature, expectedSig)) {
        return { valid: false, reason: 'Invalid signature' };
    }
    try {
        const raw = Buffer.from(dataB64, 'base64url').toString('utf8');
        const payload = JSON.parse(raw);
        if (!payload.groupOrderId || !payload.flatId) {
            return { valid: false, reason: 'Incomplete payload' };
        }
        return {
            valid: true,
            groupOrderId: payload.groupOrderId,
            flatId: payload.flatId,
        };
    }
    catch {
        return { valid: false, reason: 'Failed to decode token payload' };
    }
}
