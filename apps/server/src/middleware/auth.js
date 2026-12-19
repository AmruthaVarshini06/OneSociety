"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = authenticate;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
function authenticate(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ message: 'Missing or malformed Authorization header' });
        return;
    }
    const token = authHeader.slice(7);
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret) {
        res.status(500).json({ message: 'Server misconfiguration: JWT secret missing' });
        return;
    }
    try {
        const payload = jsonwebtoken_1.default.verify(token, secret);
        req.user = {
            userId: payload.userId,
            role: payload.role,
            societyId: payload.societyId,
            serviceCategory: payload.serviceCategory || null,
        };
        next();
    }
    catch {
        res.status(401).json({ message: 'Invalid or expired access token' });
    }
}
