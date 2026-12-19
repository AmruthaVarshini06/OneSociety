"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorHandler = errorHandler;
const zod_1 = require("zod");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const multer_1 = __importDefault(require("multer"));

function errorHandler(err, _req, res, _next) {
    if (err instanceof zod_1.ZodError) {
        const issues = Array.isArray(err.issues) ? err.issues : (Array.isArray(err.errors) ? err.errors : []);
        const formattedErrors = issues.map((e) => {
            const pathStr = Array.isArray(e.path) ? e.path.join(".") : String(e.path ?? "");
            return {
                field: pathStr || "body",
                path: pathStr || "body",
                message: e.message,
            };
        });
        const firstMessage = formattedErrors[0]?.message || "Validation error";
        res.status(422).json({
            message: "Validation error",
            error: firstMessage,
            errors: formattedErrors,
        });
        return;
    }
    if (err instanceof multer_1.default.MulterError) {
        const message = err.code === "LIMIT_FILE_SIZE"
            ? "File size exceeds the maximum 8MB limit."
            : err.message || "Invalid file upload.";
        res.status(422).json({
            message: "Validation error",
            error: message,
            errors: [{ field: err.field || "file", path: err.field || "file", message }],
        });
        return;
    }
    if (err instanceof jsonwebtoken_1.default.JsonWebTokenError ||
        err instanceof jsonwebtoken_1.default.TokenExpiredError ||
        err instanceof jsonwebtoken_1.default.NotBeforeError) {
        res.status(401).json({ message: "Invalid or expired token", detail: err.message });
        return;
    }
    if (err && typeof err === "object" && ("code" in err) && err.code === "23505") {
        res.status(409).json({
            message: "Duplicate entry",
            detail: err.detail,
        });
        return;
    }
    if (err instanceof Error) {
        const httpErr = err;
        const statusCode = httpErr.statusCode ?? httpErr.status ?? 500;
        if (statusCode >= 400 && statusCode < 600) {
            res.status(statusCode).json({ message: httpErr.message, error: httpErr.message });
            return;
        }
    }
    console.error("[ERROR]", err);
    res.status(500).json({ message: "Internal server error" });
}
