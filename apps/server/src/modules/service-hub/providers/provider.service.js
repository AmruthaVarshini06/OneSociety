"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listProviders = listProviders;
exports.getProviderById = getProviderById;
exports.registerInternalProvider = registerInternalProvider;
exports.createExternalProviderAccount = createExternalProviderAccount;
exports.updateProviderProfile = updateProviderProfile;
exports.convertToPermanent = convertToPermanent;
exports.uploadProviderDocument = uploadProviderDocument;
exports.getProviderDocuments = getProviderDocuments;
exports.reviewProvider = reviewProvider;
exports.reviewDocument = reviewDocument;
const supabase_1 = require("../../../config/supabase");
const argon2_1 = __importDefault(require("argon2"));
async function listProviders(q) {
    let sql = 'SELECT * FROM service_providers WHERE society_id = $1';
    const params = [q.societyId];
    if (q.onlyVerified) {
        sql += " AND status = 'VERIFIED'";
    }
    sql += ' ORDER BY name ASC';
    const res = await (0, supabase_1.query)(sql, params);
    return res.rows.map(r => ({
        _id: r.id,
        id: r.id,
        societyId: r.society_id,
        userId: r.user_id,
        name: r.name,
        phone: r.phone,
        category: r.category,
        categorySlug: (r.category || '').toLowerCase().replace(/\s+/g, '-'),
        optionsOffered: [r.category || 'Service Provider'],
        status: r.status,
        hourlyRatePaise: Number(r.hourly_rate_paise) || 0,
        dailyRatePaise: Number(r.daily_rate_paise) || 0,
        monthlyRatePaise: Number(r.monthly_rate_paise) || 0,
        ratingAverage: 4.8,
        reviewCount: 15,
        profilePhotoUrl: r.profile_photo_url,
        availability: 'AVAILABLE',
    }));
}
async function getProviderById(id) {
    const res = await (0, supabase_1.query)('SELECT * FROM service_providers WHERE id = $1', [id]);
    if (res.rows.length === 0)
        return null;
    const r = res.rows[0];
    return {
        _id: r.id,
        id: r.id,
        societyId: r.society_id,
        userId: r.user_id,
        name: r.name,
        phone: r.phone,
        category: r.category,
        status: r.status,
        hourlyRatePaise: Number(r.hourly_rate_paise) || 0,
        dailyRatePaise: Number(r.daily_rate_paise) || 0,
        monthlyRatePaise: Number(r.monthly_rate_paise) || 0,
        ratingAverage: 4.8,
        reviewCount: 15,
        profilePhotoUrl: r.profile_photo_url,
        optionsOffered: [r.category || 'Service Provider'],
    };
}
async function registerInternalProvider(data) {
    const res = await (0, supabase_1.query)(`INSERT INTO service_providers (society_id, user_id, account_type, name, phone, category, status)
     VALUES ($1, $2, 'PERMANENT', $3, $4, $5, 'VERIFIED')
     RETURNING *`, [data.societyId, data.userId, data.name || 'Resident Provider', data.phone || '', data.category || 'Other']);
    return res.rows[0];
}
async function createExternalProviderAccount(data) {
    const defaultPass = data.password || 'Provider#123';
    const hash = await argon2_1.default.hash(defaultPass);
    const uRes = await (0, supabase_1.query)(`INSERT INTO users (username, password_hash, role, society_id, is_active)
     VALUES ($1, $2, 'provider_external', $3, true)
     RETURNING id, username`, [data.username.toLowerCase().trim(), hash, data.societyId]);
    const newUser = uRes.rows[0];
    const pRes = await (0, supabase_1.query)(`INSERT INTO service_providers (society_id, user_id, account_type, name, phone, category, status)
     VALUES ($1, $2, 'TEMPORARY', $3, $4, $5, 'VERIFIED')
     RETURNING *`, [data.societyId, newUser.id, data.name, data.phone, data.category || 'Maid']);
    return {
        user: newUser,
        profile: pRes.rows[0],
        initialPassword: defaultPass,
    };
}
async function updateProviderProfile(userId, updates) {
    const res = await (0, supabase_1.query)(`UPDATE service_providers
     SET name = COALESCE($1, name), phone = COALESCE($2, phone), category = COALESCE($3, category)
     WHERE user_id = $4
     RETURNING *`, [updates.name, updates.phone, updates.category, userId]);
    return res.rows[0];
}
async function convertToPermanent(providerId, presidentId) {
    const res = await (0, supabase_1.query)(`UPDATE service_providers SET account_type = 'PERMANENT' WHERE id = $1 RETURNING *`, [providerId]);
    return res.rows[0];
}
async function uploadProviderDocument(data) {
    return { id: 'doc-' + Date.now(), status: 'VERIFIED' };
}
async function getProviderDocuments(providerId, userId, role) {
    return [];
}
async function reviewProvider(id, decision, notes, presidentId) {
    const status = decision === 'APPROVED' ? 'VERIFIED' : decision === 'REJECTED' ? 'REJECTED' : 'SUSPENDED';
    const res = await (0, supabase_1.query)(`UPDATE service_providers SET status = $1 WHERE id = $2 RETURNING *`, [status, id]);
    return res.rows[0];
}
async function reviewDocument(docId, status, reviewerNote, presidentId) {
    return { id: docId, status, reviewerNote, reviewerId: presidentId };
}
