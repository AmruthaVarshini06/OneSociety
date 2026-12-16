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
function matchesCategorySlug(category, slug) {
    if (!slug)
        return true;
    const c = String(category || '').toLowerCase();
    const s = String(slug).toLowerCase();
    if (s.includes('domestic') || s.includes('maid') || s.includes('cook'))
        return c.includes('domestic') || c.includes('maid') || c.includes('cook');
    if (s.includes('tutor') || s.includes('education'))
        return c.includes('tuition') || c.includes('education') || c.includes('tutor');
    if (s.includes('electric'))
        return c.includes('electric');
    if (s.includes('plumb'))
        return c.includes('plumb');
    if (s.includes('repair'))
        return c.includes('repair');
    if (s.includes('music') || s.includes('dance'))
        return c.includes('music') || c.includes('dance');
    if (s.includes('fitness') || s.includes('yoga') || s.includes('gym'))
        return c.includes('fitness') || c.includes('yoga') || c.includes('gym');
    if (s.includes('beauty') || s.includes('salon'))
        return c.includes('beauty') || c.includes('salon');
    return c.includes(s.replace(/-/g, ' '));
}

async function listProviders(q) {
    let sql = `SELECT sp.*, u.role AS user_role, COALESCE(f.flat_number, f.number) AS flat_number, b.name AS block_name,
                      COALESCE(rev.avg_rating, 0) AS avg_rating,
                      COALESCE(rev.review_count, 0) AS review_count
               FROM service_providers sp
               LEFT JOIN users u ON sp.user_id = u.id
               LEFT JOIN flats f ON u.flat_id = f.id
               LEFT JOIN blocks b ON f.block_id = b.id
               LEFT JOIN (
                   SELECT provider_profile_id, ROUND(AVG(overall_rating)::numeric, 1) AS avg_rating, COUNT(*)::int AS review_count
                   FROM service_reviews
                   WHERE is_removed_by_president IS NOT TRUE
                   GROUP BY provider_profile_id
               ) rev ON rev.provider_profile_id = sp.id
               WHERE sp.society_id = $1`;
    const params = [q.societyId];
    if (q.onlyVerified) {
        sql += " AND sp.status = 'VERIFIED'";
    }
    sql += ' ORDER BY sp.name ASC';
    const res = await (0, supabase_1.query)(sql, params);
    const mapped = res.rows.map(r => {
        const providerType = (r.account_type === 'INTERNAL' || r.user_role === 'provider_internal') ? 'INTERNAL' : 'EXTERNAL';
        const isTemp = String(r.category || '').toLowerCase().includes('temporary');
        const accountType = providerType === 'INTERNAL' ? 'Neighbour' : (isTemp ? 'Temporary' : 'Permanent');
        const flatCode = r.flat_number && r.block_name ? `${r.block_name}-${r.flat_number}` : undefined;
        const monthlyPaise = Number(r.monthly_rate_paise) || 0;
        const dailyPaise = Number(r.daily_rate_paise) || 0;
        const hourlyPaise = Number(r.hourly_rate_paise) || 0;
        const indicativeRate = monthlyPaise > 0
            ? { amountPaise: monthlyPaise, unit: 'mo' }
            : dailyPaise > 0
                ? { amountPaise: dailyPaise, unit: 'day' }
                : hourlyPaise > 0
                    ? { amountPaise: hourlyPaise, unit: 'hr' }
                    : null;
        const ratingCount = Number(r.review_count) || 0;
        const averageRating = ratingCount > 0 ? Number(r.avg_rating) : null;
        return {
            _id: r.id,
            id: r.id,
            societyId: r.society_id,
            userId: r.user_id,
            name: r.name,
            phone: r.phone,
            category: r.category,
            categorySlug: (r.category || '').toLowerCase().replace(/\s+/g, '-'),
            optionsOffered: [r.category || 'Service Provider'],
            providerType,
            accountType,
            flatCode,
            status: r.status,
            hourlyRatePaise: hourlyPaise,
            dailyRatePaise: dailyPaise,
            monthlyRatePaise: monthlyPaise,
            indicativeRate,
            averageRating,
            ratingAverage: averageRating,
            ratingCount,
            reviewCount: ratingCount,
            experienceYears: Number(r.experience_years) || 0,
            trustScore: 100,
            profilePhotoUrl: r.profile_photo_url,
            availability: 'AVAILABLE',
        };
    });
    return mapped.filter(p => {
        if (q.providerType && p.providerType !== q.providerType)
            return false;
        if (q.categorySlug && !matchesCategorySlug(p.category, q.categorySlug))
            return false;
        const catLower = String(p.category || '').toLowerCase();
        const isExplicitTemp = catLower.includes('temporary');
        const isExplicitPerm = catLower.includes('permanent');
        if (q.workType === 'TEMPORARY') {
            if (isExplicitPerm)
                return false;
            if (!isExplicitTemp && p.dailyRatePaise <= 0 && p.hourlyRatePaise <= 0)
                return false;
        }
        if (q.workType === 'PERMANENT') {
            if (isExplicitTemp)
                return false;
            if (!isExplicitPerm && p.monthlyRatePaise <= 0)
                return false;
        }
        if (q.minRating && (!p.averageRating || p.averageRating < q.minRating))
            return false;
        return true;
    });
}
async function getProviderById(id) {
    const res = await (0, supabase_1.query)(`SELECT sp.*, u.role AS user_role, COALESCE(f.flat_number, f.number) AS flat_number, b.name AS block_name,
              COALESCE(rev.avg_rating, 0) AS avg_rating,
              COALESCE(rev.review_count, 0) AS review_count
       FROM service_providers sp
       LEFT JOIN users u ON sp.user_id = u.id
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       LEFT JOIN (
           SELECT provider_profile_id, ROUND(AVG(overall_rating)::numeric, 1) AS avg_rating, COUNT(*)::int AS review_count
           FROM service_reviews
           WHERE is_removed_by_president IS NOT TRUE
           GROUP BY provider_profile_id
       ) rev ON rev.provider_profile_id = sp.id
       WHERE sp.id = $1 OR sp.user_id = $1`, [id]);
    if (res.rows.length === 0)
        return null;
    const r = res.rows[0];
    const providerType = (r.account_type === 'INTERNAL' || r.user_role === 'provider_internal') ? 'INTERNAL' : 'EXTERNAL';
    const isTemp = String(r.category || '').toLowerCase().includes('temporary');
    const accountType = providerType === 'INTERNAL' ? 'Neighbour' : (isTemp ? 'Temporary' : 'Permanent');
    const flatCode = r.flat_number && r.block_name ? `${r.block_name}-${r.flat_number}` : undefined;
    const monthlyPaise = Number(r.monthly_rate_paise) || 0;
    const dailyPaise = Number(r.daily_rate_paise) || 0;
    const hourlyPaise = Number(r.hourly_rate_paise) || 0;
    const indicativeRate = monthlyPaise > 0
        ? { amountPaise: monthlyPaise, unit: 'mo' }
        : dailyPaise > 0
            ? { amountPaise: dailyPaise, unit: 'day' }
            : hourlyPaise > 0
                ? { amountPaise: hourlyPaise, unit: 'hr' }
                : null;
    const ratingCount = Number(r.review_count) || 0;
    const averageRating = ratingCount > 0 ? Number(r.avg_rating) : null;
    return {
        _id: r.id,
        id: r.id,
        societyId: r.society_id,
        userId: r.user_id,
        name: r.name,
        phone: r.phone,
        category: r.category,
        categorySlug: (r.category || '').toLowerCase().replace(/\s+/g, '-'),
        providerType,
        accountType,
        flatCode,
        status: r.status,
        hourlyRatePaise: hourlyPaise,
        dailyRatePaise: dailyPaise,
        monthlyRatePaise: monthlyPaise,
        indicativeRate,
        averageRating,
        ratingAverage: averageRating,
        ratingCount,
        reviewCount: ratingCount,
        experienceYears: Number(r.experience_years) || 0,
        trustScore: 100,
        profilePhotoUrl: r.profile_photo_url,
        optionsOffered: [r.category || 'Service Provider'],
    };
}
async function registerInternalProvider(data) {
    const existing = await (0, supabase_1.query)('SELECT id FROM service_providers WHERE user_id = $1 LIMIT 1', [data.userId]);
    const hourlyPaise = Number(data.hourlyRatePaise) || 25000;
    const dailyPaise = Number(data.dailyRatePaise) || 100000;
    const monthlyPaise = Number(data.monthlyRatePaise) || 300000;
    const expYears = Number(data.experienceYears) || 2;
    if (existing.rows.length > 0) {
        const res = await (0, supabase_1.query)(`UPDATE service_providers
         SET name = COALESCE(NULLIF($1, ''), name),
             phone = COALESCE(NULLIF($2, ''), phone),
             category = COALESCE(NULLIF($3, ''), category),
             experience_years = $4,
             hourly_rate_paise = $5,
             daily_rate_paise = $6,
             monthly_rate_paise = $7
         WHERE id = $8
         RETURNING *`, [data.name || '', data.phone || '', data.category || '', expYears, hourlyPaise, dailyPaise, monthlyPaise, existing.rows[0].id]);
        return res.rows[0];
    }
    const res = await (0, supabase_1.query)(`INSERT INTO service_providers (society_id, user_id, account_type, name, phone, category, status, hourly_rate_paise, daily_rate_paise, monthly_rate_paise, experience_years)
     VALUES ($1, $2, 'INTERNAL', $3, $4, $5, 'PENDING_VERIFICATION', $6, $7, $8, $9)
     RETURNING *`, [data.societyId, data.userId, data.name || 'Resident Provider', data.phone || '', data.category || 'Education & Tutoring', hourlyPaise, dailyPaise, monthlyPaise, expYears]);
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
function mapDocument(r) {
    return {
        id: r.id,
        _id: r.id,
        providerId: r.provider_id,
        userId: r.user_id,
        docType: r.doc_type,
        title: r.title,
        fileUrl: r.file_url,
        expiryDate: r.expiry_date,
        status: r.status || 'PENDING',
        reviewerNote: r.reviewer_note,
        reviewerId: r.reviewer_id,
        createdAt: r.created_at,
    };
}
async function uploadProviderDocument(data) {
    const res = await (0, supabase_1.query)(`INSERT INTO provider_documents (provider_id, user_id, doc_type, title, file_url, expiry_date, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')
     RETURNING *`, [
        data.providerId || null,
        data.userId || null,
        data.docType || 'GOVERNMENT_ID',
        data.title || 'Verification Document',
        data.fileUrl || null,
        data.expiryDate ? new Date(data.expiryDate).toISOString().slice(0, 10) : null,
    ]);
    return mapDocument(res.rows[0]);
}
async function getProviderDocuments(providerId, userId, role) {
    const res = await (0, supabase_1.query)(`SELECT * FROM provider_documents
     WHERE provider_id = $1 OR user_id = $1 OR ($2::uuid IS NOT NULL AND user_id = $2)
     ORDER BY created_at DESC`, [providerId, role === 'president' ? null : (userId || null)]);
    return res.rows.map(mapDocument);
}
async function reviewProvider(id, decision, notes, presidentId) {
    const status = (decision === 'APPROVE' || decision === 'APPROVED') ? 'VERIFIED' : (decision === 'REJECT' || decision === 'REJECTED') ? 'REJECTED' : 'SUSPENDED';
    const res = await (0, supabase_1.query)(`UPDATE service_providers SET status = $1 WHERE id = $2 RETURNING *`, [status, id]);
    return res.rows[0];
}
async function reviewDocument(docId, status, reviewerNote, presidentId) {
    const normalized = status === 'APPROVE' || status === 'APPROVED' ? 'APPROVED' : 'REJECTED';
    const res = await (0, supabase_1.query)(`UPDATE provider_documents
     SET status = $1, reviewer_note = $2, reviewer_id = $3
     WHERE id = $4
     RETURNING *`, [normalized, reviewerNote || null, presidentId || null, docId]);
    if (res.rows.length === 0)
        throw new Error('Document not found');
    return mapDocument(res.rows[0]);
}
