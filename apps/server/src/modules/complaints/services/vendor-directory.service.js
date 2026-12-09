"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSuggestedVendors = getSuggestedVendors;
exports.checkVendorScheduleClash = checkVendorScheduleClash;
exports.detectBatchingOpportunities = detectBatchingOpportunities;
const supabase_1 = require("../../../config/supabase");
const CATEGORY_TO_TRADE_MAP = {
    'Electricity in common areas': ['Electrician', 'AC and appliance repair'],
    'Drainage and plumbing in common areas': ['Plumber'],
    'Water supply': ['Plumber', 'Electrician'],
    'Lift': ['Lift maintenance', 'Electrician'],
    'Structural issues in common areas': ['Carpenter', 'Masonry', 'Plumber'],
    'Clubhouse, gym, pool, and play area': ['AC and appliance repair', 'Electrician', 'Plumber'],
    'Cleanliness and garbage': ['Cleaning', 'Housekeeping'],
    'Security': ['CCTV Technician', 'Electrician', 'Security'],
    'Garden and landscaping': ['Gardener'],
    'Fire safety': ['Fire safety technician'],
    'Parking': ['Maintenance'],
    'Other': ['General repair'],
};
async function getSuggestedVendors(societyId, category) {
    const suggested = [];
    const trades = CATEGORY_TO_TRADE_MAP[category] || ['General repair', 'Electrician', 'Plumber'];
    try {
        const spRes = await (0, supabase_1.query)(`SELECT * FROM service_providers WHERE society_id = $1 AND status = 'VERIFIED'`, [societyId]);
        for (const p of spRes.rows) {
            suggested.push({
                source: 'SERVICE_HUB',
                id: p.id,
                name: p.name,
                phone: p.phone || '',
                trade: p.category || 'Service Provider',
                rating: 4.8,
                jobsCompleted: 12,
                availability: 'Mon-Sat',
                openJobsCount: 0,
            });
        }
    }
    catch (err) {
        console.warn('[VENDORS] ServiceHub query fallback:', err);
    }
    try {
        const vRes = await (0, supabase_1.query)(`SELECT * FROM vendors WHERE society_id = $1`, [societyId]);
        for (const lv of vRes.rows) {
            suggested.push({
                source: 'LOCAL',
                id: lv.id,
                name: lv.name,
                phone: lv.phone || '',
                trade: lv.service_type,
                rating: Number(lv.rating) || 4.5,
                jobsCompleted: 8,
                availability: 'On-call',
                openJobsCount: 0,
            });
        }
    }
    catch (err) {
        console.warn('[VENDORS] Local vendors query fallback:', err);
    }
    return suggested.sort((a, b) => b.rating - a.rating);
}
async function checkVendorScheduleClash(societyId, vendorPhone, visitDate, currentClusterId) {
    return {
        hasClash: false,
        clashingIssues: [],
    };
}
async function detectBatchingOpportunities(societyId) {
    return [];
}
