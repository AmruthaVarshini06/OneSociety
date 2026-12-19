"use strict";
const {
    z,
    uuidSchema,
    nonEmptyString,
    phoneSchema,
    nonNegativeAmountSchema,
    positiveAmountSchema,
    validDateSchema,
    imageOrUrlSchema,
} = require("../../../middleware/validate");

const locationSchema = z.object({
    block: z.string().trim().max(40, "Block name is too long").optional(),
    floor: z.string().trim().max(40, "Floor label is too long").optional(),
    specificArea: nonEmptyString("Specific area", 2, 200),
});

const scopeCheckSchema = z.object({
    description: nonEmptyString("Description", 3, 2000),
    specificArea: nonEmptyString("Specific area", 2, 200),
    category: z.string().trim().max(100).optional(),
});

const similarComplaintsSchema = z.object({
    category: nonEmptyString("Category", 2, 100),
    block: z.string().trim().max(40).optional(),
    specificArea: nonEmptyString("Specific area", 2, 200),
    description: nonEmptyString("Description", 3, 2000),
});

const previewClassificationSchema = z.object({
    title: z.string().trim().max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    location: z.union([locationSchema, z.string().trim().max(300)]).optional(),
    category: z.string().trim().max(100).optional(),
}).refine((d) => Boolean(d.description || d.title), {
    message: "Title or description is required",
    path: ["description"],
});

const submitComplaintSchema = z.object({
    title: z.string().trim().max(200).optional(),
    category: nonEmptyString("Category", 2, 100).optional(),
    location: locationSchema,
    description: nonEmptyString("Description", 5, 2000),
    photos: z.array(imageOrUrlSchema).max(6, "Maximum 6 photos allowed").optional().default([]),
    scopeLevel: z.string().trim().max(40).optional(),
    linkToClusterId: uuidSchema.optional().nullable(),
});

const rateComplaintSchema = z.object({
    rating: z.coerce.number({ invalid_type_error: "Rating must be a number" }).int("Rating must be a whole number").min(1, "Rating must be between 1 and 5").max(5, "Rating must be between 1 and 5"),
    review: z.string().trim().max(1000).optional(),
});

const editComplaintSchema = z.object({
    description: nonEmptyString("Description", 5, 2000).optional(),
    photos: z.array(imageOrUrlSchema).max(6, "Maximum 6 photos allowed").optional(),
    specificArea: nonEmptyString("Specific area", 2, 200).optional(),
}).refine(
    (d) => d.description !== undefined || d.photos !== undefined || d.specificArea !== undefined,
    { message: "Provide at least one field to update", path: ["description"] }
);

const reasonSchema = z.object({
    reason: nonEmptyString("Reason", 3, 500),
});

const reopenClusterSchema = z.object({
    reason: nonEmptyString("Reason", 3, 500),
    photos: z.array(imageOrUrlSchema).max(6, "Maximum 6 photos allowed").optional().default([]),
});

const markContactedSchema = z.object({
    vendorType: nonEmptyString("Vendor type", 2, 50),
    vendorId: uuidSchema.optional().nullable(),
    vendorName: nonEmptyString("Vendor name", 2, 120),
    vendorPhone: phoneSchema,
    trade: nonEmptyString("Trade", 2, 100),
    visitDate: validDateSchema("Visit date").optional(),
    expectedCompletion: validDateSchema("Expected completion").optional(),
    notes: z.string().trim().max(1000).optional(),
    allowAdditionalVendor: z.boolean().optional(),
    clientVersion: z.coerce.number().int().min(0).optional(),
});

const workInProgressSchema = z.object({
    note: z.string().trim().max(1000).optional(),
    photos: z.array(imageOrUrlSchema).max(6).optional(),
    clientVersion: z.coerce.number().int().min(0).optional(),
});

const progressUpdateSchema = z.object({
    note: nonEmptyString("Progress note", 2, 1000),
    photos: z.array(imageOrUrlSchema).max(6).optional(),
    clientVersion: z.coerce.number().int().min(0).optional(),
});

const markSolvedSchema = z.object({
    note: z.string().trim().max(1000).optional(),
    completionNote: z.string().trim().max(1000).optional(),
    photos: z.array(imageOrUrlSchema).max(6).optional(),
    afterPhotos: z.array(imageOrUrlSchema).max(6).optional(),
    clientVersion: z.coerce.number().int().min(0).optional(),
}).refine(
    (d) => (Array.isArray(d.photos) && d.photos.length > 0) || (Array.isArray(d.afterPhotos) && d.afterPhotos.length > 0),
    { message: "At least one resolution photo is required", path: ["photos"] }
);

const costItemSchema = z.object({
    label: nonEmptyString("Cost item label", 1, 120).optional(),
    description: nonEmptyString("Cost item description", 1, 200).optional(),
    amountPaise: nonNegativeAmountSchema("Item amount").optional(),
    amount: nonNegativeAmountSchema("Item amount").optional(),
});

const recordCostSchema = z.object({
    items: z.array(costItemSchema).max(50).optional(),
    breakdown: z.array(costItemSchema).max(50).optional(),
    clientVersion: z.coerce.number().int().min(0).optional(),
}).refine(
    (d) => (Array.isArray(d.items) && d.items.length > 0) || (Array.isArray(d.breakdown) && d.breakdown.length > 0),
    { message: "At least one cost item is required", path: ["items"] }
);

