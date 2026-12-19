"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ComplaintScopeError = void 0;
exports.getSimilarComplaints = getSimilarComplaints;
exports.submitComplaint = submitComplaint;
exports.getComplaintsFeed = getComplaintsFeed;
exports.getClusterDetails = getClusterDetails;
exports.editOwnComplaint = editOwnComplaint;
exports.withdrawOwnComplaint = withdrawOwnComplaint;
exports.reopenIssue = reopenIssue;
exports.confirmIssueFixed = confirmIssueFixed;
exports.hideSpamComplaint = hideSpamComplaint;
exports.submitComplaintRating = submitComplaintRating;
const supabase_1 = require("../../../config/supabase");
const scope_checker_1 = require("../ai/scope-checker");
const complaint_classifier_1 = require("../ai/complaint-classifier");
const similarity_matcher_1 = require("../ai/similarity-matcher");
const worker_routing_service_1 = require("./worker-routing.service");
const sla_service_1 = require("./sla.service");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const audit_service_1 = require("../../../shared/audit/audit.service");
const { normalizeCategory } = require("../constants");

class ComplaintScopeError extends Error {
    suggestServiceHub;
    serviceHubCategorySlug;
    constructor(message, suggestServiceHub = false, serviceHubCategorySlug) {
        super(message);
        this.name = 'ComplaintScopeError';
        this.suggestServiceHub = suggestServiceHub;
        this.serviceHubCategorySlug = serviceHubCategorySlug;
    }
}
exports.ComplaintScopeError = ComplaintScopeError;

function computeCostTotalPaise(costBreakdown) {
    if (!Array.isArray(costBreakdown))
        return 0;
    return costBreakdown.reduce((sum, item) => sum + (Number(item?.amountPaise) || 0), 0);
}

async function getSimilarComplaints(societyId, category, block, specificArea, description) {
    const res = await (0, supabase_1.query)(
        `SELECT ic.*,
                COALESCE(cnt.report_count, 1)::int AS report_count,
                first_c.description AS first_description
         FROM issue_clusters ic
         LEFT JOIN (
             SELECT cluster_id, COUNT(*)::int AS report_count
             FROM complaints
             GROUP BY cluster_id
         ) cnt ON cnt.cluster_id = ic.id
         LEFT JOIN LATERAL (
             SELECT description
             FROM complaints
             WHERE cluster_id = ic.id
             ORDER BY created_at ASC
             LIMIT 1
         ) first_c ON TRUE
         WHERE ic.society_id = $1
           AND UPPER(ic.status) IN ('NEW', 'CONTACTED', 'IN_PROGRESS', 'REOPENED')`,
        [societyId]
    );
    const aiResult = (0, complaint_classifier_1.classifyComplaint)({
        title: specificArea || '',
        description: description || '',
        location: block && block !== 'NONE' ? `Block ${block}` : '',
        existingCategory: '',
    });
    // Prefer AI-detected category when the description carries real domain signal,
    // so stale/default dropdown values (e.g. "Lift") never pull unrelated issues.
    const targetCategory = aiResult.category !== 'Other' && aiResult.confidence >= 0.45
        ? aiResult.category
        : normalizeCategory(category || aiResult.category);

    const existingClusters = res.rows.map((r) => ({
        _id: r.id,
        clusterNumber: r.id.slice(0, 8),
        title: r.title,
        category: r.category,
        aiCategory: r.ai_corrected_category || r.ai_category || r.category,
        location: r.location || '',
        specificArea: r.location || r.title || '',
        description: r.first_description || '',
        status: r.status,
        reportCount: Number(r.report_count) || 1,
        priorityLevel: r.priority || 'MEDIUM',
    }));

    return (0, similarity_matcher_1.findSimilarClusters)(
        targetCategory,
        block,
        specificArea,
        description,
        existingClusters
    );
}

