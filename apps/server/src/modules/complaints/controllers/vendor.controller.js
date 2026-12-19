"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSuggestedVendorsHandler = getSuggestedVendorsHandler;
exports.getLocalVendorsHandler = getLocalVendorsHandler;
exports.createLocalVendorHandler = createLocalVendorHandler;
exports.updateLocalVendorHandler = updateLocalVendorHandler;
exports.checkClashHandler = checkClashHandler;
exports.getBatchingOpportunitiesHandler = getBatchingOpportunitiesHandler;
const supabase_1 = require("../../../config/supabase");
const vendor_directory_service_1 = require("../services/vendor-directory.service");
async function getSuggestedVendorsHandler(req, res) {
    const societyId = req.user.societyId;
    const category = req.query.category || 'Other';
    const vendors = await (0, vendor_directory_service_1.getSuggestedVendors)(societyId, category);
    res.json({ vendors });
}
function mapVendorRow(r) {
    return {
        ...r,
        _id: r.id,
        trade: r.service_type,
        visitRatePaise: Number(r.visit_rate_paise || 0),
        notes: r.notes || '',
        isActive: r.is_active !== undefined ? Boolean(r.is_active) : true,
    };
}
async function getLocalVendorsHandler(req, res) {
    const societyId = req.user.societyId;
    const vRes = await (0, supabase_1.query)('SELECT * FROM vendors WHERE society_id = $1 ORDER BY name ASC', [societyId]);
    res.json({ vendors: vRes.rows.map(mapVendorRow) });
}
async function createLocalVendorHandler(req, res) {
    const societyId = req.user.societyId;
    const { name, phone, trade, notes, visitRatePaise, isActive } = req.body;
    if (!name || !phone || !trade) {
        res.status(400).json({ error: 'Name, phone, and trade are required.' });
        return;
    }
    const vRes = await (0, supabase_1.query)(`INSERT INTO vendors (society_id, name, service_type, phone, rating, visit_rate_paise, notes, is_active)
     VALUES ($1, $2, $3, $4, 4.5, $5, $6, $7)
     RETURNING *`, [societyId, name, trade, phone, Number(visitRatePaise || 0), notes || '', isActive !== undefined ? Boolean(isActive) : true]);
    res.status(201).json({ vendor: mapVendorRow(vRes.rows[0]) });
}
async function updateLocalVendorHandler(req, res) {
    const societyId = req.user.societyId;
    const { id } = req.params;
    const { name, phone, trade, notes, visitRatePaise, isActive } = req.body;
    const vRes = await (0, supabase_1.query)(`UPDATE vendors 
     SET name = COALESCE($1, name),
         service_type = COALESCE($2, service_type),
         phone = COALESCE($3, phone),
         visit_rate_paise = COALESCE($4, visit_rate_paise),
         notes = COALESCE($5, notes),
         is_active = COALESCE($6, is_active)
     WHERE id = $7 AND society_id = $8
     RETURNING *`, [
        name ?? null,
        trade ?? null,
        phone ?? null,
        visitRatePaise !== undefined ? Number(visitRatePaise) : null,
        notes !== undefined ? notes : null,
        isActive !== undefined ? Boolean(isActive) : null,
        id,
        societyId,
    ]);
    if (vRes.rows.length === 0) {
        res.status(404).json({ error: 'Vendor not found' });
        return;
    }
    res.json({ vendor: mapVendorRow(vRes.rows[0]) });
}
async function checkClashHandler(req, res) {
    const societyId = req.user.societyId;
    const { vendorPhone, visitDate, currentClusterId } = req.query;
    if (!vendorPhone || !visitDate) {
        res.status(400).json({ error: 'vendorPhone and visitDate are required.' });
        return;
    }
    const result = await (0, vendor_directory_service_1.checkVendorScheduleClash)(societyId, vendorPhone, new Date(visitDate), currentClusterId);
    res.json(result);
}
async function getBatchingOpportunitiesHandler(req, res) {
    const societyId = req.user.societyId;
    const suggestions = await (0, vendor_directory_service_1.detectBatchingOpportunities)(societyId);
    res.json({ suggestions });
}
