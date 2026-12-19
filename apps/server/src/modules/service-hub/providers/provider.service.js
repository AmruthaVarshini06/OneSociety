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
exports.listMyOfferings = listMyOfferings;
exports.createOffering = createOffering;
exports.updateOffering = updateOffering;
exports.toggleOfferingActive = toggleOfferingActive;
exports.deleteOffering = deleteOffering;
exports.getExternalProvidersForAdmin = getExternalProvidersForAdmin;
exports.updateExternalProvider = updateExternalProvider;
exports.verifyExternalProvider = verifyExternalProvider;
exports.setExternalProviderActive = setExternalProviderActive;
exports.removeExternalProvider = removeExternalProvider;
exports.getExternalProviderDashboard = getExternalProviderDashboard;
exports.updateProviderAvailability = updateProviderAvailability;
const supabase_1 = require("../../../config/supabase");
const argon2_1 = __importDefault(require("argon2"));
const notification_service_1 = require("../../../shared/notifications/notification.service");
function matchesCategorySlug(category, slug) {
    if (!slug || slug === 'all')
        return true;
    const c = String(category || '').toLowerCase();
    const s = String(slug).toLowerCase();
    if (s.includes('domestic') || s.includes('maid') || s.includes('cook') || s.includes('clean'))
        return c.includes('domestic') || c.includes('maid') || c.includes('cook') || c.includes('clean');
    if (s.includes('tutor') || s.includes('education'))
        return c.includes('tuition') || c.includes('education') || c.includes('tutor');
    if (s.includes('electric'))
        return c.includes('electric');
    if (s.includes('plumb'))
        return c.includes('plumb');
    if (s.includes('carpenter'))
        return c.includes('carpenter');
    if (s.includes('ac') || s.includes('appliance'))
        return c.includes('ac') || c.includes('appliance') || c.includes('repair');
    if (s.includes('paint'))
        return c.includes('paint');
    if (s.includes('computer') || s.includes('tech') || s.includes('it'))
        return c.includes('computer') || c.includes('tech');
    if (s.includes('repair'))
        return c.includes('repair') || c.includes('electric') || c.includes('plumb') || c.includes('carpenter') || c.includes('ac') || c.includes('paint');
    if (s.includes('music') || s.includes('dance'))
        return c.includes('music') || c.includes('dance');
    if (s.includes('fitness') || s.includes('yoga') || s.includes('gym'))
        return c.includes('fitness') || c.includes('yoga') || c.includes('gym');
    if (s.includes('beauty') || s.includes('salon'))
        return c.includes('beauty') || c.includes('salon');
    if (s.includes('other'))
        return true;
    return c.includes(s.replace(/-/g, ' '));
}