async function submitComplaint(dto) {
    const locationStr = `${dto.location.specificArea}${dto.location.block ? ` (${dto.location.block})` : ''}`;
    const scopeResult = (0, scope_checker_1.checkComplaintScope)(dto.description, dto.location.specificArea, dto.category || 'Other');

    // Run AI Classification (title + description + location)
    const complaintTitle = (dto.title && String(dto.title).trim()) || '';
    const aiResult = (0, complaint_classifier_1.classifyComplaint)({
        title: complaintTitle,
        description: dto.description,
        location: locationStr,
        existingCategory: dto.category || '',
    });

    // Determine effective SLA for the AI-predicted category (defaults to 24 hours)
    const slaConfig = await (0, sla_service_1.getCategorySla)(dto.societyId, aiResult.category);
    const slaMinutes = Number(slaConfig.slaMinutes) || 1440;
    const slaHours = Number(slaConfig.slaHours) || 24;
    const slaDeadlineAt = new Date(Date.now() + slaMinutes * 60 * 1000);

    const displayCategory = dto.category && dto.category !== 'AUTO' ? dto.category : aiResult.category;
    let clusterId = dto.linkToClusterId;
    let cluster;
    let isNewCluster = false;

    if (clusterId) {
        const existingRes = await (0, supabase_1.query)(
            'SELECT * FROM issue_clusters WHERE id = $1 AND society_id = $2',
            [clusterId, dto.societyId]
        );
        if (existingRes.rows.length === 0) {
            throw new Error('Issue not found');
        }
        cluster = existingRes.rows[0];
    } else {
        isNewCluster = true;
        const clusterTitle = complaintTitle || `${aiResult.category} - ${locationStr}`;
        const cRes = await (0, supabase_1.query)(
            `INSERT INTO issue_clusters (
                society_id, title, category, location, priority, status,
                ai_category, ai_confidence, ai_severity, ai_reason,
                scope_status, sla_hours, sla_minutes, sla_deadline_at, sla_status, assignment_mode
             )
             VALUES ($1, $2, $3, $4, $5, 'NEW', $6, $7, $8, $9, $10, $11, $12, $13, 'PENDING', 'NONE')
             RETURNING *`,
            [
                dto.societyId,
                clusterTitle,
                displayCategory,
                locationStr,
                aiResult.priority,
                aiResult.category,
                aiResult.confidence,
                aiResult.severity,
                aiResult.reason,
                scopeResult.scopeStatus,
                slaHours,
                slaMinutes,
                slaDeadlineAt.toISOString(),
            ]
        );
        cluster = cRes.rows[0];
        clusterId = cluster.id;
    }

    const compRes = await (0, supabase_1.query)(
        `INSERT INTO complaints (
            society_id, cluster_id, resident_id, flat_code, category, location, description, photos,
            title, ai_category, ai_confidence, ai_severity, ai_priority, scope_status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING *`,
        [
            dto.societyId,
            clusterId,
            dto.residentId,
            dto.residentFlatCode,
            displayCategory,
            locationStr,
            dto.description,
            JSON.stringify(dto.photos || []),
            complaintTitle || cluster.title,
            aiResult.category,
            aiResult.confidence,
            aiResult.severity,
            aiResult.priority,
            scopeResult.scopeStatus,
        ]
    );
    const comp = compRes.rows[0];

    await (0, notification_service_1.sendNotification)(
        dto.residentId,
        'Complaint Submitted & AI Classified',
        `Your complaint "${cluster.title}" was classified as ${aiResult.category} (${Math.round(aiResult.confidence * 100)}% confidence, ${aiResult.priority} priority).`,
        'COMPLAINT_SUBMITTED',
        clusterId,
        {
            module: 'complaints',
            clusterId,
            complaintId: comp.id,
            aiCategory: aiResult.category,
            confidence: aiResult.confidence,
            priority: aiResult.priority,
            slaDeadlineAt: cluster.sla_deadline_at,
        }
    );

    let routingResult = { category: aiResult.category, workerRole: aiResult.workerRole, notifiedCount: 0, notifiedWorkerIds: [] };
    if (isNewCluster || !cluster.assigned_provider_user_id) {
        routingResult = await (0, worker_routing_service_1.routeComplaintToCategoryWorkers)(cluster, comp, aiResult);
    }

    (0, audit_service_1.log)(dto.residentId, dto.societyId, 'COMPLAINT_SUBMITTED', comp.id, 'Complaint', {
        clusterId,
        category: displayCategory,
        aiCategory: aiResult.category,
        confidence: aiResult.confidence,
        routedWorkers: routingResult.notifiedCount,
    });

    return {
        complaint: {
            _id: comp.id,
            id: comp.id,
            complaintNumber: comp.id.slice(0, 8),
            title: comp.title,
            category: comp.category,
            aiCategory: aiResult.category,
            aiConfidence: aiResult.confidence,
            aiSeverity: aiResult.severity,
            aiPriority: aiResult.priority,
            description: comp.description,
            photos: comp.photos,
            status: 'NEW',
        },
        cluster: {
            _id: cluster.id,
            id: cluster.id,
            clusterNumber: cluster.id.slice(0, 8),
            title: cluster.title,
            category: cluster.category,
            aiCategory: cluster.ai_category,
            aiConfidence: Number(cluster.ai_confidence || aiResult.confidence),
            aiSeverity: cluster.ai_severity,
            aiReason: cluster.ai_reason,
            status: cluster.status,
            priorityLevel: cluster.priority,
            slaHours: Number(cluster.sla_hours || slaHours),
            slaMinutes: Number(cluster.sla_minutes || slaMinutes),
            slaDeadlineAt: cluster.sla_deadline_at,
            slaStatus: cluster.sla_status,
        },
        aiClassification: aiResult,
        routing: routingResult,
        scopeAnalysis: scopeResult,
    };
}

