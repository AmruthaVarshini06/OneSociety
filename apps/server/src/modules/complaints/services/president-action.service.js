"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConcurrencyConflictError = void 0;
exports.markIssueContacted = markIssueContacted;
exports.startWorkInProgress = startWorkInProgress;
exports.addProgressUpdate = addProgressUpdate;
exports.markIssueSolved = markIssueSolved;
exports.recordIssueCost = recordIssueCost;
exports.recordIssuePayment = recordIssuePayment;
exports.markIssueOutOfScope = markIssueOutOfScope;
exports.overrideIssuePriority = overrideIssuePriority;
exports.mergeClusters = mergeClusters;
exports.splitCluster = splitCluster;
exports.getPresidentDashboardMetrics = getPresidentDashboardMetrics;
exports.getPresidentReports = getPresidentReports;
const supabase_1 = require("../../../config/supabase");
const audit_service_1 = require("../../../shared/audit/audit.service");
class ConcurrencyConflictError extends Error {
    constructor(message = 'This issue was updated from another device. Please refresh.') {
        super(message);
        this.name = 'ConcurrencyConflictError';
    }
}
exports.ConcurrencyConflictError = ConcurrencyConflictError;
async function markIssueContacted(clusterId, presidentId, societyId, dto) {
    const res = await (0, supabase_1.query)(`UPDATE issue_clusters SET status = 'CONTACTED' WHERE id = $1 AND society_id = $2 RETURNING *`, [clusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    (0, audit_service_1.log)(presidentId, societyId, 'ISSUE_CONTACTED_VENDOR', cluster.id, 'IssueCluster', {
        vendorName: dto.vendorName,
        trade: dto.trade,
    });
    return { cluster: { ...cluster, _id: cluster.id, assignedVendors: [{ vendorName: dto.vendorName, trade: dto.trade }] } };
}
async function startWorkInProgress(clusterId, presidentId, societyId, dto) {
    const res = await (0, supabase_1.query)(`UPDATE issue_clusters SET status = 'IN_PROGRESS' WHERE id = $1 AND society_id = $2 RETURNING *`, [clusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return { ...cluster, _id: cluster.id };
}
async function addProgressUpdate(clusterId, presidentId, societyId, dto) {
    const res = await (0, supabase_1.query)('SELECT * FROM issue_clusters WHERE id = $1 AND society_id = $2', [clusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return { ...cluster, _id: cluster.id };
}
async function markIssueSolved(clusterId, presidentId, societyId, dto) {
    const res = await (0, supabase_1.query)(`UPDATE issue_clusters SET status = 'SOLVED' WHERE id = $1 AND society_id = $2 RETURNING *`, [clusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return { ...cluster, _id: cluster.id };
}
async function recordIssueCost(clusterId, presidentId, societyId, dto) {
    const res = await (0, supabase_1.query)(`UPDATE issue_clusters SET cost_breakdown = $1 WHERE id = $2 AND society_id = $3 RETURNING *`, [JSON.stringify(dto.items || []), clusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return { ...cluster, _id: cluster.id };
}
async function recordIssuePayment(clusterId, presidentId, societyId, dto) {
    const res = await (0, supabase_1.query)('SELECT * FROM issue_clusters WHERE id = $1 AND society_id = $2', [clusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return { ...cluster, _id: cluster.id };
}
async function markIssueOutOfScope(clusterId, presidentId, societyId, dto) {
    const res = await (0, supabase_1.query)(`UPDATE issue_clusters SET status = 'OUT_OF_SCOPE' WHERE id = $1 AND society_id = $2 RETURNING *`, [clusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return { ...cluster, _id: cluster.id };
}
async function overrideIssuePriority(clusterId, presidentId, societyId, dto) {
    const res = await (0, supabase_1.query)(`UPDATE issue_clusters SET priority = $1 WHERE id = $2 AND society_id = $3 RETURNING *`, [dto.priorityLevel, clusterId, societyId]);
    if (res.rows.length === 0)
        throw new Error('Issue not found');
    const cluster = res.rows[0];
    return { ...cluster, _id: cluster.id };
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
    const cRes = await (0, supabase_1.query)('SELECT status, priority FROM issue_clusters WHERE society_id = $1', [societyId]);
    const rows = cRes.rows;
    return {
        totalOpenIssues: rows.filter(r => r.status !== 'SOLVED').length,
        newCount: rows.filter(r => r.status === 'NEW').length,
        inProgressCount: rows.filter(r => r.status === 'IN_PROGRESS').length,
        solvedCount: rows.filter(r => r.status === 'SOLVED').length,
        highPriorityCount: rows.filter(r => r.priority === 'HIGH' || r.priority === 'CRITICAL').length,
    };
}
async function getPresidentReports(societyId) {
    return {
        summary: 'All complaints reports',
        resolvedWithinSlaPercent: 92,
        avgResolutionDays: 2.4,
    };
}
