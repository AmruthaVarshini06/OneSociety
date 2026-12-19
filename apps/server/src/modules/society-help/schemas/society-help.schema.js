"use strict";
const {
    z,
    uuidSchema,
    nonEmptyString,
    phoneSchema,
    optionalPhoneSchema,
    flatCodeSchema,
    positiveAmountSchema,
    positiveIntSchema,
    nonNegativeAmountSchema,
    validDateSchema,
    imageOrUrlSchema,
    TIME_24H_REGEX,
} = require("../../../middleware/validate");

const residentQrSchema = z.object({
    ttlSeconds: positiveIntSchema("QR TTL seconds", 86400).optional(),
});

const createVisitorPassSchema = z.object({
    visitorName: nonEmptyString("Visitor name", 2, 120),
    visitorPhone: optionalPhoneSchema,
    purpose: z.string().trim().max(200, "Purpose is too long").optional().default("Visit"),
    visitDate: z.string().trim().max(40).optional(),
    entryTime: z.string().trim().regex(TIME_24H_REGEX, "Entry time must be HH:MM").optional().or(z.literal("")),
    exitTime: z.string().trim().regex(TIME_24H_REGEX, "Exit time must be HH:MM").optional().or(z.literal("")),
    singleUse: z.boolean().optional(),
    validFrom: validDateSchema("Valid from").optional(),
    validUntil: validDateSchema("Valid until").optional(),
    expectedPeople: positiveIntSchema("Expected people", 50).optional().default(1),
}).refine(
    (d) => !(d.validFrom && d.validUntil && d.validUntil < d.validFrom),
    { message: "Valid-until time must be after valid-from time", path: ["validUntil"] }
);

const scanPassSchema = z.object({
    qrToken: z.string().trim().min(1).optional(),
    token: z.string().trim().min(1).optional(),
    passCode: z.string().trim().min(1).optional(),
}).refine((d) => Boolean(d.qrToken || d.token || d.passCode), {
    message: "passCode or qrToken is required",
    path: ["passCode"],
});

const confirmScanSchema = z.object({
    passId: uuidSchema,
    direction: z.enum(["ENTRY", "EXIT"], {
        errorMap: () => ({ message: "Direction must be ENTRY or EXIT" }),
    }),
    count: positiveIntSchema("Visitor count", 50),
    notes: z.string().trim().max(300).optional(),
});

const manualVisitorSchema = z.object({
    visitorType: nonEmptyString("Visitor type", 2, 50),
    visitorName: nonEmptyString("Visitor name", 2, 120),
    visitorPhone: optionalPhoneSchema,
    flatCode: flatCodeSchema,
    purpose: nonEmptyString("Purpose", 2, 200),
    peopleCount: positiveIntSchema("People count", 50).optional().default(1),
    vehicleNumber: z.string().trim().max(30).optional(),
    notes: z.string().trim().max(500).optional(),
});

const handoverSchema = z.object({
    notes: nonEmptyString("Handover notes", 3, 1500),
    toGuardId: uuidSchema.optional().nullable(),
});

const visitorRequestCreateSchema = z.object({
    visitorName: nonEmptyString("Visitor name", 2, 120),
    visitorPhone: optionalPhoneSchema,
    flatCode: flatCodeSchema,
    purpose: nonEmptyString("Purpose", 2, 200),
    peopleCount: positiveIntSchema("People count", 50).optional().default(1),
    vehicleNumber: z.string().trim().max(30).optional(),
    visitorPhoto: z.string().optional().nullable(),
    photoUrl: z.string().optional().nullable(),
    notes: z.string().trim().max(500).optional(),
});

const visitorDecisionSchema = z.object({
    notes: z.string().trim().max(500).optional(),
    reason: z.string().trim().max(500).optional(),
});

const payDueSchema = z.object({
    amountPaise: positiveAmountSchema("Payment amount").optional(),
});

