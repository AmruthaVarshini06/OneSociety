"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const { z } = require("zod");

const PHONE_REGEX = /^\+?[0-9]{10,15}$/;
const FLAT_CODE_REGEX = /^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/;
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const uuidSchema = z.string().trim().uuid("Invalid identifier format (UUID required)");

const nonEmptyString = (label, min = 1, max = 500) =>
    z.string({ required_error: `${label} is required`, invalid_type_error: `${label} must be text` })
        .trim()
        .min(min, min === 1 ? `${label} is required` : `${label} must be at least ${min} characters`)
        .max(max, `${label} must be at most ${max} characters`);

const emailSchema = z
    .string({ required_error: "Email is required" })
    .trim()
    .email("Please enter a valid email address")
    .max(255, "Email is too long");

const optionalEmailSchema = z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    emailSchema.optional()
);

const phoneSchema = z
    .string({ required_error: "Phone number is required" })
    .trim()
    .transform((v) => v.replace(/[\s()-]/g, ""))
    .refine((v) => PHONE_REGEX.test(v), "Please enter a valid phone number (10 to 15 digits)");

const optionalPhoneSchema = z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    phoneSchema.optional()
);

const flatCodeSchema = z
    .string({ required_error: "Flat number is required" })
    .trim()
    .min(1, "Flat number is required")
    .max(20, "Flat number is too long")
    .regex(FLAT_CODE_REGEX, "Flat number may only contain letters, numbers, and hyphens (e.g. A-102)");

const positiveAmountSchema = (label = "Amount") =>
    z.coerce
        .number({ invalid_type_error: `${label} must be a valid number` })
        .finite(`${label} must be a valid number`)
        .positive(`${label} must be greater than zero`);

const positiveIntSchema = (label = "Value", max = 1000000000) =>
    z.coerce
        .number({ invalid_type_error: `${label} must be a valid integer` })
        .int(`${label} must be a whole number`)
        .min(1, `${label} must be at least 1`)
        .max(max, `${label} cannot exceed ${max}`);

const nonNegativeAmountSchema = (label = "Amount") =>
    z.coerce
        .number({ invalid_type_error: `${label} must be a valid number` })
        .finite(`${label} must be a valid number`)
        .min(0, `${label} cannot be negative`);

const validDateSchema = (label = "Date") =>
    z.preprocess(
        (v) => (v === "" || v === null || v === undefined ? undefined : v),
        z.coerce.date({ invalid_type_error: `${label} must be a valid date` })
    );

const imageOrUrlSchema = z
    .string()
    .trim()
    .min(1, "File or image reference cannot be empty")
    .max(12000000, "Uploaded image payload is too large")
    .refine(
        (v) =>
            /^https?:\/\//i.test(v) ||
            /^\/proofs\//i.test(v) ||
            /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(v) ||
            /^file:\/\//i.test(v),
        "Must be a valid image URL or JPEG/PNG/WebP data URI"
    );

function validateBody(schema) {
    return (req, _res, next) => {
        req.body = schema.parse(req.body ?? {});
        next();
    };
}

function validateQuery(schema) {
    return (req, _res, next) => {
        req.query = schema.parse(req.query ?? {});
        next();
    };
}

function validateParams(schema) {
    return (req, _res, next) => {
        req.params = schema.parse(req.params ?? {});
        next();
    };
}

const idParamSchema = z.object({ id: uuidSchema });

module.exports = {
    z,
    PHONE_REGEX,
    FLAT_CODE_REGEX,
    MONTH_REGEX,
    TIME_24H_REGEX,
    uuidSchema,
    idParamSchema,
    nonEmptyString,
    emailSchema,
    optionalEmailSchema,
    phoneSchema,
    optionalPhoneSchema,
    flatCodeSchema,
    positiveAmountSchema,
    positiveIntSchema,
    nonNegativeAmountSchema,
    validDateSchema,
    imageOrUrlSchema,
    validateBody,
    validateQuery,
    validateParams,
};
