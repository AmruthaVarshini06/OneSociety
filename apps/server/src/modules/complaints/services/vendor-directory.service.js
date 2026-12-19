"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSuggestedVendors = getSuggestedVendors;
exports.checkVendorScheduleClash = checkVendorScheduleClash;
exports.detectBatchingOpportunities = detectBatchingOpportunities;
const supabase_1 = require("../../../config/supabase");
const CATEGORY_TO_TRADE_MAP = {
    // R3 AI categories (strict matching)
    'Plumbing': ['Plumber', 'Plumbing'],
    'Electrical': ['Electrician', 'Electrical', 'AC and appliance repair'],
    'Security': ['Security', 'CCTV', 'Guard'],
    'Housekeeping': ['Housekeeping', 'Cleaning', 'Garbage', 'Sanitation'],
    'Other': ['General repair', 'Maintenance', 'Carpenter', 'Masonry', 'Other'],
    // Legacy complaint categories
    'Electricity in common areas': ['Electrician', 'Electrical', 'AC and appliance repair'],
    'Drainage and plumbing in common areas': ['Plumber', 'Plumbing'],
    'Water supply': ['Plumber', 'Plumbing'],
    'Lift': ['Lift maintenance', 'Electrician'],
<<<<<<< Updated upstream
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
=======
    'Structural issues in common areas': ['Carpenter', 'Masonry', 'Structural'],
    'Clubhouse, gym, pool, and play area': ['AC and appliance repair', 'Maintenance'],
    'Cleanliness and garbage': ['Cleaning', 'Housekeeping', 'Garbage', 'Sanitation'],
    'Garden and landscaping': ['Gardener', 'Landscaping'],
    'Fire safety': ['Fire safety technician', 'Fire safety'],
    'Parking': ['Maintenance', 'Security'],
};

const CATEGORY_TO_SERVICE_ROLES = {
    'Plumbing': ['plumber'],
    'Drainage and plumbing in common areas': ['plumber'],
    'Water supply': ['plumber'],
    'Electrical': ['electrician'],
    'Electricity in common areas': ['electrician'],
    'Security': ['security'],
    'Housekeeping': ['housekeeping'],
    'Cleanliness and garbage': ['housekeeping'],
    'Other': ['other'],
};

const NON_REPAIR_KEYWORDS = ['tuition', 'education', 'coding', 'tutor', 'school', 'babysit', 'cook', 'pet'];

function normalizeLookupCategory(category) {
    const raw = String(category || '').trim();
    if (CATEGORY_TO_TRADE_MAP[raw]) return raw;
    const lower = raw.toLowerCase();
    if (lower.includes('plumb') || lower.includes('drain') || lower.includes('water supply')) return 'Plumbing';
    if (lower.includes('electric')) return 'Electrical';
    if (lower.includes('security') || lower.includes('cctv')) return 'Security';
    if (lower.includes('housekeep') || lower.includes('clean') || lower.includes('garbage')) return 'Housekeeping';
    return raw;
}

function isNonRepairTrade(tradeText) {
    const lower = String(tradeText || '').toLowerCase();
    return NON_REPAIR_KEYWORDS.some((kw) => lower.includes(kw));
}

function vendorMatchesCategory(tradeText, serviceRole, categoryKey) {
    const trades = CATEGORY_TO_TRADE_MAP[categoryKey];
    const allowedRoles = CATEGORY_TO_SERVICE_ROLES[categoryKey];
    const normalizedRole = String(serviceRole || '').trim().toLowerCase();
    const lower = String(tradeText || '').toLowerCase();

    if (!lower && !normalizedRole) return false;
    if (isNonRepairTrade(lower)) return false;

    // If a vendor has an explicit R3 service_role, enforce exact role match for R3 categories
    if (normalizedRole && allowedRoles) {
        return allowedRoles.includes(normalizedRole);
    }

    if (!trades || trades.length === 0) {
        return lower.includes(String(categoryKey || '').toLowerCase());
    }

    return trades.some((t) => {
        const target = String(t).toLowerCase();
        if (lower.includes(target)) return true;
        const keywords = target
            .split(/[\s,&/]+/)
            .filter((w) => w.length >= 4 && w !== 'and' && w !== 'area' && w !== 'repair');
        return keywords.some((kw) => lower.includes(kw));
    });
}

async function getSuggestedVendors(societyId, category) {
    const matched = [];
    const categoryKey = normalizeLookupCategory(category);
    try {
        const spRes = await (0, supabase_1.query)(
            `SELECT * FROM service_providers
             WHERE society_id = $1
               AND status = 'VERIFIED'
               AND COALESCE(is_active, true) = true
               AND COALESCE(is_removed, false) = false`,
            [societyId]
        );
        for (const p of spRes.rows) {
            const trade = p.category || p.service_role || 'Service Provider';
            if (!vendorMatchesCategory(trade, p.service_role, categoryKey)) continue;
            matched.push({
>>>>>>> Stashed changes
                source: 'SERVICE_HUB',
                id: p.id,
                name: p.name,
                phone: p.phone || '',
<<<<<<< Updated upstream
                trade: p.category || 'Service Provider',
=======
                trade,
                serviceRole: p.service_role || null,
>>>>>>> Stashed changes
                rating: 4.8,
                jobsCompleted: 12,
                availability: p.availability || 'Mon-Sat',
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
<<<<<<< Updated upstream
            suggested.push({
=======
            const trade = lv.service_type || '';
            if (!vendorMatchesCategory(trade, null, categoryKey)) continue;
            matched.push({
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
    return suggested.sort((a, b) => b.rating - a.rating);
=======
    return matched.sort((a, b) => b.rating - a.rating);
>>>>>>> Stashed changes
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