const verifyDuePaymentSchema = z.object({
    razorpay_order_id: z.string().trim().min(1).optional(),
    razorpay_payment_id: z.string().trim().min(1).optional(),
    razorpay_signature: z.string().trim().min(1).optional(),
    razorpayOrderId: z.string().trim().min(1).optional(),
    razorpayPaymentId: z.string().trim().min(1).optional(),
    razorpaySignature: z.string().trim().min(1).optional(),
});

const offlineDuePaymentSchema = z.object({
    amountPaise: positiveAmountSchema("Payment amount").optional(),
    paymentMode: z.enum(["CASH", "UPI", "BANK_TRANSFER", "CHEQUE"]).optional().default("CASH"),
    receiptNumber: z.string().trim().max(80).optional(),
});

const recordExpenseSchema = z.object({
    category: nonEmptyString("Category", 2, 100),
    amountPaise: positiveAmountSchema("Expense amount"),
    payee: nonEmptyString("Payee", 2, 150),
    paymentMode: z.enum(["UPI", "CASH", "BANK_TRANSFER", "CHEQUE", "CARD"]).optional().default("UPI"),
    description: z.string().trim().max(500).optional(),
    proofPhotos: z.array(imageOrUrlSchema).max(6, "Maximum 6 proof photos allowed").optional().default([]),
    date: validDateSchema("Expense date").optional(),
    linkedComplaintId: uuidSchema.optional().nullable(),
});

const recordIncomeSchema = z.object({
    category: nonEmptyString("Category", 2, 100),
    amountPaise: positiveAmountSchema("Income amount"),
    payer: nonEmptyString("Payer", 2, 150),
    paymentMode: z.enum(["UPI", "CASH", "BANK_TRANSFER", "CHEQUE", "CARD"]).optional().default("UPI"),
    description: z.string().trim().max(500).optional(),
    proofPhotos: z.array(imageOrUrlSchema).max(6).optional().default([]),
});

const linkComplaintExpenseSchema = z.object({
    complaintClusterId: uuidSchema,
});

const expenseQuerySchema = z.object({
    question: nonEmptyString("Question", 3, 1000),
});

const expenseReplySchema = z.object({
    answer: nonEmptyString("Answer", 2, 1000),
});

const createEventSchema = z.object({
    title: nonEmptyString("Event title", 3, 150),
    eventType: nonEmptyString("Event type", 2, 80),
    startDate: validDateSchema("Start date"),
    endDate: validDateSchema("End date"),
    dailyTimeFrom: z.string().trim().regex(TIME_24H_REGEX, "Start time must be HH:MM").optional().default("10:00"),
    dailyTimeTo: z.string().trim().regex(TIME_24H_REGEX, "End time must be HH:MM").optional().default("20:00"),
    estimatedVisitors: positiveIntSchema("Estimated visitors", 5000).optional().default(10),
    hasLoudSound: z.boolean().optional().default(false),
    loudSoundType: z.string().trim().max(80).optional(),
    loudSoundEndTime: z.string().trim().max(20).optional(),
    expectedVehicles: nonNegativeAmountSchema("Expected vehicles").max(2000).optional().default(0),
    useCommonAreas: z.boolean().optional().default(false),
    commonAreaName: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(1000).optional(),
}).refine((d) => d.endDate >= d.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
});

const eventNoteSchema = z.object({
    note: nonEmptyString("Note", 2, 1000),
});

const emergencyNotesSchema = z.object({
    notes: z.string().trim().max(500).optional(),
    reason: z.string().trim().max(500).optional(),
});

module.exports = {
    residentQrSchema,
    createVisitorPassSchema,
    scanPassSchema,
    confirmScanSchema,
    manualVisitorSchema,
    handoverSchema,
    visitorRequestCreateSchema,
    visitorDecisionSchema,
    payDueSchema,
    verifyDuePaymentSchema,
    offlineDuePaymentSchema,
    recordExpenseSchema,
    recordIncomeSchema,
    linkComplaintExpenseSchema,
    expenseQuerySchema,
    expenseReplySchema,
    createEventSchema,
    eventNoteSchema,
    emergencyNotesSchema,
};