function categoryPatterns(cat) {
    const c = String(cat || '').toLowerCase();
    if (c.includes('lift'))
        return ['%lift%'];
    if (c.includes('water'))
        return ['%water%'];
    if (c.includes('electric'))
        return ['%electric%'];
    if (c.includes('drain') || c.includes('plumb'))
        return ['%drain%', '%plumb%', '%water%'];
    if (c.includes('secur'))
        return ['%secur%'];
    if (c.includes('clean') || c.includes('garb') || c.includes('housekeep'))
        return ['%clean%', '%garb%', '%housekeep%'];
    if (c.includes('park'))
        return ['%park%'];
    if (c.includes('garden') || c.includes('landscap'))
        return ['%garden%', '%landscap%'];
    if (c.includes('fire'))
        return ['%fire%'];
    if (c.includes('structur'))
        return ['%structur%'];
    if (c.includes('clubhouse') || c.includes('gym') || c.includes('pool') || c.includes('play'))
        return ['%clubhouse%', '%gym%', '%pool%', '%play%'];
    return [`%${c}%`];
}

async function getComplaintsFeed(societyId, filters) {
    let sql = `SELECT ic.*, v.name AS assigned_vendor_name,
                      COALESCE(cnt.report_count, 1)::int AS report_count,
                      COALESCE(cnt.resident_count, 1)::int AS resident_count,
                      first_c.flat_code AS first_flat_code,
                      first_c.description AS first_description,
                      first_c.photos AS first_photos,
                      COALESCE(ru.full_name, ru.username) AS resident_name,
                      rat.avg_rating,
                      rat.rating_count
               FROM issue_clusters ic
               LEFT JOIN vendors v ON ic.assigned_vendor_id = v.id
               LEFT JOIN (
                   SELECT cluster_id, COUNT(*) AS report_count, COUNT(DISTINCT resident_id) AS resident_count
                   FROM complaints
                   GROUP BY cluster_id
               ) cnt ON cnt.cluster_id = ic.id
               LEFT JOIN LATERAL (
                   SELECT resident_id, flat_code, description, photos
                   FROM complaints
                   WHERE cluster_id = ic.id
                   ORDER BY created_at ASC
                   LIMIT 1
               ) first_c ON TRUE
               LEFT JOIN users ru ON ru.id = first_c.resident_id
               LEFT JOIN (
                   SELECT cluster_id, ROUND(AVG(rating)::numeric, 2) AS avg_rating, COUNT(*)::int AS rating_count
                   FROM complaint_ratings
                   GROUP BY cluster_id
               ) rat ON rat.cluster_id = ic.id
               WHERE ic.society_id = $1`;
    const params = [societyId];
    if (filters.status && filters.status !== 'ALL') {
        params.push(filters.status);
        sql += ` AND UPPER(ic.status) = UPPER($${params.length})`;
    }
    if (filters.category && filters.category !== 'ALL') {
        const pats = categoryPatterns(filters.category);
        const clauses = pats.map((p) => {
            params.push(p);
            return `(ic.category ILIKE $${params.length} OR COALESCE(ic.ai_corrected_category, ic.ai_category, '') ILIKE $${params.length})`;
        });
        sql += ` AND (${clauses.join(' OR ')})`;
    }
    if (filters.block && filters.block !== 'ALL') {
        const b = String(filters.block).trim();
        params.push(`%Block ${b}%`);
        const bIdx = params.length;
        params.push(`%(${b})%`);
        const pIdx = params.length;
        sql += ` AND (ic.location ILIKE $${bIdx} OR ic.title ILIKE $${bIdx} OR ic.location ILIKE $${pIdx} OR ic.title ILIKE $${pIdx})`;
    }
    if (filters.myComplaintsOnly && filters.residentId) {
        params.push(filters.residentId);
        sql += ` AND EXISTS (SELECT 1 FROM complaints comp WHERE comp.cluster_id = ic.id AND comp.resident_id = $${params.length})`;
    }
    if (filters.search && String(filters.search).trim()) {
        params.push(`%${String(filters.search).trim()}%`);
        const sIdx = params.length;
        sql += ` AND (ic.title ILIKE $${sIdx} OR ic.location ILIKE $${sIdx} OR ic.category ILIKE $${sIdx} OR COALESCE(ic.ai_category, '') ILIKE $${sIdx})`;
    }
    sql += ` ORDER BY CASE UPPER(COALESCE(ic.priority, 'MEDIUM'))
        WHEN 'CRITICAL' THEN 1
        WHEN 'HIGH' THEN 2
        WHEN 'MEDIUM' THEN 3
        WHEN 'LOW' THEN 4
        ELSE 5
    END ASC, ic.created_at DESC`;
    const res = await (0, supabase_1.query)(sql, params);
    return res.rows.map((c) => {
        const priorityScore = c.priority === 'CRITICAL' ? 95 : c.priority === 'HIGH' ? 85 : c.priority === 'MEDIUM' ? 70 : 45;
        const costsTotalPaise = computeCostTotalPaise(c.cost_breakdown);
        const paymentInfo = c.payment_info && typeof c.payment_info === 'object' ? c.payment_info : {};
        return {
            _id: c.id,
            id: c.id,
            clusterNumber: c.id.slice(0, 8),
            title: c.title,
            category: c.category,
            aiCategory: c.ai_corrected_category || c.ai_category || normalizeCategory(c.category),
            aiConfidence: c.ai_confidence !== null && c.ai_confidence !== undefined ? Number(c.ai_confidence) : null,
            aiSeverity: c.ai_severity || null,
            aiReason: c.ai_reason || null,
            location: { specificArea: c.location },
            flatCode: c.first_flat_code || null,
            residentName: c.resident_name || null,
            status: c.status || 'NEW',
            priorityLevel: c.priority || 'MEDIUM',
            priorityScore,
            priorityReason: c.ai_reason || null,
            reportCount: Number(c.report_count) || 1,
            affectedResidentsCount: Number(c.resident_count) || 1,
            firstReportedAt: c.created_at,
            daysOpen: Math.max(0, Math.floor((Date.now() - new Date(c.created_at).getTime()) / 86400000)),
            photos: Array.isArray(c.first_photos) ? c.first_photos : [],
            description: c.first_description || c.title,
            reportersCount: Number(c.resident_count) || 1,
            assignedVendorsCount: (c.assigned_vendor_id || c.assigned_provider_user_id) ? 1 : 0,
            assignedVendorName: c.assigned_provider_name || c.assigned_vendor_name || undefined,
            assignedProviderName: c.assigned_provider_name || null,
            assignedProviderPhone: c.assigned_provider_phone || null,
            assignedProviderCategory: c.assigned_provider_category || null,
            acceptedAt: c.accepted_at || null,
            assignmentMode: c.assignment_mode || 'NONE',
            step1AutoCompleted: Boolean(c.step1_auto_completed),
            step1CompletedAt: c.step1_completed_at || null,
            slaHours: c.sla_hours !== null ? Number(c.sla_hours) : 24,
            slaDeadlineAt: c.sla_deadline_at || null,
            slaStatus: c.sla_status || 'PENDING',
            slaEscalatedAt: c.sla_escalated_at || null,
            workStartedAt: c.work_started_at || null,
            workCompletedAt: c.work_completed_at || null,
            solvedAt: c.solved_at || null,
            activeWorkMinutes: c.active_work_minutes !== null ? Number(c.active_work_minutes) : null,
            totalResolutionMinutes: c.total_resolution_minutes !== null ? Number(c.total_resolution_minutes) : null,
            avgRating: c.rating_count > 0 ? Number(c.avg_rating) : null,
            ratingCount: Number(c.rating_count) || 0,
            costsTotalPaise,
            isPaid: Boolean(paymentInfo.isPaid),
        };
    });
}

