"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConcurrencyConflictError = void 0;
exports.markIssueContacted = markIssueContacted;
exports.startWorkInProgress = startWorkInProgress;
exports.addProgressUpdate = addProgressUpdate;
exports.markIssueSolved = markIssueSolved;
exports.recordIssueCost = recordIssueCost;
exports.createComplaintRazorpayOrder = createComplaintRazorpayOrder;
exports.recordIssuePayment = recordIssuePayment;
exports.markIssueOutOfScope = markIssueOutOfScope;
exports.overrideIssuePriority = overrideIssuePriority;
exports.correctAiCategory = correctAiCategory;
exports.mergeClusters = mergeClusters;
exports.splitCluster = splitCluster;
exports.getPresidentDashboardMetrics = getPresidentDashboardMetrics;
exports.getPresidentReports = getPresidentReports;
const supabase_1 = require("../../../config/supabase");
const audit_service_1 = require("../../../shared/audit/audit.service");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const worker_routing_service_1 = require("./worker-routing.service");
const razorpay_adapter_1 = require("../../group-buying/payment/razorpay.adapter");
const { R3_CATEGORIES, CATEGORY_TO_ROLE, normalizeCategory } = require("../constants");

class ConcurrencyConflictError extends Error {
    constructor(message = 'This issue was updated from another device. Please refresh.') {
        super(message);
        this.name = 'ConcurrencyConflictError';
    }
}
exports.ConcurrencyConflictError = ConcurrencyConflictError;

async function notifyClusterResidents(clusterId, title, body, type, data = {}) {
    const res = await (0, supabase_1.query)(
        `SELECT DISTINCT resident_id FROM complaints WHERE cluster_id = $1 AND resident_id IS NOT NULL`,
        [clusterId]
    );
    for (const r of res.rows) {
        await (0, notification_service_1.sendNotification)(r.resident_id, title, body, type, clusterId, {
            module: 'complaints',
            clusterId,
            ...data,
        });
    }
}

