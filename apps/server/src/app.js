"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("express-async-errors");
const express_1 = __importDefault(require("express"));
const helmet_1 = __importDefault(require("helmet"));
const cors_1 = __importDefault(require("cors"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const path_1 = __importDefault(require("path"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const auth_router_1 = __importDefault(require("./shared/auth/auth.router"));
const society_router_1 = __importDefault(require("./shared/society/society.router"));
const notification_router_1 = __importDefault(require("./shared/notifications/notification.router"));
const upload_router_1 = __importDefault(require("./shared/uploads/upload.router"));
const qr_router_1 = __importDefault(require("./shared/qr/qr.router"));
const translate_router_1 = __importDefault(require("./shared/translate/translate.router"));
const index_1 = __importDefault(require("./modules/group-buying/index"));
const index_2 = __importDefault(require("./modules/share-rent/index"));
const index_3 = __importDefault(require("./modules/service-hub/index"));
const index_4 = __importDefault(require("./modules/complaints/index"));
const index_5 = __importDefault(require("./modules/society-help/index"));
const index_6 = __importDefault(require("./modules/salary/index"));
const errorHandler_1 = require("./middleware/errorHandler");
const roles_1 = require("./shared/auth/roles");
const app = (0, express_1.default)();
app.set('trust proxy', 1);
app.use((0, helmet_1.default)({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use((0, cors_1.default)({
    origin: process.env.NODE_ENV === 'production' ? false : '*',
    credentials: true,
}));
app.use('/proofs', express_1.default.static(path_1.default.join(__dirname, '../public/proofs')));
app.use(express_1.default.json({ limit: '15mb' }));
app.use((0, cookie_parser_1.default)());
const SECONDARY_MEMBER_ALLOWED_PATHS = [
    /^\/health$/,
    /^\/proofs(\/|$)/,
    /^\/api\/v1\/auth\/(login|refresh|logout|change-password|fcm-token)$/,
    /^\/api\/v1\/society\/me$/,
    /^\/api\/v1\/notifications(\/|$)/,
    /^\/api\/v1\/translate(\/|$)/,
    /^\/api\/v1\/society-help\/gate\/visitor-requests(\/|$)/,
];
function resolveRequestUser(req) {
    if (req.user) {
        return req.user;
    }
    const authHeader = req.headers?.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return null;
    }
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret) {
        return null;
    }
    try {
        const payload = jsonwebtoken_1.default.verify(authHeader.slice(7), secret);
        return {
            userId: payload.userId,
            role: payload.role,
            societyId: payload.societyId,
            serviceCategory: payload.serviceCategory || null,
        };
    }
    catch {
        return null;
    }
}
app.use((req, res, next) => {
    const user = resolveRequestUser(req);
    if (user && roles_1.WORKER_ROLES.includes(user.role)) {
        const allowed =
            req.path.startsWith('/api/v1/complaints/worker') ||
            req.path.startsWith('/api/v1/auth') ||
            req.path.startsWith('/api/v1/notifications') ||
            req.path.startsWith('/api/v1/uploads') ||
            req.path.startsWith('/api/v1/translate') ||
            req.path.startsWith('/health');
        if (!allowed) {
            res.status(403).json({
                error: `Access denied. ${user.role} accounts can only access their assigned service dashboard.`,
            });
            return;
        }
    }
    if (user && roles_1.EXTERNAL_PROVIDER_ROLES.includes(user.role) &&
        !req.path.startsWith('/api/v1/services') &&
        !req.path.startsWith('/api/v1/society-help/gate/passes/provider') &&
        !req.path.startsWith('/api/v1/auth') &&
        !req.path.startsWith('/api/v1/notifications') &&
        !req.path.startsWith('/health')) {
        res.status(403).json({ error: 'External providers can only access the ServiceHub.' });
        return;
    }
    if (user?.role === 'secondary_member') {
        const isAllowed = SECONDARY_MEMBER_ALLOWED_PATHS.some((pattern) => pattern.test(req.path));
        if (!isAllowed) {
            res.status(403).json({
                message: 'Secondary family members can only access Visitor Management.',
                error: 'Secondary family members can only access Visitor Management.',
            });
            return;
        }
    }
    next();
});
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date() });
});
app.use('/api/v1/auth', auth_router_1.default);
app.use('/api/v1/society', society_router_1.default);
app.use('/api/v1/notifications', notification_router_1.default);
app.use('/api/v1/uploads', upload_router_1.default);
app.use('/api/v1/qr', qr_router_1.default);
app.use('/api/v1/translate', translate_router_1.default);
app.use('/api/v1/group-buying', index_1.default);
app.use('/api/v1/rentals', index_2.default);
app.use('/api/v1/services', index_3.default);
app.use('/api/v1/complaints', index_4.default);
app.use('/api/v1/society-help', index_5.default);
app.use('/api/v1/salary', index_6.default);
app.use(errorHandler_1.errorHandler);
exports.default = app;
