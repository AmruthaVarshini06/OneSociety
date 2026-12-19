"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkScopeHandler = checkScopeHandler;
exports.getSimilarHandler = getSimilarHandler;
exports.submitComplaintHandler = submitComplaintHandler;
exports.getFeedHandler = getFeedHandler;
exports.getClusterDetailsHandler = getClusterDetailsHandler;
exports.editComplaintHandler = editComplaintHandler;
exports.withdrawComplaintHandler = withdrawComplaintHandler;
exports.reopenIssueHandler = reopenIssueHandler;
exports.confirmFixedHandler = confirmFixedHandler;
exports.rateComplaintHandler = rateComplaintHandler;
exports.previewClassificationHandler = previewClassificationHandler;
const supabase_1 = require("../../../config/supabase");
const complaint_service_1 = require("../services/complaint.service");
const scope_checker_1 = require("../ai/scope-checker");
const complaint_classifier_1 = require("../ai/complaint-classifier");
async function resolveFlatCode(userId) {
    const uRes = await (0, supabase_1.query)(`SELECT u.username, f.flat_number, b.name as block_name 
     FROM users u
     LEFT JOIN flats f ON u.flat_id = f.id
     LEFT JOIN blocks b ON f.block_id = b.id
     WHERE u.id = $1`, [userId]);
    const u = uRes.rows[0];
    if (u?.flat_number)
        return `${u.block_name}-${u.flat_number}`;
    return u?.username || 'Resident';
}
async function checkScopeHandler(req, res) {
    const { description, specificArea, category } = req.body;
    if (!description || !specificArea) {
        res.status(400).json({ error: 'Description and specific area are required.' });
        return;
    }
    const result = (0, scope_checker_1.checkComplaintScope)(description, specificArea, category || 'Other');
    res.json(result);
}
async function getSimilarHandler(req, res) {
    const societyId = req.user.societyId;
    const { category, block, specificArea, description } = req.body;
    if (!category || !specificArea || !description) {
        res.status(400).json({ error: 'Category, specific area, and description are required.' });
        return;
    }
    const matches = await (0, complaint_service_1.getSimilarComplaints)(societyId, category, block, specificArea, description);
    res.json({ matches });
}
async function submitComplaintHandler(req, res) {
    const user = req.user;
    const { title, category, location, description, photos, scopeLevel, linkToClusterId } = req.body;
    if (!location?.specificArea || !description) {
        res.status(400).json({ error: 'Location with specific area and description are required.' });
        return;
    }
    const residentFlatCode = await resolveFlatCode(user.userId);
    try {
        const result = await (0, complaint_service_1.submitComplaint)({
            societyId: user.societyId,
            residentId: user.userId,
            residentFlatCode,
            title,
            category: category || 'AUTO',
            location,
            description,
            photos: photos || [],
            scopeLevel,
            linkToClusterId,
        });
        res.status(201).json(result);
    }
    catch (err) {
        if (err instanceof complaint_service_1.ComplaintScopeError) {
            res.status(400).json({
                error: err.message,
                isScopeError: true,
                suggestServiceHub: err.suggestServiceHub,
                serviceHubCategorySlug: err.serviceHubCategorySlug,
            });
            return;
        }
        throw err;
    }
}
async function getFeedHandler(req, res) {
    const societyId = req.user.societyId;
    const { status, category, priorityLevel, block, myComplaintsOnly, search } = req.query;
    const feed = await (0, complaint_service_1.getComplaintsFeed)(societyId, {
        status: status,
        category: category,
        priorityLevel: priorityLevel,
        block: block,
        myComplaintsOnly: myComplaintsOnly === 'true',
        residentId: req.user.userId,
        search: search,
    });
    res.json({ feed });
}
async function getClusterDetailsHandler(req, res) {
    const societyId = req.user.societyId;
    const clusterId = req.params.id;
    const isPresident = req.user.role === 'president';
    const details = await (0, complaint_service_1.getClusterDetails)(clusterId, societyId, isPresident, req.user.userId);
    res.json(details);
}
async function editComplaintHandler(req, res) {
    const societyId = req.user.societyId;
    const residentId = req.user.userId;
    const complaintId = req.params.id;
    const { description, photos, specificArea } = req.body;
    const updated = await (0, complaint_service_1.editOwnComplaint)(complaintId, residentId, societyId, {
        description,
        photos,
        specificArea,
    });
    res.json({ complaint: updated });
}
async function withdrawComplaintHandler(req, res) {
    const societyId = req.user.societyId;
    const residentId = req.user.userId;
    const complaintId = req.params.id;
    const { reason } = req.body;
    const withdrawn = await (0, complaint_service_1.withdrawOwnComplaint)(complaintId, residentId, societyId, reason);
    res.json({ complaint: withdrawn });
}
async function reopenIssueHandler(req, res) {
    const societyId = req.user.societyId;
    const residentId = req.user.userId;
    const clusterId = req.params.id;
    const { reason, photos } = req.body;
    const residentFlatCode = await resolveFlatCode(user_id(req));
    const reopened = await (0, complaint_service_1.reopenIssue)(clusterId, residentId, societyId, residentFlatCode, reason, photos);
    res.json({ cluster: reopened });
}
async function confirmFixedHandler(req, res) {
    const societyId = req.user.societyId;
    const residentId = req.user.userId;
    const clusterId = req.params.id;
    const residentFlatCode = await resolveFlatCode(user_id(req));
    const confirmed = await (0, complaint_service_1.confirmIssueFixed)(clusterId, residentId, societyId, residentFlatCode);
    res.json({ cluster: confirmed });
}
async function rateComplaintHandler(req, res) {
    const societyId = req.user.societyId;
    const residentId = req.user.userId;
    const clusterId = req.params.id;
    const { rating, review } = req.body;
    try {
        const created = await (0, complaint_service_1.submitComplaintRating)(clusterId, residentId, societyId, rating, review, req.user.role);
        res.status(201).json({ rating: created });
    }
    catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message });
    }
}
async function previewClassificationHandler(req, res) {
    const { title, description, location, category } = req.body || {};
    if (!description && !title) {
        res.status(400).json({ error: 'Title or description is required.' });
        return;
    }
    const result = (0, complaint_classifier_1.classifyComplaint)({
        title: title || '',
        description: description || '',
        location: location || '',
        existingCategory: category || '',
    });
    res.json(result);
}
function user_id(req) {
    return req.user.userId;
}