async function markIssueContacted(clusterId, presidentId, societyId, dto) {
    const vendorEntry = {
        vendorType: dto.vendorType || 'LOCAL',
        vendorId: dto.vendorId || null,
        vendorName: dto.vendorName,
        vendorPhone: dto.vendorPhone,
        trade: dto.trade,
        visitDate: dto.visitDate || null,
        expectedCompletion: dto.expectedCompletion || null,
        notes: dto.notes || '',
        status: 'CONTACTED',
        contactedAt: new Date().toISOString(),
        assignedByPresident: true,
    };
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters
         SET status = 'CONTACTED',
             assigned_provider_name = $1,
             assigned_provider_phone = $2,
             assigned_provider_category = COALESCE($3, assigned_provider_category),
             assignment_mode = 'MANUAL_PRESIDENT',
             step1_auto_completed = FALSE,
             step1_completed_at = COALESCE(step1_completed_at, NOW()),
             step1_completed_by_mode = 'PRESIDENT_MANUAL',
             sla_status = CASE WHEN sla_status = 'ESCALATED' THEN 'MANUAL_ASSIGNED' ELSE 'MET' END,
             assigned_vendors_json = CASE
                 WHEN $4::boolean THEN COALESCE(assigned_vendors_json, '[]'::jsonb) || jsonb_build_array($5::jsonb)
                 ELSE jsonb_build_array($5::jsonb)
             END,
             version = COALESCE(version, 1) + 1,
             updated_at = NOW()
         WHERE id = $6 AND society_id = $7
         RETURNING *`,
        [
            dto.vendorName,
            dto.vendorPhone,
            dto.trade || null,
            Boolean(dto.allowAdditionalVendor),
            JSON.stringify(vendorEntry),
            clusterId,
            societyId,
        ]
    );
    const cluster = res.rows[0];
    if (!cluster)
        throw new Error('Issue not found');

    await (0, supabase_1.query)(
        `UPDATE complaint_provider_requests SET status = 'EXPIRED', responded_at = NOW() WHERE cluster_id = $1 AND status = 'PENDING'`,
        [clusterId]
    );

    await notifyClusterResidents(
        cluster.id,
        'Worker Manually Assigned by President',
        `${dto.vendorName} (${dto.trade}) has been assigned to "${cluster.title}".`,
        'COMPLAINT_MANUAL_ASSIGNED',
        { vendorName: dto.vendorName, trade: dto.trade }
    );

    (0, audit_service_1.log)(presidentId, societyId, 'ISSUE_CONTACTED_VENDOR', cluster.id, 'IssueCluster', {
        vendorName: dto.vendorName,
        trade: dto.trade,
        mode: 'PRESIDENT_MANUAL',
    });
    return {
        cluster: {
            ...cluster,
            _id: cluster.id,
            assignedVendors: cluster.assigned_vendors_json || [vendorEntry],
        },
    };
}

async function startWorkInProgress(clusterId, presidentId, societyId, dto) {
    const updateEntry = {
        note: dto.note || 'Work started on site',
        photos: Array.isArray(dto.photos) ? dto.photos : [],
        updatedAt: new Date().toISOString(),
        updatedBy: presidentId,
    };
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters
         SET status = 'IN_PROGRESS',
             work_started_at = COALESCE(work_started_at, NOW()),
             progress_updates = COALESCE(progress_updates, '[]'::jsonb) || jsonb_build_array($1::jsonb),
             version = COALESCE(version, 1) + 1,
             updated_at = NOW()
         WHERE id = $2 AND society_id = $3
         RETURNING *`,
        [JSON.stringify(updateEntry), clusterId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    await notifyClusterResidents(
        cluster.id,
        'Work Started on Your Complaint',
        `Repair work is now in progress for "${cluster.title}": ${updateEntry.note}`,
        'COMPLAINT_WORK_IN_PROGRESS'
    );
    return { ...cluster, _id: cluster.id };
}

async function addProgressUpdate(clusterId, presidentId, societyId, dto) {
    const updateEntry = {
        note: dto.note,
        photos: Array.isArray(dto.photos) ? dto.photos : [],
        updatedAt: new Date().toISOString(),
        updatedBy: presidentId,
    };
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters
         SET progress_updates = COALESCE(progress_updates, '[]'::jsonb) || jsonb_build_array($1::jsonb),
             version = COALESCE(version, 1) + 1,
             updated_at = NOW()
         WHERE id = $2 AND society_id = $3
         RETURNING *`,
        [JSON.stringify(updateEntry), clusterId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    await notifyClusterResidents(
        cluster.id,
        'Complaint Progress Update',
        `Update on "${cluster.title}": ${dto.note}`,
        'COMPLAINT_PROGRESS_UPDATE'
    );
    return { ...cluster, _id: cluster.id };
}

async function markIssueSolved(clusterId, presidentId, societyId, dto) {
    const photos = Array.isArray(dto.photos) ? dto.photos : (Array.isArray(dto.afterPhotos) ? dto.afterPhotos : []);
    const note = dto.note || dto.completionNote || 'Issue resolved';
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters
         SET status = 'SOLVED',
             solved_at = NOW(),
             work_completed_at = NOW(),
             after_photos = $1::jsonb,
             completion_note = $2,
             active_work_minutes = CASE
                 WHEN work_started_at IS NOT NULL THEN ROUND(GREATEST(0, EXTRACT(EPOCH FROM (NOW() - work_started_at)) / 60.0)::numeric, 2)
                 ELSE active_work_minutes
             END,
             total_resolution_minutes = ROUND(GREATEST(0, EXTRACT(EPOCH FROM (NOW() - created_at)) / 60.0)::numeric, 2),
             version = COALESCE(version, 1) + 1,
             updated_at = NOW()
         WHERE id = $3 AND society_id = $4
         RETURNING *`,
        [JSON.stringify(photos), note, clusterId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];

    await notifyClusterResidents(
        cluster.id,
        'Complaint Resolved — Please Rate',
        `"${cluster.title}" has been marked solved. You can now confirm the fix and rate the service (1–5 stars).`,
        'COMPLAINT_RESOLVED'
    );
    return { ...cluster, _id: cluster.id };
}

async function recordIssueCost(clusterId, presidentId, societyId, dto) {
    const items = Array.isArray(dto.items) ? dto.items : (Array.isArray(dto.breakdown) ? dto.breakdown : []);
    const totalPaise = items.reduce((sum, i) => sum + (Number(i?.amountPaise) || 0), 0);
    const isHighCostWarning = totalPaise > 500000;
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters
         SET cost_breakdown = $1::jsonb,
             version = COALESCE(version, 1) + 1,
             updated_at = NOW()
         WHERE id = $2 AND society_id = $3
         RETURNING *`,
        [JSON.stringify(items), clusterId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return {
        ...cluster,
        _id: cluster.id,
        cluster: { ...cluster, _id: cluster.id },
        isHighCostWarning,
        warningMessage: isHighCostWarning ? 'High repair cost (> Rs. 5,000). Ensure supporting invoice is archived.' : null,
    };
}

async function createComplaintRazorpayOrder(clusterId, societyId, amountPaiseOverride) {
    const cRes = await (0, supabase_1.query)(
        `SELECT id, cost_breakdown FROM issue_clusters WHERE id = $1 AND society_id = $2`,
        [clusterId, societyId]
    );
    if (cRes.rows.length === 0)
        throw new Error('Issue not found');
    const row = cRes.rows[0];
    const items = Array.isArray(row.cost_breakdown) ? row.cost_breakdown : [];
    const breakdownPaise = items.reduce((s, i) => s + (Number(i?.amountPaise) || 0), 0);
    const amountPaise = Number(amountPaiseOverride || breakdownPaise || 0);
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
        throw new Error('Payable amount must be greater than zero to create a Razorpay order.');
    }
    const order = await (0, razorpay_adapter_1.createRazorpayOrder)(amountPaise, `cmp-${String(clusterId).slice(0, 12)}`, 'INR');
    return {
        clusterId,
        amountPaise,
        orderId: order.id,
        currency: order.currency || 'INR',
        keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_sandbox',
        sandbox: !process.env.RAZORPAY_KEY_ID,
    };
}

async function recordIssuePayment(clusterId, presidentId, societyId, dto) {
    const isRazorpay = String(dto.paymentMode || '').toUpperCase().startsWith('RAZORPAY');
    if (isRazorpay) {
        if (!dto.razorpayOrderId || !dto.razorpayPaymentId || !dto.razorpaySignature) {
            throw new Error('Missing Razorpay order, payment, or signature details.');
        }
        const ok = (0, razorpay_adapter_1.verifyRazorpaySignature)(dto.razorpayOrderId, dto.razorpayPaymentId, dto.razorpaySignature);
        if (!ok) {
            throw new Error('Invalid Razorpay payment signature.');
        }
    }
    const paymentInfo = {
        isPaid: true,
        paidToVendor: dto.paidToVendor,
        amountPaise: dto.amountPaise ? Number(dto.amountPaise) : null,
        paymentMode: dto.paymentMode,
        referenceNumber: dto.referenceNumber || dto.razorpayPaymentId || '',
        razorpayOrderId: dto.razorpayOrderId || null,
        razorpayPaymentId: dto.razorpayPaymentId || null,
        receiptPhotoUrl: dto.receiptPhotoUrl || null,
        paidAt: new Date().toISOString(),
        recordedBy: presidentId,
    };
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters
         SET payment_info = $1::jsonb,
             version = COALESCE(version, 1) + 1,
             updated_at = NOW()
         WHERE id = $2 AND society_id = $3
         RETURNING *`,
        [JSON.stringify(paymentInfo), clusterId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return { ...cluster, _id: cluster.id };
}

async function markIssueOutOfScope(clusterId, presidentId, societyId, dto) {
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters SET status = 'OUT_OF_SCOPE', version = COALESCE(version, 1) + 1, updated_at = NOW() WHERE id = $1 AND society_id = $2 RETURNING *`,
        [clusterId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return { ...cluster, _id: cluster.id };
}

async function overrideIssuePriority(clusterId, presidentId, societyId, dto) {
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters SET priority = $1, version = COALESCE(version, 1) + 1, updated_at = NOW() WHERE id = $2 AND society_id = $3 RETURNING *`,
        [dto.priorityLevel, clusterId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return { ...cluster, _id: cluster.id };
}

async function correctAiCategory(clusterId, presidentId, societyId, newCategory, reroute = true) {
    const normalized = normalizeCategory(newCategory);
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters
         SET ai_corrected_category = $1,
             ai_corrected_by = $2,
             ai_corrected_at = NOW(),
             version = COALESCE(version, 1) + 1,
             updated_at = NOW()
         WHERE id = $3 AND society_id = $4
         RETURNING *`,
        [normalized, presidentId, clusterId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    let routing = null;
    if (reroute && !cluster.assigned_provider_user_id && ['NEW', 'REOPENED'].includes(cluster.status)) {
        await (0, supabase_1.query)(
            `UPDATE complaint_provider_requests SET status = 'EXPIRED', responded_at = NOW() WHERE cluster_id = $1 AND status = 'PENDING'`,
            [clusterId]
        );
        const compRes = await (0, supabase_1.query)(`SELECT * FROM complaints WHERE cluster_id = $1 ORDER BY created_at ASC LIMIT 1`, [clusterId]);
        routing = await (0, worker_routing_service_1.routeComplaintToCategoryWorkers)(cluster, compRes.rows[0], {
            category: normalized,
            workerRole: CATEGORY_TO_ROLE[normalized],
            priority: cluster.priority,
            severity: cluster.ai_severity,
        });
    }
    return { cluster, correctedCategory: normalized, routing };
}

async function mergeClusters(sourceClusterId, targetClusterId, presidentId, societyId) {
    const res = await (0, supabase_1.query)('SELECT * FROM issue_clusters WHERE id = $1 AND society_id = $2', [targetClusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Target issue not found');
    const source = await (0, supabase_1.query)('DELETE FROM issue_clusters WHERE id = $1 AND society_id = $2 RETURNING id', [sourceClusterId, societyId]);
    if (source.rows.length === 0)
        throw new Error('Source issue not found');
    return { targetCluster: res.rows[0] };
}

async function splitCluster(clusterId, complaintIdToSplit, presidentId, societyId) {
    const res = await (0, supabase_1.query)('SELECT * FROM issue_clusters WHERE id = $1 AND society_id = $2', [clusterId, societyId]);
    return { originalCluster: res.rows[0] };
}

async function getPresidentDashboardMetrics(societyId) {
    const [clustersRes, ratingsRes] = await Promise.all([
        (0, supabase_1.query)(`SELECT * FROM issue_clusters WHERE society_id = $1`, [societyId]),
        (0, supabase_1.query)(`SELECT * FROM complaint_ratings WHERE society_id = $1`, [societyId]),
    ]);
    const rows = clustersRes.rows;
    const ratings = ratingsRes.rows;

    const totalIssuesCount = rows.length;
    const solvedRows = rows.filter((r) => ['SOLVED', 'CLOSED'].includes(r.status));
    const pendingRows = rows.filter((r) => !['SOLVED', 'CLOSED', 'OUT_OF_SCOPE'].includes(r.status));
    const overdueRows = rows.filter(
        (r) =>
            r.sla_status === 'ESCALATED' ||
            r.sla_status === 'OVERDUE' ||
            (!r.assigned_provider_user_id && r.sla_deadline_at && new Date(r.sla_deadline_at).getTime() < Date.now() && ['NEW', 'REOPENED'].includes(r.status))
    );

    let totalSpentThisMonthPaise = 0;
    const now = new Date();
    for (const r of rows) {
        const items = Array.isArray(r.cost_breakdown) ? r.cost_breakdown : [];
        const created = new Date(r.created_at);
        if (created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear()) {
            totalSpentThisMonthPaise += items.reduce((s, i) => s + (Number(i?.amountPaise) || 0), 0);
        }
    }

    const withResolution = rows.filter((r) => r.total_resolution_minutes !== null && r.total_resolution_minutes !== undefined);
    const avgResolutionMinutes = withResolution.length > 0
        ? Math.round((withResolution.reduce((s, r) => s + Number(r.total_resolution_minutes), 0) / withResolution.length) * 100) / 100
        : 0;
    const avgSolvingTimeDays = avgResolutionMinutes > 0
        ? Math.round((avgResolutionMinutes / 1440) * 100) / 100
        : 0;
    const avgRating = ratings.length > 0
        ? Math.round((ratings.reduce((s, r) => s + Number(r.rating), 0) / ratings.length) * 100) / 100
        : null;

    const categoryStats = {};
    for (const cat of R3_CATEGORIES) {
        const catRows = rows.filter((r) => normalizeCategory(r.ai_corrected_category || r.ai_category || r.category) === cat);
        const catResRows = catRows.filter((r) => r.total_resolution_minutes !== null && r.total_resolution_minutes !== undefined);
        const catActiveRows = catRows.filter((r) => r.active_work_minutes !== null && r.active_work_minutes !== undefined);
        const catRatings = ratings.filter((rt) => normalizeCategory(rt.category) === cat);
        const avgResMin = catResRows.length > 0
            ? Math.round((catResRows.reduce((s, r) => s + Number(r.total_resolution_minutes), 0) / catResRows.length) * 100) / 100
            : null;
        const avgActMin = catActiveRows.length > 0
            ? Math.round((catActiveRows.reduce((s, r) => s + Number(r.active_work_minutes), 0) / catActiveRows.length) * 100) / 100
            : null;
        categoryStats[cat] = {
            category: cat,
            total: catRows.length,
            resolved: catRows.filter((r) => ['SOLVED', 'CLOSED'].includes(r.status)).length,
            pending: catRows.filter((r) => !['SOLVED', 'CLOSED', 'OUT_OF_SCOPE'].includes(r.status)).length,
            avgResolutionMinutes: avgResMin,
            avgResolutionHours: avgResMin !== null ? Math.round((avgResMin / 60) * 100) / 100 : null,
            avgActiveWorkMinutes: avgActMin,
            avgActiveWorkHours: avgActMin !== null ? Math.round((avgActMin / 60) * 100) / 100 : null,
            avgRating: catRatings.length > 0
                ? Math.round((catRatings.reduce((s, rt) => s + Number(rt.rating), 0) / catRatings.length) * 100) / 100
                : null,
            ratingCount: catRatings.length,
        };
    }

    return {
        totalIssuesCount,
        totalOpenIssues: pendingRows.length,
        newCount: rows.filter((r) => r.status === 'NEW').length,
        contactedCount: rows.filter((r) => r.status === 'CONTACTED').length,
        inProgressCount: rows.filter((r) => r.status === 'IN_PROGRESS').length,
        solvedCount: solvedRows.length,
        overdueCount: overdueRows.length,
        pastTargetTimeCount: overdueRows.length,
        highPriorityCount: rows.filter((r) => r.priority === 'HIGH' || r.priority === 'CRITICAL').length,
        totalSpentThisMonthPaise,
        avgResolutionMinutes,
        avgResolutionHours: avgResolutionMinutes > 0 ? Math.round((avgResolutionMinutes / 60) * 100) / 100 : 0,
        avgSolvingTimeDays,
        avgRating,
        ratingCount: ratings.length,
        categoryStats,
    };
}

async function getPresidentReports(societyId) {
    const [clustersRes, complaintsRes, ratingsRes, providers] = await Promise.all([
        (0, supabase_1.query)(`SELECT * FROM issue_clusters WHERE society_id = $1`, [societyId]),
        (0, supabase_1.query)(`SELECT * FROM complaints WHERE society_id = $1`, [societyId]),
        (0, supabase_1.query)(`SELECT * FROM complaint_ratings WHERE society_id = $1`, [societyId]),
        (0, worker_routing_service_1.listCategoryServiceProviders)(societyId),
    ]);
    const rows = clustersRes.rows;
    const ratings = ratingsRes.rows;
    const total = rows.length;
    const solved = rows.filter((r) => ['SOLVED', 'CLOSED'].includes(r.status));
    const reopened = rows.filter((r) => (Array.isArray(r.reopen_history) && r.reopen_history.length > 0) || r.status === 'REOPENED');
    const reopenRatePercent = total > 0 ? Math.round((reopened.length / total) * 1000) / 10 : 0;

    const withRes = rows.filter((r) => r.total_resolution_minutes !== null && r.total_resolution_minutes !== undefined);
    const avgResolutionHours = withRes.length > 0
        ? Math.round((withRes.reduce((s, r) => s + Number(r.total_resolution_minutes), 0) / withRes.length / 60) * 100) / 100
        : 0;
    const avgResolutionDays = Math.round((avgResolutionHours / 24) * 100) / 100;

    const metSlaCount = rows.filter((r) => r.sla_status === 'MET').length;
    const slaTracked = rows.filter((r) => ['MET', 'ESCALATED', 'OVERDUE', 'MANUAL_ASSIGNED'].includes(r.sla_status)).length;
    const resolvedWithinSlaPercent = slaTracked > 0 ? Math.round((metSlaCount / slaTracked) * 100) : 0;

    const spendingByCategory = {};
    const byCategory = {};
    const categoryResolutionStats = [];
    const byBlock = {};

    for (const r of rows) {
        const cat = normalizeCategory(r.ai_corrected_category || r.ai_category || r.category);
        byCategory[cat] = (byCategory[cat] || 0) + 1;
        const items = Array.isArray(r.cost_breakdown) ? r.cost_breakdown : [];
        const costPaise = items.reduce((s, i) => s + (Number(i?.amountPaise) || 0), 0);
        if (costPaise > 0) {
            spendingByCategory[cat] = (spendingByCategory[cat] || 0) + costPaise;
        }
        const blockMatch = String(r.location || '').match(/Block\s+([A-Z])/i) || String(r.location || '').match(/\(([A-Z])\)/);
        const blockKey = blockMatch ? blockMatch[1].toUpperCase() : 'Common';
        byBlock[blockKey] = (byBlock[blockKey] || 0) + 1;
    }

    for (const cat of R3_CATEGORIES) {
        const catRows = rows.filter((r) => normalizeCategory(r.ai_corrected_category || r.ai_category || r.category) === cat);
        const catRes = catRows.filter((r) => r.total_resolution_minutes !== null && r.total_resolution_minutes !== undefined);
        const catAct = catRows.filter((r) => r.active_work_minutes !== null && r.active_work_minutes !== undefined);
        const catRat = ratings.filter((rt) => normalizeCategory(rt.category) === cat);
        const avgResMins = catRes.length > 0 ? catRes.reduce((s, r) => s + Number(r.total_resolution_minutes), 0) / catRes.length : null;
        const avgActMins = catAct.length > 0 ? catAct.reduce((s, r) => s + Number(r.active_work_minutes), 0) / catAct.length : null;
        categoryResolutionStats.push({
            category: cat,
            totalComplaints: catRows.length,
            resolvedCount: catRows.filter((r) => ['SOLVED', 'CLOSED'].includes(r.status)).length,
            pendingCount: catRows.filter((r) => !['SOLVED', 'CLOSED', 'OUT_OF_SCOPE'].includes(r.status)).length,
            overdueCount: catRows.filter((r) => ['ESCALATED', 'OVERDUE'].includes(r.sla_status)).length,
            avgResolutionMinutes: avgResMins !== null ? Math.round(avgResMins * 100) / 100 : null,
            avgResolutionHours: avgResMins !== null ? Math.round((avgResMins / 60) * 100) / 100 : null,
            avgActiveWorkMinutes: avgActMins !== null ? Math.round(avgActMins * 100) / 100 : null,
            avgActiveWorkHours: avgActMins !== null ? Math.round((avgActMins / 60) * 100) / 100 : null,
            avgRating: catRat.length > 0 ? Math.round((catRat.reduce((s, x) => s + Number(x.rating), 0) / catRat.length) * 100) / 100 : null,
            ratingCount: catRat.length,
        });
    }

    const areaMap = new Map();
    for (const c of complaintsRes.rows) {
        const key = `${c.location}|${normalizeCategory(c.ai_category || c.category)}`;
        const prev = areaMap.get(key) || { area: c.location, category: normalizeCategory(c.ai_category || c.category), count: 0 };
        prev.count += 1;
        areaMap.set(key, prev);
    }
    const repeatProblemAreas = [...areaMap.values()].filter((a) => a.count >= 2).sort((a, b) => b.count - a.count);

    const vendorPerformance = providers.map((p) => ({
        providerUserId: p.userId,
        vendor: p.fullName,
        category: p.category,
        jobs: p.jobsCompleted,
        activeJobs: p.activeJobs,
        avgDaysToSolve: p.avgResolutionHours !== null ? Math.round((p.avgResolutionHours / 24) * 100) / 100 : 0,
        avgResolutionHours: p.avgResolutionHours,
        avgRating: p.avgRating,
        ratingCount: p.ratingCount,
        reopenRate: 0,
    }));

    return {
        summary: 'Real-time complaints, SLA, resolution time & rating analytics',
        totalComplaints: complaintsRes.rows.length,
        totalIssues: total,
        resolvedCount: solved.length,
        pendingCount: rows.filter((r) => !['SOLVED', 'CLOSED', 'OUT_OF_SCOPE'].includes(r.status)).length,
        overdueCount: rows.filter((r) => ['ESCALATED', 'OVERDUE'].includes(r.sla_status)).length,
        reopenRatePercent,
        resolvedWithinSlaPercent,
        avgResolutionHours,
        avgResolutionDays,
        repeatProblemAreas,
        spendingByCategory,
        byCategory,
        byBlock,
        categoryResolutionStats,
        vendorPerformance,
        avgRating: ratings.length > 0 ? Math.round((ratings.reduce((s, r) => s + Number(r.rating), 0) / ratings.length) * 100) / 100 : null,
        totalRatings: ratings.length,
    };
}