async function listProviders(q) {
    let sql = `SELECT sp.*, u.role AS user_role, u.username, u.is_active AS user_active, COALESCE(f.flat_number, f.number) AS flat_number, b.name AS block_name,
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
               WHERE sp.society_id = $1 AND COALESCE(sp.is_removed, false) = false`;
    const params = [q.societyId];
    if (q.onlyVerified) {
        sql += " AND sp.status = 'VERIFIED' AND COALESCE(sp.is_active, true) = true AND COALESCE(u.is_active, true) = true";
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
            title: r.title || r.category,
            description: r.description || '',
            availability: r.availability || 'AVAILABLE',
            workingHours: r.working_hours || '09:00 - 18:00',
            contactPreferences: r.contact_preferences || 'In-App Chat',
            serviceDetails: r.service_details || {},
            isActive: r.is_active !== false && r.user_active !== false,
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
        title: r.title || r.category,
        description: r.description || '',
        availability: r.availability || 'AVAILABLE',
        workingHours: r.working_hours || '09:00 - 18:00',
        contactPreferences: r.contact_preferences || 'In-App Chat',
        isActive: r.is_active !== false,
        optionsOffered: [r.title || r.category || 'Service Provider'],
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
     VALUES ($1, $2, 'INTERNAL', $3, $4, $5, 'VERIFIED', $6, $7, $8, $9)
     RETURNING *`, [data.societyId, data.userId, data.name || 'Resident Provider', data.phone || '', data.category || 'Education & Tutoring', hourlyPaise, dailyPaise, monthlyPaise, expYears]);
    return res.rows[0];
}
function resolveExternalProviderType(rawCat, userRole) {
    const role = String(userRole || '').toLowerCase();
    const cat = String(rawCat || '').toUpperCase();
    if (role === 'plumber' || cat.includes('PLUMB')) {
        return { category: 'PLUMBER', role: 'plumber', serviceCategory: 'plumber', serviceRole: 'plumber', title: 'Plumber', label: 'Plumber' };
    }
    if (role === 'electrician' || cat.includes('ELECTRIC')) {
        return { category: 'ELECTRICIAN', role: 'electrician', serviceCategory: 'electrician', serviceRole: 'electrician', title: 'Electrician', label: 'Electrician' };
    }
    if (role === 'security' || cat.includes('SECURITY')) {
        return { category: 'SECURITY', role: 'security', serviceCategory: 'security', serviceRole: 'security', title: 'Security Staff', label: 'Security' };
    }
    if (role === 'housekeeping' || cat.includes('HOUSEKEEP')) {
        return { category: 'HOUSEKEEPING', role: 'housekeeping', serviceCategory: 'housekeeping', serviceRole: 'housekeeping', title: 'Housekeeping Staff', label: 'Housekeeping' };
    }
    if (role === 'other' || cat === 'OTHER' || cat.includes('MAINTENANCE')) {
        return { category: 'OTHER', role: 'other', serviceCategory: 'other', serviceRole: 'other', title: 'Maintenance Worker', label: 'Other' };
    }
    if (role === 'tutor_external' || cat.includes('TUTOR') || cat.includes('EDUCATION')) {
        return { category: 'TUTOR', role: 'tutor_external', serviceCategory: null, serviceRole: null, title: 'External Tutor', label: 'Tutor' };
    }
    return { category: 'MAID', role: 'maid_external', serviceCategory: null, serviceRole: null, title: 'External Maid / Domestic Help', label: 'Maid' };
}

async function createExternalProviderAccount(data) {
    const cleanUsername = String(data.username || '').toLowerCase().trim();
    if (!cleanUsername || !data.name || !data.phone) {
        throw Object.assign(new Error('Full name, username, and phone number are required'), { statusCode: 400 });
    }
    if (cleanUsername.length < 3) {
        throw Object.assign(new Error('Username must be at least 3 characters'), { statusCode: 400 });
    }
    const rawPass = String(data.oneTimePassword || data.password || ('OnePass#' + Math.floor(1000 + Math.random() * 9000))).trim();
    if (rawPass.length < 6) {
        throw Object.assign(new Error('Password must be at least 6 characters'), { statusCode: 400 });
    }
    const existingUser = await (0, supabase_1.query)('SELECT id FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1', [cleanUsername]);
    if (existingUser.rows.length > 0) {
        throw Object.assign(new Error('Username already exists. Please choose another username.'), { statusCode: 409 });
    }
    const rawCat = String(data.serviceCategory || data.category || data.categorySlug || 'MAID').toUpperCase();
    const resolved = resolveExternalProviderType(rawCat);
    const normalizedCategory = resolved.category;
    const externalRole = resolved.role;
    const defaultPass = rawPass;
    const hash = await argon2_1.default.hash(defaultPass);
    const uRes = await (0, supabase_1.query)(`INSERT INTO users (username, email, full_name, phone, password_hash, role, society_id, service_category, approval_status, must_change_password, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'APPROVED', false, true)
     RETURNING id, username, email, full_name, phone, role, service_category, is_active`, [
        cleanUsername,
        data.email ? String(data.email).trim() : null,
        String(data.name).trim(),
        String(data.phone).trim(),
        hash,
        externalRole,
        data.societyId,
        resolved.serviceCategory,
    ]);
    const newUser = uRes.rows[0];
    const verificationStatus = ['VERIFIED', 'PENDING', 'REJECTED'].includes(String(data.verificationStatus || '').toUpperCase())
        ? String(data.verificationStatus).toUpperCase()
        : 'PENDING';
    const serviceDetails = data.serviceDetails && typeof data.serviceDetails === 'object' ? data.serviceDetails : {};
    const expYears = Number(data.experienceYears) || 0;
    const pRes = await (0, supabase_1.query)(`INSERT INTO service_providers (
        society_id, user_id, account_type, name, phone, email, gender, address, emergency_contact,
        category, service_role, title, description, experience_years, availability, working_hours,
        profile_photo_url, service_details, status, is_active, is_removed
     ) VALUES ($1, $2, 'EXTERNAL', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, true, false)
     RETURNING *`, [
        data.societyId,
        newUser.id,
        String(data.name).trim(),
        String(data.phone).trim(),
        data.email ? String(data.email).trim() : null,
        data.gender || null,
        data.address || null,
        data.emergencyContact || null,
        normalizedCategory,
        resolved.serviceRole,
        resolved.title,
        data.description || serviceDetails.description || '',
        expYears,
        data.availability || serviceDetails.availableDays || 'Mon - Sat',
        data.workingHours || serviceDetails.workingHours || '08:00 - 18:00',
        data.profilePhotoUrl || null,
        JSON.stringify(serviceDetails),
        verificationStatus,
    ]);
    const profile = pRes.rows[0];
    if (Array.isArray(data.documents) && data.documents.length > 0) {
        for (const doc of data.documents) {
            if (!doc?.title && !doc?.docType)
                continue;
            await (0, supabase_1.query)(`INSERT INTO provider_documents (provider_id, user_id, doc_type, title, file_url, expiry_date, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`, [
                profile.id,
                newUser.id,
                doc.docType || 'IDENTITY_PROOF',
                doc.title || 'Masked Identity Document',
                doc.fileUrl || 'private://documents/verified-id',
                doc.expiryDate || null,
                verificationStatus === 'VERIFIED' ? 'APPROVED' : 'PENDING',
            ]);
        }
    }
    return {
        user: newUser,
        profile,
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
    const res = await (0, supabase_1.query)(`INSERT INTO provider_documents (provider_id, user_id, doc_type, title, file_url, expiry_date, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')
     RETURNING *`, [
        data.providerId || null,
        data.userId || null,
        data.docType || 'IDENTITY_PROOF',
        data.title || 'Identity Document',
        data.fileUrl || 'private://documents/uploaded',
        data.expiryDate || null,
    ]);
    return res.rows[0];
}
async function getProviderDocuments(providerId, userId, role) {
    const provRes = await (0, supabase_1.query)('SELECT id, user_id, society_id FROM service_providers WHERE id = $1 OR user_id = $1 LIMIT 1', [providerId]);
    const prov = provRes.rows[0];
    if (!prov)
        return [];
    if (role !== 'president' && prov.user_id?.toString() !== userId?.toString()) {
        throw Object.assign(new Error('Forbidden: identity documents are restricted to administrators'), { statusCode: 403 });
    }
    const res = await (0, supabase_1.query)('SELECT id, provider_id, doc_type, title, file_url, expiry_date, status, reviewer_note, created_at FROM provider_documents WHERE provider_id = $1 OR user_id = $2 ORDER BY created_at DESC', [prov.id, prov.user_id]);
    return res.rows;
}
async function reviewProvider(id, decision, notes, presidentId) {
    const status = decision === 'APPROVED' ? 'VERIFIED' : decision === 'REJECTED' ? 'REJECTED' : 'SUSPENDED';
    const res = await (0, supabase_1.query)(`UPDATE service_providers SET status = $1 WHERE id = $2 RETURNING *`, [status, id]);
    return res.rows[0];
}
async function reviewDocument(docId, status, reviewerNote, presidentId) {
    return { id: docId, status, reviewerNote, reviewerId: presidentId };
}
async function listMyOfferings(userId) {
    const res = await (0, supabase_1.query)(`SELECT * FROM service_providers WHERE user_id = $1 ORDER BY created_at DESC`, [userId]);
    return res.rows.map((r) => ({
        id: r.id,
        _id: r.id,
        societyId: r.society_id,
        userId: r.user_id,
        providerType: r.account_type === 'INTERNAL' ? 'RESIDENT' : 'EXTERNAL',
        name: r.name,
        phone: r.phone,
        category: r.category,
        title: r.title || r.category,
        description: r.description || '',
        experienceYears: Number(r.experience_years) || 0,
        availability: r.availability || 'Flexible',
        workingHours: r.working_hours || '09:00 - 18:00',
        contactPreferences: r.contact_preferences || 'In-App Chat',
        hourlyRatePaise: Number(r.hourly_rate_paise) || 0,
        dailyRatePaise: Number(r.daily_rate_paise) || 0,
        monthlyRatePaise: Number(r.monthly_rate_paise) || 0,
        status: r.status,
        isActive: r.is_active !== false,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
    }));
}
async function createOffering(data) {
    const userRes = await (0, supabase_1.query)('SELECT full_name, username, phone FROM users WHERE id = $1', [data.userId]);
    const u = userRes.rows[0] || {};
    const displayName = (data.name || u.full_name || u.username || 'Resident Provider').trim();
    const phone = (data.phone || u.phone || '').trim();
    const expYears = Number(data.experienceYears) || 0;
    const pricePaise = Number(data.pricePaise) || Number(data.hourlyRatePaise) || 0;
    const res = await (0, supabase_1.query)(`INSERT INTO service_providers (
        society_id, user_id, account_type, name, phone, category, title, description,
        experience_years, availability, working_hours, contact_preferences,
        hourly_rate_paise, daily_rate_paise, monthly_rate_paise, status, is_active
     ) VALUES ($1, $2, 'INTERNAL', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'VERIFIED', true)
     RETURNING *`, [
        data.societyId,
        data.userId,
        displayName,
        phone,
        data.category || 'Other',
        data.title || data.category || 'Resident Service',
        data.description || '',
        expYears,
        data.availability || 'Weekdays & Weekends',
        data.workingHours || '09:00 - 18:00',
        data.contactPreferences || 'In-App Chat',
        pricePaise,
        Number(data.dailyRatePaise) || 0,
        Number(data.monthlyRatePaise) || 0,
    ]);
    return res.rows[0];
}
async function updateOffering(offeringId, userId, data) {
    const existing = await (0, supabase_1.query)('SELECT * FROM service_providers WHERE id = $1', [offeringId]);
    if (existing.rows.length === 0)
        throw Object.assign(new Error('Service offering not found'), { statusCode: 404 });
    if (existing.rows[0].user_id?.toString() !== userId)
        throw Object.assign(new Error('Forbidden: not your offering'), { statusCode: 403 });
    const pricePaise = data.pricePaise !== undefined ? Number(data.pricePaise) : undefined;
    const res = await (0, supabase_1.query)(`UPDATE service_providers
     SET category = COALESCE(NULLIF($1, ''), category),
         title = COALESCE(NULLIF($2, ''), title),
         description = COALESCE($3, description),
         experience_years = COALESCE($4, experience_years),
         availability = COALESCE(NULLIF($5, ''), availability),
         working_hours = COALESCE(NULLIF($6, ''), working_hours),
         contact_preferences = COALESCE(NULLIF($7, ''), contact_preferences),
         hourly_rate_paise = COALESCE($8, hourly_rate_paise),
         updated_at = NOW()
     WHERE id = $9 AND user_id = $10
     RETURNING *`, [
        data.category || '',
        data.title || '',
        data.description !== undefined ? data.description : null,
        data.experienceYears !== undefined ? Number(data.experienceYears) : null,
        data.availability || '',
        data.workingHours || '',
        data.contactPreferences || '',
        pricePaise !== undefined ? pricePaise : null,
        offeringId,
        userId,
    ]);
    return res.rows[0];
}
async function toggleOfferingActive(offeringId, userId, isActive) {
    const existing = await (0, supabase_1.query)('SELECT * FROM service_providers WHERE id = $1', [offeringId]);
    if (existing.rows.length === 0)
        throw Object.assign(new Error('Service offering not found'), { statusCode: 404 });
    if (existing.rows[0].user_id?.toString() !== userId)
        throw Object.assign(new Error('Forbidden: not your offering'), { statusCode: 403 });
    const nextActive = typeof isActive === 'boolean' ? isActive : !(existing.rows[0].is_active !== false);
    const res = await (0, supabase_1.query)(`UPDATE service_providers SET is_active = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3 RETURNING *`, [nextActive, offeringId, userId]);
    return res.rows[0];
}
async function deleteOffering(offeringId, userId) {
    const existing = await (0, supabase_1.query)('SELECT * FROM service_providers WHERE id = $1', [offeringId]);
    if (existing.rows.length === 0)
        throw Object.assign(new Error('Service offering not found'), { statusCode: 404 });
    if (existing.rows[0].user_id?.toString() !== userId)
        throw Object.assign(new Error('Forbidden: not your offering'), { statusCode: 403 });
    await (0, supabase_1.query)('DELETE FROM service_providers WHERE id = $1 AND user_id = $2', [offeringId, userId]);
    return { deleted: true, id: offeringId };
}
async function getExternalProvidersForAdmin(societyId) {
    const res = await (0, supabase_1.query)(`SELECT sp.*, u.username, u.role AS user_role, u.is_active AS user_active,
              (SELECT COUNT(*)::int FROM provider_documents pd WHERE pd.provider_id = sp.id) AS doc_count
       FROM service_providers sp
       LEFT JOIN users u ON sp.user_id = u.id
       WHERE sp.society_id = $1
         AND COALESCE(sp.is_removed, false) = false
         AND (
           sp.account_type <> 'INTERNAL'
           OR u.role IN ('provider_external', 'maid_external', 'tutor_external', 'plumber', 'electrician', 'security', 'housekeeping', 'other')
         )
       ORDER BY sp.created_at DESC`, [societyId]);
    return res.rows.map((r) => {
        const resolved = resolveExternalProviderType(r.category, r.user_role);
        const isActive = r.is_active !== false && r.user_active !== false;
        const verificationStatus = r.status === 'PENDING_VERIFICATION' ? 'PENDING' : (r.status || 'PENDING');
        return {
            id: r.id,
            _id: r.id,
            userId: r.user_id,
            username: r.username || '',
            role: r.user_role || resolved.role,
            serviceRole: r.service_role || resolved.serviceRole,
            name: r.name,
            phone: r.phone || '',
            email: r.email || '',
            gender: r.gender || '',
            address: r.address || '',
            emergencyContact: r.emergency_contact || '',
            profilePhotoUrl: r.profile_photo_url || null,
            category: resolved.category,
            rawCategory: r.category,
            experienceYears: Number(r.experience_years) || 0,
            availability: r.availability || 'Mon - Sat',
            workingHours: r.working_hours || '08:00 - 18:00',
            description: r.description || '',
            serviceDetails: r.service_details || {},
            verificationStatus,
            rejectionReason: r.rejection_reason || null,
            isActive,
            docCount: Number(r.doc_count) || 0,
            createdAt: r.created_at,
        };
    });
}
async function updateExternalProvider(providerId, societyId, updates) {
    const existingRes = await (0, supabase_1.query)('SELECT * FROM service_providers WHERE id = $1 AND society_id = $2', [providerId, societyId]);
    const existing = existingRes.rows[0];
    if (!existing)
        throw Object.assign(new Error('External provider not found'), { statusCode: 404 });
    const mergedDetails = { ...(existing.service_details || {}), ...(updates.serviceDetails || {}) };
    const res = await (0, supabase_1.query)(`UPDATE service_providers
     SET name = COALESCE(NULLIF($1, ''), name),
         phone = COALESCE(NULLIF($2, ''), phone),
         email = COALESCE($3, email),
         address = COALESCE($4, address),
         emergency_contact = COALESCE($5, emergency_contact),
         experience_years = COALESCE($6, experience_years),
         availability = COALESCE(NULLIF($7, ''), availability),
         working_hours = COALESCE(NULLIF($8, ''), working_hours),
         description = COALESCE($9, description),
         service_details = $10,
         updated_at = NOW()
     WHERE id = $11 AND society_id = $12
     RETURNING *`, [
        updates.name || '',
        updates.phone || '',
        updates.email !== undefined ? updates.email : null,
        updates.address !== undefined ? updates.address : null,
        updates.emergencyContact !== undefined ? updates.emergencyContact : null,
        updates.experienceYears !== undefined ? Number(updates.experienceYears) : null,
        updates.availability || '',
        updates.workingHours || '',
        updates.description !== undefined ? updates.description : null,
        JSON.stringify(mergedDetails),
        providerId,
        societyId,
    ]);
    if (existing.user_id && (updates.name || updates.phone || updates.email)) {
        await (0, supabase_1.query)(`UPDATE users SET full_name = COALESCE(NULLIF($1, ''), full_name), phone = COALESCE(NULLIF($2, ''), phone), email = COALESCE($3, email) WHERE id = $4`, [updates.name || '', updates.phone || '', updates.email !== undefined ? updates.email : null, existing.user_id]);
    }
    return res.rows[0];
}
async function verifyExternalProvider(providerId, societyId, status, reason, presidentId) {
    const existingRes = await (0, supabase_1.query)('SELECT * FROM service_providers WHERE id = $1 AND society_id = $2', [providerId, societyId]);
    const existing = existingRes.rows[0];
    if (!existing)
        throw Object.assign(new Error('External provider not found'), { statusCode: 404 });
    const normalized = ['VERIFIED', 'PENDING', 'REJECTED'].includes(String(status || '').toUpperCase())
        ? String(status).toUpperCase()
        : 'PENDING';
    const res = await (0, supabase_1.query)(`UPDATE service_providers
     SET status = $1,
         rejection_reason = $2,
         updated_at = NOW()
     WHERE id = $3 AND society_id = $4
     RETURNING *`, [normalized, normalized === 'REJECTED' ? (reason || 'Verification documents rejected') : null, providerId, societyId]);
    await (0, supabase_1.query)(`UPDATE provider_documents SET status = $1, reviewer_note = $2, reviewer_id = $3 WHERE provider_id = $4`, [normalized === 'VERIFIED' ? 'APPROVED' : normalized, reason || null, presidentId, providerId]);
    return res.rows[0];
}
async function setExternalProviderActive(providerId, societyId, isActive) {
    const existingRes = await (0, supabase_1.query)('SELECT * FROM service_providers WHERE id = $1 AND society_id = $2', [providerId, societyId]);
    const existing = existingRes.rows[0];
    if (!existing)
        throw Object.assign(new Error('External provider not found'), { statusCode: 404 });
    const nextActive = Boolean(isActive);
    const res = await (0, supabase_1.query)(`UPDATE service_providers SET is_active = $1, updated_at = NOW() WHERE id = $2 AND society_id = $3 RETURNING *`, [nextActive, providerId, societyId]);
    if (existing.user_id) {
        await (0, supabase_1.query)('UPDATE users SET is_active = $1 WHERE id = $2', [nextActive, existing.user_id]);
        if (!nextActive) {
            const pendingReqs = await (0, supabase_1.query)(`SELECT DISTINCT seeker_id FROM service_agreements WHERE provider_user_id = $1 AND status IN ('PENDING', 'ACCEPTED', 'IN_PROGRESS')`, [existing.user_id]);
            for (const row of pendingReqs.rows) {
                if (row.seeker_id) {
                    await (0, notification_service_1.sendNotification)(row.seeker_id.toString(), 'Provider Temporarily Unavailable', `${existing.name} has been temporarily deactivated by the society president.`, 'SERVICE_PROVIDER_DEACTIVATED', providerId, { providerId });
                }
            }
        }
    }
    return res.rows[0];
}
async function removeExternalProvider(providerId, societyId) {
    const existingRes = await (0, supabase_1.query)('SELECT id, user_id FROM service_providers WHERE id = $1 AND society_id = $2', [providerId, societyId]);
    const existing = existingRes.rows[0];
    if (!existing)
        throw Object.assign(new Error('External provider not found'), { statusCode: 404 });
    await (0, supabase_1.query)('DELETE FROM provider_documents WHERE provider_id = $1', [providerId]);
    await (0, supabase_1.query)('DELETE FROM service_providers WHERE id = $1 AND society_id = $2', [providerId, societyId]);
    if (existing.user_id) {
        await (0, supabase_1.query)('DELETE FROM users WHERE id = $1 AND society_id = $2', [existing.user_id, societyId]);
    }
    return { removed: true, deleted: true, id: providerId };
}
async function getExternalProviderDashboard(userId) {
    const provRes = await (0, supabase_1.query)(`SELECT sp.*, u.username, u.email AS user_email, u.phone AS user_phone, u.full_name, u.is_active AS user_active
       FROM service_providers sp
       LEFT JOIN users u ON sp.user_id = u.id
       WHERE sp.user_id = $1 AND COALESCE(sp.is_removed, false) = false
       LIMIT 1`, [userId]);
    const p = provRes.rows[0];
    const reqRes = await (0, supabase_1.query)(`SELECT id, status, preferred_date, created_at FROM service_agreements WHERE provider_user_id = $1`, [userId]);
    const todayStr = new Date().toISOString().slice(0, 10);
    const rows = reqRes.rows;
    const pendingCount = rows.filter((r) => ['PENDING', 'REQUESTED'].includes(String(r.status).toUpperCase())).length;
    const acceptedCount = rows.filter((r) => ['ACCEPTED', 'ACTIVE'].includes(String(r.status).toUpperCase())).length;
    const inProgressCount = rows.filter((r) => String(r.status).toUpperCase() === 'IN_PROGRESS').length;
    const completedCount = rows.filter((r) => String(r.status).toUpperCase() === 'COMPLETED').length;
    const todayCount = rows.filter((r) => ['ACCEPTED', 'IN_PROGRESS', 'ACTIVE'].includes(String(r.status).toUpperCase()) && (r.preferred_date === todayStr || !r.preferred_date)).length;
    const notifRes = await (0, supabase_1.query)(`SELECT COUNT(*)::int AS cnt FROM notifications WHERE user_id = $1 AND is_read = false`, [userId]);
    const cat = String(p?.category || '').toUpperCase();
    const serviceCategory = cat.includes('TUTOR') || cat.includes('EDUCATION') ? 'TUTOR' : 'MAID';
    return {
        profile: p ? {
            id: p.id,
            userId: p.user_id,
            societyId: p.society_id,
            name: p.name || p.full_name || p.username,
            username: p.username,
            email: p.email || p.user_email || '',
            phone: p.phone || p.user_phone || '',
            serviceCategory,
            rawCategory: p.category,
            experienceYears: Number(p.experience_years) || 0,
            description: p.description || '',
            availability: p.availability || 'Mon - Sat',
            workingHours: p.working_hours || '08:00 - 18:00',
            profilePhotoUrl: p.profile_photo_url || null,
            serviceDetails: p.service_details || {},
            verificationStatus: p.status || 'PENDING',
            isActive: p.is_active !== false && p.user_active !== false,
            createdAt: p.created_at,
        } : null,
        summary: {
            pendingCount,
            acceptedCount,
            inProgressCount,
            todayCount,
            completedCount,
            unreadNotifications: Number(notifRes.rows[0]?.cnt) || 0,
        },
    };
}
async function updateProviderAvailability(userId, availability, workingHours) {
    const res = await (0, supabase_1.query)(`UPDATE service_providers
     SET availability = COALESCE(NULLIF($1, ''), availability),
         working_hours = COALESCE(NULLIF($2, ''), working_hours),
         updated_at = NOW()
     WHERE user_id = $3
     RETURNING *`, [availability || '', workingHours || '', userId]);
    if (res.rows.length === 0)
        throw Object.assign(new Error('Provider profile not found'), { statusCode: 404 });
    return res.rows[0];
}
