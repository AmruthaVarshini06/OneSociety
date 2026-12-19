"use strict";
const {
    z,
    uuidSchema,
    nonEmptyString,
    phoneSchema,
    optionalEmailSchema,
    nonNegativeAmountSchema,
    positiveAmountSchema,
    positiveIntSchema,
} = require("../../../middleware/validate");

const USERNAME_REGEX = /^[A-Za-z0-9._-]{3,50}$/;

const createExternalProviderSchema = z.object({
    name: nonEmptyString("Full name", 2, 120),
    username: z
        .string({ required_error: "Username is required" })
        .trim()
        .min(3, "Username must be at least 3 characters")
        .max(50, "Username is too long")
        .regex(USERNAME_REGEX, "Username may only contain letters, numbers, dots, underscores, and hyphens"),
    phone: phoneSchema,
    email: optionalEmailSchema,
    serviceCategory: z.string().trim().max(60).optional(),
    category: z.string().trim().max(60).optional(),
    categorySlug: z.string().trim().max(60).optional(),
    oneTimePassword: z.string().trim().min(6, "Password must be at least 6 characters").max(128).optional(),
    password: z.string().trim().min(6, "Password must be at least 6 characters").max(128).optional(),
    experienceYears: nonNegativeAmountSchema("Experience years").max(60).optional(),
    gender: z.string().trim().max(30).optional().nullable(),
    address: z.string().trim().max(300).optional().nullable(),
    emergencyContact: z.string().trim().max(60).optional().nullable(),
    availability: z.string().trim().max(120).optional(),
    workingHours: z.string().trim().max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    profilePhotoUrl: z.string().max(12000000).optional().nullable(),
    verificationStatus: z.enum(["VERIFIED", "PENDING", "REJECTED"]).optional(),
    serviceDetails: z.record(z.any()).optional(),
});

const updateExternalProviderSchema = z.object({
    name: nonEmptyString("Full name", 2, 120).optional(),
    phone: phoneSchema.optional(),
    email: optionalEmailSchema.nullable(),
    experienceYears: nonNegativeAmountSchema("Experience years").max(60).optional(),
    availability: z.string().trim().max(120).optional(),
    workingHours: z.string().trim().max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    serviceDetails: z.record(z.any()).optional(),
});

const verifyExternalProviderSchema = z.object({
    status: z.enum(["VERIFIED", "PENDING", "REJECTED"]),
    reason: z.string().trim().max(500).optional(),
});

const setProviderActiveSchema = z.object({
    isActive: z.boolean({ required_error: "isActive boolean is required" }),
});

const createOfferingSchema = z.object({
    category: nonEmptyString("Category", 2, 80),
    title: nonEmptyString("Service title", 2, 120).optional(),
    description: z.string().trim().max(1000).optional(),
    experienceYears: nonNegativeAmountSchema("Experience years").max(60).optional().default(0),
    availability: z.string().trim().max(120).optional(),
    workingHours: z.string().trim().max(120).optional(),
    contactPreferences: z.string().trim().max(120).optional(),
    pricePaise: nonNegativeAmountSchema("Price").optional(),
    hourlyRatePaise: nonNegativeAmountSchema("Hourly rate").optional(),
    dailyRatePaise: nonNegativeAmountSchema("Daily rate").optional(),
    monthlyRatePaise: nonNegativeAmountSchema("Monthly rate").optional(),
});

const createServiceRequestSchema = z.object({
    providerProfileId: uuidSchema,
    category: z.string().trim().max(100).optional(),
    optionSlug: z.string().trim().max(100).optional(),
    description: nonEmptyString("Description", 3, 1500).optional(),
    notes: z.string().trim().max(1500).optional(),
    preferredDate: z.string().trim().max(40).optional(),
    preferredTimeSlot: z.string().trim().max(80).optional(),
    billingUnit: z.enum(["HOURLY", "DAILY", "MONTHLY", "PER_VISIT"]).optional(),
    offeredRatePaise: nonNegativeAmountSchema("Offered rate").optional(),
});

const sendChatMessageSchema = z.object({
    text: nonEmptyString("Message text", 1, 2000),
    senderRole: z.string().trim().max(40).optional(),
});

const respondPriceOfferSchema = z.object({
    action: z.enum(["ACCEPT", "REJECT", "COUNTER"]),
    counterOffer: positiveAmountSchema("Counter offer").optional(),
});

const servicePaymentSchema = z.object({
    amountPaise: positiveAmountSchema("Payment amount"),
    mode: nonEmptyString("Payment mode", 2, 40),
    offlineReference: z.string().trim().max(120).optional(),
    razorpayOrderId: z.string().trim().optional(),
    razorpayPaymentId: z.string().trim().optional(),
    razorpaySignature: z.string().trim().optional(),
});

const fileServiceComplaintSchema = z.object({
    providerProfileId: uuidSchema,
    category: nonEmptyString("Complaint category", 2, 100),
    description: nonEmptyString("Description", 5, 2000),
    requestId: uuidSchema.optional().nullable(),
    agreementId: uuidSchema.optional().nullable(),
});

const resolveServiceComplaintSchema = z.object({
    notes: nonEmptyString("Resolution notes", 2, 1000),
    status: nonEmptyString("Status", 2, 50),
});

const submitServiceReviewSchema = z.object({
    agreementId: uuidSchema,
    visitId: uuidSchema.optional().nullable(),
    reviewType: z.enum(["MID_SERVICE", "FINAL"]),
    overallRating: positiveIntSchema("Overall rating", 5),
    punctualityRating: positiveIntSchema("Punctuality rating", 5).optional(),
    qualityRating: positiveIntSchema("Quality rating", 5).optional(),
    behaviourRating: positiveIntSchema("Behaviour rating", 5).optional(),
    comment: z.string().trim().max(1000).optional(),
    wouldHireAgain: z.boolean().optional(),
});

const reportReviewAbuseSchema = z.object({
    reason: nonEmptyString("Reason", 3, 500),
});

const createCategorySchema = z.object({
    name: nonEmptyString("Category name", 2, 80),
    slug: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(400).optional(),
});

module.exports = {
    createExternalProviderSchema,
    updateExternalProviderSchema,
    verifyExternalProviderSchema,
    setProviderActiveSchema,
    createOfferingSchema,
    createServiceRequestSchema,
    sendChatMessageSchema,
    respondPriceOfferSchema,
    servicePaymentSchema,
    fileServiceComplaintSchema,
    resolveServiceComplaintSchema,
    submitServiceReviewSchema,
    reportReviewAbuseSchema,
    createCategorySchema,
};
