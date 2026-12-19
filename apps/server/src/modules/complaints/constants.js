"use strict";

/**
 * Canonical R3 maintenance complaint categories and corresponding worker roles.
 */
const R3_CATEGORIES = ['Plumbing', 'Electrical', 'Security', 'Housekeeping', 'Other'];

const WORKER_ROLES = ['plumber', 'electrician', 'security', 'housekeeping', 'other'];

const CATEGORY_TO_ROLE = {
    Plumbing: 'plumber',
    Electrical: 'electrician',
    Security: 'security',
    Housekeeping: 'housekeeping',
    Other: 'other',
};

const ROLE_TO_CATEGORY = {
    plumber: 'Plumbing',
    electrician: 'Electrical',
    security: 'Security',
    housekeeping: 'Housekeeping',
    other: 'Other',
};

const ROLE_TO_LABEL = {
    plumber: 'Plumber',
    electrician: 'Electrician',
    security: 'Security',
    housekeeping: 'Housekeeping',
    other: 'Other',
};

function normalizeCategory(input) {
    if (!input)
        return 'Other';
    const raw = String(input).trim().toLowerCase();
    if (raw === 'plumbing' || raw === 'plumber' || raw.includes('plumb') || raw.includes('drain') || raw.includes('water') || raw.includes('pipe')) {
        return 'Plumbing';
    }
    if (raw === 'electrical' || raw === 'electrician' || raw.includes('electr') || raw.includes('power') || raw.includes('lift') || raw.includes('wiring') || raw.includes('light')) {
        return 'Electrical';
    }
    if (raw === 'security' || raw.includes('secur') || raw.includes('cctv') || raw.includes('guard') || raw.includes('gate') || raw.includes('intercom')) {
        return 'Security';
    }
    if (raw === 'housekeeping' || raw.includes('housekeep') || raw.includes('clean') || raw.includes('garb') || raw.includes('sanit') || raw.includes('sweeping') || raw.includes('waste') || raw.includes('garden')) {
        return 'Housekeeping';
    }
    return 'Other';
}

function normalizeWorkerRole(input) {
    if (!input)
        return 'other';
    const raw = String(input).trim().toLowerCase();
    if (WORKER_ROLES.includes(raw))
        return raw;
    const cat = normalizeCategory(raw);
    return CATEGORY_TO_ROLE[cat] || 'other';
}

function isWorkerRole(role) {
    return WORKER_ROLES.includes(String(role || '').toLowerCase());
}

function severityToPriority(severity) {
    const s = Number(severity) || 1;
    if (s >= 5)
        return 'CRITICAL';
    if (s === 4)
        return 'HIGH';
    if (s === 3)
        return 'MEDIUM';
    return 'LOW';
}

module.exports = {
    R3_CATEGORIES,
    WORKER_ROLES,
    CATEGORY_TO_ROLE,
    ROLE_TO_CATEGORY,
    ROLE_TO_LABEL,
    normalizeCategory,
    normalizeWorkerRole,
    isWorkerRole,
    severityToPriority,
};
