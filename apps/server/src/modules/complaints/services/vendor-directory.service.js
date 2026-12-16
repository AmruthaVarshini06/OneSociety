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
    'Cleanliness and garbage': ['Cleaning', 'Housekeeping', 'Maid'],
    'Security': ['CCTV Technician', 'Electrician', 'Security'],
    'Garden and landscaping': ['Gardener'],
    'Fire safety': ['Fire safety technician'],
    'Parking': ['Maintenance', 'Electrician', 'Plumber'],
    'Other': ['General repair', 'Electrician', 'Plumber'],
};

const NON_REPAIR_KEYWORDS = ['tuition', 'education', 'coding', 'tutor', 'school', 'babysit', 'cook', 'pet'];

function isNonRepairTrade(tradeText) {
    const lower = String(tradeText || '').toLowerCase();
    return NON_REPAIR_KEYWORDS.some((kw) => lower.includes(kw));
}

function tradeMatchesCategory(tradeText, trades) {
    const lower = String(tradeText || '').toLowerCase();
    if (!lower || isNonRepairTrade(lower)) return false;
    return trades.some((t) => {
        const keywords = String(t)
            .toLowerCase()
            .split(/[\s,&/]+/)
            .filter((w) => w.length >= 4 && w !== 'and' && w !== 'area' && w !== 'repair');
        if (lower.includes(String(t).toLowerCase())) return true;
        return keywords.some((kw) => lower.includes(kw));
    });
}

async function getSuggestedVendors(societyId, category) {
    const allRepair = [];
    const matched = [];
    const trades = CATEGORY_TO_TRADE_MAP[category] || ['General repair', 'Electrician', 'Plumber'];
    try {
        const spRes = await (0, supabase_1.query)(
            `SELECT * FROM service_providers WHERE society_id = $1 AND status = 'VERIFIED'`,
            [societyId]
        );
        for (const p of spRes.rows) {
            const trade = p.category || 'Service Provider';
            if (isNonRepairTrade(trade)) continue;
            const entry = {
                source: 'SERVICE_HUB',
                id: p.id,
                name: p.name,
                phone: p.phone || '',
                trade,
                rating: 4.8,
                jobsCompleted: 12,
                availability: 'Mon-Sat',
                openJobsCount: 0,
            };
            allRepair.push(entry);
            if (tradeMatchesCategory(trade, trades)) {
                matched.push(entry);
            }
        }
    } catch (err) {
        console.warn('[VENDORS] ServiceHub query fallback:', err);
    }
    try {
        const vRes = await (0, supabase_1.query)(
            `SELECT * FROM vendors WHERE society_id = $1 AND (is_active IS NULL OR is_active = true)`,
            [societyId]
        );
        for (const lv of vRes.rows) {
            const trade = lv.service_type || '';
            if (isNonRepairTrade(trade)) continue;
            const entry = {
                source: 'LOCAL',
                id: lv.id,
                name: lv.name,
                phone: lv.phone || '',
                trade,
                rating: Number(lv.rating) || 4.5,
                jobsCompleted: 8,
                availability: 'On-call',
                openJobsCount: 0,
            };
            allRepair.push(entry);
            if (tradeMatchesCategory(trade, trades)) {
                matched.push(entry);
            }
        }
    } catch (err) {
        console.warn('[VENDORS] Local vendors query fallback:', err);
    }
    const result = matched.length > 0 ? matched : allRepair;
    return result.sort((a, b) => b.rating - a.rating);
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
