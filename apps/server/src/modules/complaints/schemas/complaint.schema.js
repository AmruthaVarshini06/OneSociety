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

const submitComplaintSchema = z.object({
    category: nonEmptyString("Category", 2, 100),
    location: locationSchema,
    description: nonEmptyString("Description", 5, 2000),
    photos: z.array(imageOrUrlSchema).max(6, "Maximum 6 photos allowed").optional().default([]),
    scopeLevel: z.string().trim().max(40).optional(),
    linkToClusterId: uuidSchema.optional().nullable(),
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
    photos: z.array(imageOrUrlSchema).min(1, "At least one resolution photo is required").max(6),
    clientVersion: z.coerce.number().int().min(0).optional(),
});

const recordCostSchema = z.object({
    items: z.array(
        z.object({
            label: nonEmptyString("Cost item label", 1, 120).optional(),
            description: nonEmptyString("Cost item description", 1, 200).optional(),
            amountPaise: nonNegativeAmountSchema("Item amount").optional(),
            amount: nonNegativeAmountSchema("Item amount").optional(),
        })
    ).min(1, "At least one cost item is required").max(50),
    clientVersion: z.coerce.number().int().min(0).optional(),
});

const recordComplaintPaymentSchema = z.object({
    paymentMode: nonEmptyString("Payment mode", 2, 50),
    paidToVendor: nonEmptyString("Paid-to vendor name", 2, 120),
    receiptPhotoUrl: imageOrUrlSchema.optional().nullable(),
    amountPaise: positiveAmountSchema("Payment amount").optional(),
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
    complaintIds: z.array(uuidSchema).min(1, "Select at least one complaint to split"),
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
    similarComplaintsSchema,
    submitComplaintSchema,
    editComplaintSchema,
    reasonSchema,
    reopenClusterSchema,
    markContactedSchema,
    workInProgressSchema,
    progressUpdateSchema,
    markSolvedSchema,
    recordCostSchema,
    recordComplaintPaymentSchema,
    outOfScopeSchema,
    overridePrioritySchema,
    mergeClustersSchema,
    splitClusterSchema,
    createVendorSchema,
    updateVendorSchema,
    clashCheckQuerySchema,
};