const createComplaintPaymentOrderSchema = z.object({
    amountPaise: positiveAmountSchema("Payable amount").optional(),
});

const recordComplaintPaymentSchema = z.object({
    paymentMode: nonEmptyString("Payment mode", 2, 50),
    paidToVendor: nonEmptyString("Paid-to vendor name", 2, 120),
    receiptPhotoUrl: imageOrUrlSchema.optional().nullable(),
    amountPaise: positiveAmountSchema("Payment amount").optional(),
    referenceNumber: z.string().trim().max(120).optional(),
    razorpayOrderId: z.string().trim().min(1).optional(),
    razorpayPaymentId: z.string().trim().min(1).optional(),
    razorpaySignature: z.string().trim().min(1).optional(),
    clientVersion: z.coerce.number().int().min(0).optional(),
});

const outOfScopeSchema = z.object({
    reason: nonEmptyString("Reason", 3, 500).optional(),
    note: nonEmptyString("Note", 3, 500).optional(),
    clientVersion: z.coerce.number().int().min(0).optional(),
});

const overridePrioritySchema = z.object({
    priorityLevel: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"], {
        errorMap: () => ({ message: "Priority must be LOW, MEDIUM, HIGH, or CRITICAL" }),
    }),
    reason: z.string().trim().max(500).optional(),
});

const mergeClustersSchema = z.object({
    sourceClusterId: uuidSchema,
    targetClusterId: uuidSchema,
});

const splitClusterSchema = z.object({
    clusterId: uuidSchema,
    complaintIdToSplit: uuidSchema.optional(),
    complaintIds: z.array(uuidSchema).min(1, "Select at least one complaint to split").optional(),
}).refine(
    (d) => Boolean(d.complaintIdToSplit || (Array.isArray(d.complaintIds) && d.complaintIds.length > 0)),
    { message: "Select at least one complaint to split", path: ["complaintIdToSplit"] }
);

const registerCategoryProviderSchema = z.object({
    fullName: nonEmptyString("Full name", 2, 120).optional(),
    name: nonEmptyString("Full name", 2, 120).optional(),
    username: z.string().trim().min(3, "Username must be at least 3 characters").max(50),
    password: z.string().trim().min(6, "Password must be at least 6 characters").max(128),
    mobileNumber: phoneSchema.optional(),
    phone: phoneSchema.optional(),
    category: z.string().trim().max(60).optional(),
    serviceCategory: z.string().trim().max(60).optional(),
    societyId: uuidSchema.optional(),
    status: z.string().trim().max(20).optional(),
    isActive: z.boolean().optional(),
}).passthrough();

const updateCategoryProviderSchema = z.object({
    fullName: nonEmptyString("Full name", 2, 120).optional(),
    name: nonEmptyString("Full name", 2, 120).optional(),
    phone: phoneSchema.optional(),
    mobileNumber: phoneSchema.optional(),
    category: z.string().trim().max(60).optional(),
    status: z.string().trim().max(20).optional(),
    isActive: z.boolean().optional(),
}).passthrough();

const updateSlaConfigSchema = z.object({
    slaHours: positiveAmountSchema("SLA hours").optional(),
    slaMinutes: positiveAmountSchema("SLA minutes").optional(),
    warningBeforeMinutes: nonNegativeAmountSchema("Warning before minutes").optional(),
}).passthrough();

const correctAiCategorySchema = z.object({
    category: nonEmptyString("Category", 2, 80),
    reroute: z.boolean().optional(),
});

const createVendorSchema = z.object({
    name: nonEmptyString("Vendor name", 2, 120),
    phone: phoneSchema,
    trade: nonEmptyString("Trade", 2, 100),
    notes: z.string().trim().max(500).optional().default(""),
    visitRatePaise: nonNegativeAmountSchema("Visit rate").max(100000000).optional().default(0),
    isActive: z.boolean().optional().default(true),
});

const updateVendorSchema = z.object({
    name: nonEmptyString("Vendor name", 2, 120).optional(),
    phone: phoneSchema.optional(),
    trade: nonEmptyString("Trade", 2, 100).optional(),
    notes: z.string().trim().max(500).optional(),
    visitRatePaise: nonNegativeAmountSchema("Visit rate").max(100000000).optional(),
    isActive: z.boolean().optional(),
});

const clashCheckQuerySchema = z.object({
    vendorPhone: phoneSchema,
    visitDate: validDateSchema("Visit date"),
    currentClusterId: uuidSchema.optional(),
});

module.exports = {
    scopeCheckSchema,
    previewClassificationSchema,
    similarComplaintsSchema,
    submitComplaintSchema,
    rateComplaintSchema,
    editComplaintSchema,
    reasonSchema,
    reopenClusterSchema,
    markContactedSchema,
    workInProgressSchema,
    progressUpdateSchema,
    markSolvedSchema,
    recordCostSchema,
    createComplaintPaymentOrderSchema,
    recordComplaintPaymentSchema,
    outOfScopeSchema,
    overridePrioritySchema,
    mergeClustersSchema,
    splitClusterSchema,
    registerCategoryProviderSchema,
    updateCategoryProviderSchema,
    updateSlaConfigSchema,
    correctAiCategorySchema,
    createVendorSchema,
    updateVendorSchema,
    clashCheckQuerySchema,
};
