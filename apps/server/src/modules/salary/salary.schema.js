"use strict";
const {
    z,
    uuidSchema,
    nonEmptyString,
    positiveAmountSchema,
    MONTH_REGEX,
    imageOrUrlSchema,
} = require("../../middleware/validate");

const recordWatchmanSalarySchema = z.object({
    guardUserId: uuidSchema,
    month: z
        .string({ required_error: "Salary month is required" })
        .trim()
        .regex(MONTH_REGEX, "Month must be in YYYY-MM format"),
    amountPaise: positiveAmountSchema("Salary amount"),
    reference: z.string().trim().max(120).optional().default(""),
    proofPhoto: imageOrUrlSchema.or(nonEmptyString("Payment proof photo", 3, 2000)),
});

module.exports = {
    recordWatchmanSalarySchema,
};