async function getClusterDetails(clusterId, societyId, isPresident, viewerUserId) {
    const cRes = await (0, supabase_1.query)(
        `SELECT ic.*, v.name AS vendor_name, v.service_type AS vendor_trade, v.phone AS vendor_phone
         FROM issue_clusters ic
         LEFT JOIN vendors v ON ic.assigned_vendor_id = v.id
         WHERE ic.id = $1 AND ic.society_id = $2`,
        [clusterId, societyId]
    );
    if (cRes.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = cRes.rows[0];

    const [compsRes, ratingsRes, workerReqRes] = await Promise.all([
        (0, supabase_1.query)(
            `SELECT c.*, COALESCE(u.full_name, u.username) AS resident_name,
                    u.username AS resident_username,
                    u.phone AS resident_phone,
                    u.email AS resident_email
             FROM complaints c
             LEFT JOIN users u ON u.id = c.resident_id
             WHERE c.cluster_id = $1
             ORDER BY c.created_at ASC`,
            [clusterId]
        ),
        (0, supabase_1.query)(
            `SELECT r.*, COALESCE(u.full_name, u.username) AS resident_name
             FROM complaint_ratings r
             LEFT JOIN users u ON u.id = r.resident_id
             WHERE r.cluster_id = $1
             ORDER BY r.created_at DESC`,
            [clusterId]
        ),
        isPresident
            ? (0, supabase_1.query)(
                `SELECT cpr.*, COALESCE(u.full_name, u.username) AS worker_name, u.phone AS worker_phone
                 FROM complaint_provider_requests cpr
                 JOIN users u ON u.id = cpr.provider_user_id
                 WHERE cpr.cluster_id = $1
                 ORDER BY cpr.responded_at DESC NULLS LAST, cpr.created_at ASC`,
                [clusterId]
            )
            : Promise.resolve({ rows: [] }),
    ]);

    const uniqueResidents = new Set(compsRes.rows.map((r) => String(r.resident_id || '')).filter(Boolean)).size;
    const priorityScore = cluster.priority === 'CRITICAL' ? 95 : cluster.priority === 'HIGH' ? 85 : cluster.priority === 'MEDIUM' ? 75 : 50;
    const isReporter = compsRes.rows.some((c) => c.resident_id === viewerUserId);

    let assignedVendors = Array.isArray(cluster.assigned_vendors_json) ? cluster.assigned_vendors_json : [];
    if (assignedVendors.length === 0 && cluster.assigned_provider_name) {
        assignedVendors = [{
            vendorType: 'CATEGORY_WORKER',
            vendorId: cluster.assigned_provider_user_id,
            vendorName: cluster.assigned_provider_name,
            trade: cluster.assigned_provider_category || cluster.ai_category || cluster.category,
            vendorPhone: (isPresident || isReporter) ? cluster.assigned_provider_phone : undefined,
            status: cluster.status === 'SOLVED' || cluster.status === 'CLOSED' ? 'COMPLETED' : 'ASSIGNED',
            contactedAt: cluster.accepted_at || cluster.step1_completed_at || cluster.created_at,
            acceptedAutomatically: Boolean(cluster.step1_auto_completed),
        }];
    } else if (assignedVendors.length === 0 && cluster.vendor_name) {
        assignedVendors = [{
            vendorName: cluster.vendor_name,
            trade: cluster.vendor_trade || cluster.category,
            vendorPhone: isPresident ? cluster.vendor_phone : undefined,
            vendorType: 'LOCAL_VENDOR',
            status: cluster.status === 'SOLVED' ? 'COMPLETED' : 'ASSIGNED',
            contactedAt: cluster.created_at,
        }];
    }

    const breakdown = Array.isArray(cluster.cost_breakdown) ? cluster.cost_breakdown : [];
    const totalAmountPaise = computeCostTotalPaise(breakdown);
    const paymentInfo = cluster.payment_info && typeof cluster.payment_info === 'object' ? cluster.payment_info : {};
    const ratings = ratingsRes.rows.map((r) => ({
        id: r.id,
        residentId: r.resident_id,
        residentName: r.resident_name || 'Resident',
        providerUserId: r.provider_user_id,
        category: r.category,
        rating: Number(r.rating),
        review: r.review || '',
        createdAt: r.created_at,
    }));
    const avgRating = ratings.length > 0
        ? Math.round((ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length) * 100) / 100
        : null;
    const myRating = viewerUserId ? ratings.find((r) => r.residentId === viewerUserId) || null : null;

    return {
        _id: cluster.id,
        id: cluster.id,
        clusterNumber: cluster.id.slice(0, 8),
        title: cluster.title,
        category: cluster.category,
        aiCategory: cluster.ai_category,
        aiCorrectedCategory: cluster.ai_corrected_category,
        effectiveCategory: cluster.ai_corrected_category || cluster.ai_category || normalizeCategory(cluster.category),
        aiConfidence: cluster.ai_confidence !== null && cluster.ai_confidence !== undefined ? Number(cluster.ai_confidence) : null,
        aiSeverity: cluster.ai_severity || null,
        aiReason: cluster.ai_reason || null,
        priorityReason: cluster.ai_reason || null,
        scopeStatus: cluster.scope_status || null,
        location: { specificArea: cluster.location },
        status: cluster.status || 'NEW',
        priorityLevel: cluster.priority || 'MEDIUM',
        priorityScore,
        version: Number(cluster.version || 1),
        reportCount: compsRes.rows.length || 1,
        affectedResidentsCount: uniqueResidents || 1,
        firstReportedAt: cluster.created_at,
        assignedProvider: cluster.assigned_provider_user_id ? {
            userId: cluster.assigned_provider_user_id,
            name: cluster.assigned_provider_name,
            phone: (isPresident || isReporter) ? (cluster.assigned_provider_phone || '') : '',
            category: cluster.assigned_provider_category || cluster.ai_category,
            acceptedAt: cluster.accepted_at,
            assignmentMode: cluster.assignment_mode,
        } : null,
        assignmentMode: cluster.assignment_mode || 'NONE',
        step1AutoCompleted: Boolean(cluster.step1_auto_completed),
        step1CompletedAt: cluster.step1_completed_at || null,
        step1CompletedByMode: cluster.step1_completed_by_mode || null,
        slaHours: cluster.sla_hours !== null ? Number(cluster.sla_hours) : 24,
        slaMinutes: cluster.sla_minutes !== null ? Number(cluster.sla_minutes) : 1440,
        slaDeadlineAt: cluster.sla_deadline_at || null,
        slaStatus: cluster.sla_status || 'PENDING',
        slaEscalatedAt: cluster.sla_escalated_at || null,
        workStartedAt: cluster.work_started_at || null,
        workCompletedAt: cluster.work_completed_at || null,
        solvedAt: cluster.solved_at || null,
        activeWorkMinutes: cluster.active_work_minutes !== null ? Number(cluster.active_work_minutes) : null,
        totalResolutionMinutes: cluster.total_resolution_minutes !== null ? Number(cluster.total_resolution_minutes) : null,
        totalResolutionHours: cluster.total_resolution_minutes !== null
            ? Math.round((Number(cluster.total_resolution_minutes) / 60) * 100) / 100
            : null,
        progressUpdates: Array.isArray(cluster.progress_updates) ? cluster.progress_updates : [],
        afterPhotos: Array.isArray(cluster.after_photos) ? cluster.after_photos : [],
        completionNote: cluster.completion_note || null,
        reopenHistory: Array.isArray(cluster.reopen_history) ? cluster.reopen_history : [],
        costs: {
            breakdown,
            totalAmountPaise,
        },
        payment: paymentInfo,
        ratings,
        avgRating,
        myRating,
        workerRequests: workerReqRes.rows.map((wr) => ({
            id: wr.id,
            providerUserId: wr.provider_user_id,
            workerName: wr.worker_name,
            workerPhone: wr.worker_phone || '',
            category: wr.provider_category,
            status: wr.status,
            rejectionReason: wr.rejection_reason || null,
            notifiedAt: wr.notified_at,
            respondedAt: wr.responded_at,
        })),
        complaintIds: compsRes.rows.map((r) => ({
            _id: r.id,
            id: r.id,
            complaintNumber: r.complaint_number || null,
            residentId: r.resident_id,
            residentName: r.resident_name || 'Resident',
            residentUsername: isPresident ? (r.resident_username || null) : undefined,
            residentPhone: isPresident ? (r.resident_phone || null) : undefined,
            residentEmail: isPresident ? (r.resident_email || null) : undefined,
            title: r.title,
            description: r.description,
            photos: Array.isArray(r.photos) ? r.photos : [],
            flatCode: r.flat_code,
            createdAt: r.created_at,
        })),
        assignedVendors,
    };
}

async function editOwnComplaint(complaintId, residentId, societyId, updates) {
    const res = await (0, supabase_1.query)(
        `UPDATE complaints
         SET description = COALESCE($1, description), photos = COALESCE($2, photos)
         WHERE id = $3 AND resident_id = $4 AND society_id = $5
         RETURNING *`,
        [updates.description, updates.photos ? JSON.stringify(updates.photos) : null, complaintId, residentId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Complaint not found or not owned by you');
    return res.rows[0];
}

async function withdrawOwnComplaint(complaintId, residentId, societyId, reason) {
    const res = await (0, supabase_1.query)(
        `DELETE FROM complaints WHERE id = $1 AND resident_id = $2 AND society_id = $3 RETURNING *`,
        [complaintId, residentId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Complaint not found or not owned by you');
    return res.rows[0];
}

async function reopenIssue(clusterId, residentId, societyId, residentFlatCode, reason, photos) {
    const entry = {
        residentId,
        residentFlatCode,
        reason: reason || 'Issue persists',
        photos: photos || [],
        reopenedAt: new Date().toISOString(),
    };
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters
         SET status = 'REOPENED',
             reopen_history = COALESCE(reopen_history, '[]'::jsonb) || $1::jsonb,
             version = COALESCE(version, 1) + 1,
             updated_at = NOW()
         WHERE id = $2 AND society_id = $3
         RETURNING *`,
        [JSON.stringify([entry]), clusterId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    return res.rows[0];
}

async function confirmIssueFixed(clusterId, residentId, societyId, residentFlatCode) {
    const res = await (0, supabase_1.query)(
        `UPDATE issue_clusters
         SET status = 'SOLVED',
             solved_at = COALESCE(solved_at, NOW()),
             work_completed_at = COALESCE(work_completed_at, NOW()),
             total_resolution_minutes = COALESCE(total_resolution_minutes, ROUND((EXTRACT(EPOCH FROM (NOW() - created_at)) / 60.0)::numeric, 2)),
             version = COALESCE(version, 1) + 1,
             updated_at = NOW()
         WHERE id = $1 AND society_id = $2
         RETURNING *`,
        [clusterId, societyId]
    );
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    return res.rows[0];
}

async function hideSpamComplaint(complaintId, presidentId, societyId, reason) {
    const res = await (0, supabase_1.query)(
        `DELETE FROM complaints WHERE id = $1 AND society_id = $2 RETURNING *`,
        [complaintId, societyId]
    );
    return res.rows[0];
}

async function submitComplaintRating(clusterId, residentId, societyId, rating, review, userRole = 'resident') {
    const numRating = Number(rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
        const err = new Error('Rating must be an integer between 1 and 5.');
        err.statusCode = 400;
        throw err;
    }

    const cRes = await (0, supabase_1.query)(
        `SELECT * FROM issue_clusters WHERE id = $1 AND society_id = $2`,
        [clusterId, societyId]
    );
    const cluster = cRes.rows[0];
    if (!cluster) {
        const err = new Error('Complaint not found.');
        err.statusCode = 404;
        throw err;
    }
    if (!['SOLVED', 'CLOSED'].includes(String(cluster.status || '').toUpperCase())) {
        const err = new Error('You can only rate a complaint after it has been marked resolved.');
        err.statusCode = 400;
        throw err;
    }

    const ownCompRes = await (0, supabase_1.query)(
        `SELECT id FROM complaints WHERE cluster_id = $1 AND resident_id = $2 LIMIT 1`,
        [clusterId, residentId]
    );
    const isPresident = String(userRole || '').toLowerCase() === 'president';
    if (ownCompRes.rows.length === 0 && !isPresident) {
        const err = new Error('Only residents who reported this complaint can submit a rating.');
        err.statusCode = 403;
        throw err;
    }

    const existingRating = await (0, supabase_1.query)(
        `SELECT id FROM complaint_ratings WHERE cluster_id = $1 AND resident_id = $2`,
        [clusterId, residentId]
    );
    if (existingRating.rows.length > 0) {
        const err = new Error('You have already rated this resolved complaint.');
        err.statusCode = 409;
        throw err;
    }

    const effectiveCat = normalizeCategory(cluster.ai_corrected_category || cluster.ai_category || cluster.category);
    const insRes = await (0, supabase_1.query)(
        `INSERT INTO complaint_ratings (cluster_id, complaint_id, society_id, resident_id, provider_user_id, category, rating, review)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
            clusterId,
            ownCompRes.rows[0]?.id || null,
            societyId,
            residentId,
            cluster.assigned_provider_user_id || null,
            effectiveCat,
            numRating,
            review ? String(review).trim() : null,
        ]
    );
    const created = insRes.rows[0];

    const raterLabel = isPresident ? 'Society President' : 'Resident';
    const presRes = await (0, supabase_1.query)(
        `SELECT id FROM users WHERE society_id = $1 AND role = 'president' AND is_active = TRUE`,
        [societyId]
    );
    for (const p of presRes.rows) {
        if (String(p.id) === String(residentId)) continue;
        await (0, notification_service_1.sendNotification)(
            p.id,
            `New Repair Rating (${numRating}/5 ⭐)`,
            `${raterLabel} rated "${cluster.title}" ${numRating}/5${review ? `: "${String(review).trim()}"` : '.'}`,
            'COMPLAINT_RATED',
            clusterId,
            { module: 'complaints-admin', clusterId, rating: numRating }
        );
    }
    if (cluster.assigned_provider_user_id) {
        await (0, notification_service_1.sendNotification)(
            cluster.assigned_provider_user_id,
            `You received a ${numRating}/5 ⭐ rating`,
            `${raterLabel} feedback for "${cluster.title}"${review ? `: "${String(review).trim()}"` : '.'}`,
            'COMPLAINT_RATED_WORKER',
            clusterId,
            { module: 'worker-complaints', clusterId, rating: numRating }
        );
    }

    return created;
}
