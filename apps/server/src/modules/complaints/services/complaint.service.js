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
const supabase_1 = require("../../../config/supabase");
const scope_checker_1 = require("../ai/scope-checker");
const audit_service_1 = require("../../../shared/audit/audit.service");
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
async function getSimilarComplaints(societyId, category, block, specificArea, description) {
    const res = await (0, supabase_1.query)(`SELECT * FROM issue_clusters WHERE society_id = $1 AND status IN ('NEW', 'CONTACTED', 'IN_PROGRESS', 'REOPENED')`, [societyId]);
    return res.rows.map(r => ({
        cluster: {
            _id: r.id,
            clusterNumber: r.id.slice(0, 8),
            title: r.title,
            category: r.category,
            status: r.status,
            reportCount: 1,
            priorityLevel: r.priority || 'MEDIUM',
        },
        similarityScore: r.category === category ? 0.85 : 0.4,
    }));
}
async function submitComplaint(dto) {
    const scopeResult = (0, scope_checker_1.checkComplaintScope)(dto.description, dto.location.specificArea, dto.category);
    if (scopeResult.scopeStatus === 'INTERNAL_FLAT_BLOCKED') {
        throw new ComplaintScopeError(scopeResult.message || 'This looks like a problem inside your flat. You can hire a verified provider through ServiceHub.', true, scopeResult.serviceHubCategorySlug);
    }
    const locationStr = `${dto.location.specificArea}${dto.location.block ? ` (${dto.location.block})` : ''}`;
    let clusterId = dto.linkToClusterId;
    if (clusterId) {
        const cluster = await (0, supabase_1.query)(
            'SELECT id FROM issue_clusters WHERE id = $1 AND society_id = $2',
            [clusterId, dto.societyId],
        );
        if (cluster.rows.length === 0) {
            throw new Error('Issue not found');
        }
    }
    if (!clusterId) {
        const clusterTitle = `${dto.category} - ${locationStr}`;
        const cRes = await (0, supabase_1.query)(`INSERT INTO issue_clusters (society_id, title, category, location, priority, status)
       VALUES ($1, $2, $3, $4, 'HIGH', 'NEW')
       RETURNING *`, [dto.societyId, clusterTitle, dto.category, locationStr]);
        clusterId = cRes.rows[0].id;
    }
    const compRes = await (0, supabase_1.query)(`INSERT INTO complaints (society_id, cluster_id, resident_id, flat_code, category, location, description, photos)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`, [
        dto.societyId,
        clusterId,
        dto.residentId,
        dto.residentFlatCode,
        dto.category,
        locationStr,
        dto.description,
        JSON.stringify(dto.photos || []),
    ]);
    const comp = compRes.rows[0];
    const clusterRes = await (0, supabase_1.query)('SELECT * FROM issue_clusters WHERE id = $1 AND society_id = $2', [clusterId, dto.societyId]);
    const cluster = clusterRes.rows[0];
    (0, audit_service_1.log)(dto.residentId, dto.societyId, 'COMPLAINT_SUBMITTED', comp.id, 'Complaint', {
        clusterId,
        category: dto.category,
    });
    return {
        complaint: {
            _id: comp.id,
            id: comp.id,
            complaintNumber: comp.id.slice(0, 8),
            category: comp.category,
            description: comp.description,
            photos: comp.photos,
            status: comp.status || 'NEW',
        },
        cluster: {
            _id: cluster.id,
            id: cluster.id,
            clusterNumber: cluster.id.slice(0, 8),
            title: cluster.title,
            status: cluster.status,
            priorityLevel: cluster.priority,
        },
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
        return ['%drain%', '%plumb%'];
    if (c.includes('secur'))
        return ['%secur%'];
    if (c.includes('clean') || c.includes('garb'))
        return ['%clean%', '%garb%'];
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
                      COALESCE(cnt.resident_count, 1)::int AS resident_count
               FROM issue_clusters ic
               LEFT JOIN vendors v ON ic.assigned_vendor_id = v.id
               LEFT JOIN (
                   SELECT cluster_id, COUNT(*) AS report_count, COUNT(DISTINCT resident_id) AS resident_count
                   FROM complaints
                   GROUP BY cluster_id
               ) cnt ON cnt.cluster_id = ic.id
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
            return `ic.category ILIKE $${params.length}`;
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
        sql += ` AND (ic.title ILIKE $${sIdx} OR ic.location ILIKE $${sIdx} OR ic.category ILIKE $${sIdx})`;
    }
    sql += ` ORDER BY CASE UPPER(COALESCE(ic.priority, 'MEDIUM'))
        WHEN 'CRITICAL' THEN 1
        WHEN 'HIGH' THEN 2
        WHEN 'MEDIUM' THEN 3
        WHEN 'LOW' THEN 4
        ELSE 5
    END ASC, ic.created_at DESC`;
    const res = await (0, supabase_1.query)(sql, params);
    return res.rows.map(c => ({
        _id: c.id,
        id: c.id,
        clusterNumber: c.id.slice(0, 8),
        title: c.title,
        category: c.category,
        location: { specificArea: c.location },
        status: c.status || 'NEW',
        priorityLevel: c.priority || 'MEDIUM',
        priorityScore: 75,
        reportCount: Number(c.report_count) || 1,
        affectedResidentsCount: Number(c.resident_count) || 1,
        firstReportedAt: c.created_at,
        daysOpen: Math.max(0, Math.floor((Date.now() - new Date(c.created_at).getTime()) / 86400000)),
        photos: [],
        description: c.title,
        reportersCount: Number(c.resident_count) || 1,
        assignedVendorsCount: c.assigned_vendor_id ? 1 : 0,
        assignedVendorName: c.assigned_vendor_name || undefined,
        costsTotalPaise: 0,
        isPaid: false,
    }));
}
async function getClusterDetails(clusterId, societyId, isPresident) {
    const cRes = await (0, supabase_1.query)(`SELECT ic.*, v.name AS vendor_name, v.service_type AS vendor_trade, v.phone AS vendor_phone
         FROM issue_clusters ic
         LEFT JOIN vendors v ON ic.assigned_vendor_id = v.id
         WHERE ic.id = $1 AND ic.society_id = $2`, [clusterId, societyId]);
    if (cRes.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = cRes.rows[0];
    const compsRes = await (0, supabase_1.query)('SELECT * FROM complaints WHERE cluster_id = $1 ORDER BY created_at ASC', [clusterId]);
    const uniqueResidents = new Set(compsRes.rows.map(r => String(r.resident_id || '')).filter(Boolean)).size;
    const priorityScore = cluster.priority === 'CRITICAL' ? 95 : cluster.priority === 'HIGH' ? 85 : cluster.priority === 'MEDIUM' ? 75 : 50;
    const assignedVendors = cluster.vendor_name ? [{
        vendorName: cluster.vendor_name,
        trade: cluster.vendor_trade || cluster.category,
        vendorPhone: isPresident ? cluster.vendor_phone : undefined,
        vendorType: 'LOCAL_VENDOR',
        status: cluster.status === 'SOLVED' ? 'COMPLETED' : 'ASSIGNED',
        contactedAt: cluster.created_at,
    }] : [];
    return {
        _id: cluster.id,
        id: cluster.id,
        clusterNumber: cluster.id.slice(0, 8),
        title: cluster.title,
        category: cluster.category,
        location: { specificArea: cluster.location },
        status: cluster.status || 'NEW',
        priorityLevel: cluster.priority || 'MEDIUM',
        priorityScore,
        reportCount: compsRes.rows.length || 1,
        affectedResidentsCount: uniqueResidents || 1,
        firstReportedAt: cluster.created_at,
        complaintIds: compsRes.rows.map(r => ({
            _id: r.id,
            id: r.id,
            residentId: r.resident_id,
            description: r.description,
            photos: Array.isArray(r.photos) ? r.photos : [],
            flatCode: r.flat_code,
            createdAt: r.created_at,
        })),
        assignedVendors,
    };
}
async function editOwnComplaint(complaintId, residentId, societyId, updates) {
    const res = await (0, supabase_1.query)(`UPDATE complaints
     SET description = COALESCE($1, description), photos = COALESCE($2, photos)
     WHERE id = $3 AND resident_id = $4 AND society_id = $5
     RETURNING *`, [updates.description, updates.photos ? JSON.stringify(updates.photos) : null, complaintId, residentId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Complaint not found or not owned by you');
    return res.rows[0];
}
async function withdrawOwnComplaint(complaintId, residentId, societyId, reason) {
    const res = await (0, supabase_1.query)(`DELETE FROM complaints WHERE id = $1 AND resident_id = $2 AND society_id = $3 RETURNING *`, [complaintId, residentId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Complaint not found or not owned by you');
    return res.rows[0];
}
async function reopenIssue(clusterId, residentId, societyId, residentFlatCode, reason, photos) {
    const res = await (0, supabase_1.query)(`UPDATE issue_clusters SET status = 'REOPENED' WHERE id = $1 AND society_id = $2 RETURNING *`, [clusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    return res.rows[0];
}
async function confirmIssueFixed(clusterId, residentId, societyId, residentFlatCode) {
    const res = await (0, supabase_1.query)(`UPDATE issue_clusters SET status = 'SOLVED' WHERE id = $1 AND society_id = $2 RETURNING *`, [clusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    return res.rows[0];
}
async function hideSpamComplaint(complaintId, presidentId, societyId, reason) {
    const res = await (0, supabase_1.query)(`DELETE FROM complaints WHERE id = $1 AND society_id = $2 RETURNING *`, [complaintId, societyId]);
    return res.rows[0];
}
