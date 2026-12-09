"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROLES = void 0;
exports.requireRole = requireRole;
const roles_1 = require("../shared/auth/roles");
Object.defineProperty(exports, "ROLES", { enumerable: true, get: function () { return roles_1.ROLES; } });
function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthenticated' });
            return;
        }
        if (!roles.includes(req.user.role)) {
            res.status(403).json({
                message: 'Forbidden: insufficient role',
                required: roles,
                current: req.user.role,
            });
            return;
        }
        next();
    };
}
