"use strict";

const argon2 = require('argon2');
const { query, getClient } = require('../../../config/supabase');
const { sendNotification } = require('../../../shared/notifications/notification.service');
const { io } = require('../../../config/socket');
const {
    CATEGORY_TO_ROLE,
    ROLE_TO_CATEGORY,
    ROLE_TO_LABEL,
    WORKER_ROLES,
    normalizeCategory,
    normalizeWorkerRole,
} = require('../constants');

/**
 * Registers a category-based service provider (plumber, electrician, security, housekeeping, other).
 * Stores securely hashed password in users and creates a linked service_providers profile.
 */
async function registerCategoryServiceProvider(input, defaultSocietyId) {
    const fullName = String(input.fullName || input.name || '').trim();
    const username = String(input.username || '').toLowerCase().trim();
    const password = String(input.password || '').trim();
    const phone = String(input.mobileNumber || input.phone || '').trim();
    const categoryLabel = normalizeCategory(input.category || input.serviceCategory);
    const role = CATEGORY_TO_ROLE[categoryLabel];
    const societyId = input.societyId || defaultSocietyId;
    const isActive = input.status
        ? String(input.status).toUpperCase() === 'ACTIVE'
        : (input.isActive !== undefined ? Boolean(input.isActive) : true);

    if (!fullName || !username || !password || !phone) {
        const err = new Error('Full name, username, password, and mobile number are required.');
        err.statusCode = 400;
        throw err;
    }
    if (password.length < 6) {
        const err = new Error('Password must be at least 6 characters long.');
        err.statusCode = 400;
        throw err;
    }

    const passwordHash = await argon2.hash(password);
    const client = await getClient();
    try {
        await client.query('BEGIN');
        const userRes = await client.query(
            `INSERT INTO users (username, email, password_hash, role, society_id, full_name, phone, service_category, is_active, must_change_password, approval_status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE, 'APPROVED')
             RETURNING id, username, email, role, society_id, full_name, phone, service_category, is_active, created_at`,
            [
                username,
                input.email ? String(input.email).toLowerCase().trim() : null,
                passwordHash,
                role,
                societyId,
                fullName,
                phone,
                role,
                isActive,
            ]
        );
        const user = userRes.rows[0];

        const spRes = await client.query(
            `INSERT INTO service_providers (society_id, user_id, account_type, name, phone, category, service_role, status, is_active, email)
             VALUES ($1, $2, 'PERMANENT', $3, $4, $5, $6, $7, $8, $9)
             RETURNING *`,
            [
                societyId,
                user.id,
                fullName,
                phone,
                ROLE_TO_LABEL[role],
                role,
                isActive ? 'VERIFIED' : 'SUSPENDED',
                isActive,
                input.email ? String(input.email).toLowerCase().trim() : null,
            ]
        );
        await client.query('COMMIT');
        return {
            user,
            provider: spRes.rows[0],
            category: categoryLabel,
            role,
        };
    } catch (err) {
        await client.query('ROLLBACK');
        if (err.code === '23505') {
            const dup = new Error(`Username "${username}" is already registered.`);
            dup.statusCode = 409;
            throw dup;
        }
        throw err;
    } finally {
        client.release();
    }
}

async function listCategoryServiceProviders(societyId, categoryFilter) {
    let sql = `
        SELECT u.id AS user_id, u.username, u.full_name, u.phone, u.email, u.role,
               u.service_category, u.society_id, u.is_active, u.created_at,
               sp.id AS provider_id, sp.status AS provider_status,
               s.name AS society_name,
               COALESCE(jobs.completed_count, 0)::int AS jobs_completed,
               COALESCE(jobs.active_count, 0)::int AS active_jobs,
               COALESCE(rat.avg_rating, 0)::numeric AS avg_rating,
               COALESCE(rat.rating_count, 0)::int AS rating_count,
               COALESCE(jobs.avg_resolution_minutes, 0)::numeric AS avg_resolution_minutes
        FROM users u
        LEFT JOIN service_providers sp ON sp.user_id = u.id
        LEFT JOIN societies s ON s.id = u.society_id
        LEFT JOIN (
            SELECT assigned_provider_user_id,
                   COUNT(*) FILTER (WHERE status IN ('SOLVED', 'CLOSED')) AS completed_count,
                   COUNT(*) FILTER (WHERE status IN ('CONTACTED', 'IN_PROGRESS', 'REOPENED')) AS active_count,
                   ROUND(AVG(total_resolution_minutes) FILTER (WHERE total_resolution_minutes IS NOT NULL)::numeric, 1) AS avg_resolution_minutes
            FROM issue_clusters
            WHERE society_id = $1 AND assigned_provider_user_id IS NOT NULL
            GROUP BY assigned_provider_user_id
        ) jobs ON jobs.assigned_provider_user_id = u.id
        LEFT JOIN (
            SELECT provider_user_id,
                   ROUND(AVG(rating)::numeric, 2) AS avg_rating,
                   COUNT(*) AS rating_count
            FROM complaint_ratings
            WHERE society_id = $1 AND provider_user_id IS NOT NULL
            GROUP BY provider_user_id
        ) rat ON rat.provider_user_id = u.id
        WHERE u.society_id = $1
          AND u.role = ANY($2::text[])
    `;
    const params = [societyId, WORKER_ROLES];
    if (categoryFilter && categoryFilter !== 'ALL') {
        const roleFilter = normalizeWorkerRole(categoryFilter);
        params.push(roleFilter);
        sql += ` AND u.role = $3`;
    }
    sql += ` ORDER BY u.role ASC, u.full_name ASC, u.username ASC`;

    const res = await query(sql, params);
    return res.rows.map((r) => ({
        userId: r.user_id,
        providerId: r.provider_id,
        username: r.username,
        fullName: r.full_name || r.username,
        phone: r.phone || '',
        email: r.email || '',
        role: r.role,
        category: ROLE_TO_CATEGORY[r.role] || 'Other',
        categoryLabel: ROLE_TO_LABEL[r.role] || 'Other',
        societyId: r.society_id,
        societyName: r.society_name || '',
        isActive: r.is_active !== false,
        status: r.is_active !== false ? 'ACTIVE' : 'INACTIVE',
        jobsCompleted: r.jobs_completed,
        activeJobs: r.active_jobs,
        avgRating: r.rating_count > 0 ? Number(r.avg_rating) : null,
        ratingCount: r.rating_count,
        avgResolutionMinutes: r.avg_resolution_minutes ? Number(r.avg_resolution_minutes) : null,
        avgResolutionHours: r.avg_resolution_minutes ? Math.round((Number(r.avg_resolution_minutes) / 60) * 100) / 100 : null,
        createdAt: r.created_at,
    }));
}

async function updateCategoryServiceProvider(userId, societyId, updates) {
    const isActive = updates.isActive !== undefined
        ? Boolean(updates.isActive)
        : (updates.status ? String(updates.status).toUpperCase() === 'ACTIVE' : null);

    let newRole = null;
    let newCategoryLabel = null;
    if (updates.category) {
        newCategoryLabel = normalizeCategory(updates.category);
        newRole = CATEGORY_TO_ROLE[newCategoryLabel];
    }

    const res = await query(
        `UPDATE users
         SET full_name = COALESCE($1, full_name),
             phone = COALESCE($2, phone),
             role = COALESCE($3, role),
             service_category = COALESCE($3, service_category),
             is_active = COALESCE($4, is_active)
         WHERE id = $5 AND society_id = $6 AND role = ANY($7::text[])
         RETURNING id, username, full_name, phone, role, service_category, society_id, is_active`,
        [
            updates.fullName || null,
            updates.phone || null,
            newRole,
            isActive,
            userId,
            societyId,
            WORKER_ROLES,
        ]
    );
    if (res.rows.length === 0) {
        const err = new Error('Service provider not found in this society.');
        err.statusCode = 404;
        throw err;
    }
    const u = res.rows[0];
    await query(
        `UPDATE service_providers
         SET name = COALESCE($1, name),
             phone = COALESCE($2, phone),
             category = COALESCE($3, category),
             service_role = COALESCE($4, service_role),
             is_active = COALESCE($5, is_active),
             status = CASE WHEN COALESCE($5, is_active) THEN 'VERIFIED' ELSE 'SUSPENDED' END
         WHERE user_id = $6 AND society_id = $7`,
        [
            updates.fullName || null,
            updates.phone || null,
            newCategoryLabel ? ROLE_TO_LABEL[newRole] : null,
            newRole,
            isActive,
            userId,
            societyId,
        ]
    );
    return u;
}

/**
 * Finds all active category-based service providers in the same society matching the AI category
 * and creates ONE complaint_provider_requests row per worker (NO duplicate complaint records!).
 */
async function routeComplaintToCategoryWorkers(cluster, complaint, aiResult) {
    const targetCategory = normalizeCategory(aiResult.category || cluster.ai_category || cluster.category);
    const targetRole = CATEGORY_TO_ROLE[targetCategory] || 'other';

    const eligibleRoles = targetRole === 'security' ? ['security', 'guard'] : [targetRole];
    const workersRes = await query(
        `SELECT id, username, full_name, phone, role
         FROM users
         WHERE society_id = $1
           AND role = ANY($2::text[])
           AND is_active = TRUE
         ORDER BY created_at ASC`,
        [cluster.society_id, eligibleRoles]
    );

    const eligibleWorkers = workersRes.rows;
    const routed = [];

    for (const worker of eligibleWorkers) {
        const insRes = await query(
            `INSERT INTO complaint_provider_requests (
                cluster_id, complaint_id, society_id, provider_user_id, provider_category, status, notified_at
            ) VALUES ($1, $2, $3, $4, $5, 'PENDING', NOW())
            ON CONFLICT (cluster_id, provider_user_id) DO NOTHING
            RETURNING *`,
            [cluster.id, complaint?.id || null, cluster.society_id, worker.id, targetRole]
        );
        if (insRes.rows.length > 0) {
            routed.push(worker);
            await sendNotification(
                worker.id,
                `New ${targetCategory} Complaint Request`,
                `${complaint?.flat_code || 'Resident'}: ${cluster.title} (${aiResult.priority || cluster.priority} priority). Tap to accept or reject.`,
                'COMPLAINT_WORKER_REQUEST',
                cluster.id,
                {
                    module: 'worker-complaints',
                    clusterId: cluster.id,
                    complaintId: complaint?.id || null,
                    category: targetCategory,
                    priority: aiResult.priority || cluster.priority,
                    severity: aiResult.severity || cluster.ai_severity,
                }
            );
            if (io) {
                io.to(`user:${worker.id}`).emit('complaint:new_request', {
                    clusterId: cluster.id,
                    title: cluster.title,
                    category: targetCategory,
                    priority: aiResult.priority || cluster.priority,
                    severity: aiResult.severity || cluster.ai_severity,
                    flatCode: complaint?.flat_code || '',
                    slaDeadlineAt: cluster.sla_deadline_at,
                });
            }
        }
    }

    return {
        category: targetCategory,
        workerRole: targetRole,
        notifiedCount: routed.length,
        notifiedWorkerIds: routed.map((w) => w.id),
    };
}

/**
 * Worker Dashboard feed: ONLY complaints offered or assigned to THIS worker's category & society.
 */
async function getWorkerDashboard(workerUserId, role, societyId) {
    const workerRole = normalizeWorkerRole(role);
    const categoryLabel = ROLE_TO_CATEGORY[workerRole] || 'Other';

    const res = await query(
        `SELECT cpr.id AS request_id,
                cpr.status AS request_status,
                cpr.rejection_reason,
                cpr.responded_at,
                cpr.created_at AS request_created_at,
                ic.id AS cluster_id,
                ic.title,
                ic.category,
                ic.ai_category,
                ic.ai_corrected_category,
                ic.ai_confidence,
                ic.ai_severity,
                ic.priority,
                ic.location,
                ic.status AS complaint_status,
                ic.assigned_provider_user_id,
                ic.assigned_provider_name,
                ic.accepted_at,
                ic.sla_deadline_at,
                ic.sla_status,
                ic.work_started_at,
                ic.work_completed_at,
                ic.solved_at,
                ic.created_at AS submitted_at,
                comp.id AS complaint_id,
                comp.flat_code,
                comp.description,
                comp.photos,
                COALESCE(ru.full_name, ru.username, 'Resident') AS resident_name,
                rat.rating AS resident_rating,
                rat.review AS resident_review
         FROM complaint_provider_requests cpr
         JOIN issue_clusters ic ON ic.id = cpr.cluster_id
         LEFT JOIN LATERAL (
             SELECT * FROM complaints c WHERE c.cluster_id = ic.id ORDER BY c.created_at ASC LIMIT 1
         ) comp ON TRUE
         LEFT JOIN users ru ON ru.id = comp.resident_id
         LEFT JOIN complaint_ratings rat ON rat.cluster_id = ic.id
         WHERE cpr.provider_user_id = $1
           AND cpr.society_id = $2
           AND cpr.provider_category = $3
         ORDER BY
           CASE cpr.status WHEN 'PENDING' THEN 1 WHEN 'ACCEPTED' THEN 2 ELSE 3 END,
           ic.created_at DESC`,
        [workerUserId, societyId, workerRole]
    );

    const mapItem = (r) => ({
        requestId: r.request_id,
        clusterId: r.cluster_id,
        complaintId: r.complaint_id,
        complaintNumber: String(r.cluster_id).slice(0, 8),
        title: r.title,
        residentName: r.resident_name,
        flatNumber: r.flat_code || 'N/A',
        description: r.description || r.title,
        category: r.ai_corrected_category || r.ai_category || r.category,
        aiConfidence: r.ai_confidence !== null ? Number(r.ai_confidence) : null,
        photos: Array.isArray(r.photos) ? r.photos : [],
        severity: r.ai_severity || 3,
        priority: r.priority || 'MEDIUM',
        submittedAt: r.submitted_at,
        slaDeadlineAt: r.sla_deadline_at,
        slaStatus: r.sla_status,
        requestStatus: r.request_status,
        complaintStatus: r.complaint_status,
        assignedToMe: r.assigned_provider_user_id === workerUserId,
        assignedProviderName: r.assigned_provider_name || null,
        acceptedAt: r.accepted_at,
        rejectionReason: r.rejection_reason || null,
        respondedAt: r.responded_at,
        workStartedAt: r.work_started_at,
        workCompletedAt: r.work_completed_at,
        solvedAt: r.solved_at,
        residentRating: r.resident_rating || null,
        residentReview: r.resident_review || null,
    });

    const all = res.rows.map(mapItem);
    const pendingRequests = all.filter((item) => item.requestStatus === 'PENDING' && !item.assignedProviderName);
    const acceptedJobs = all.filter((item) => item.requestStatus === 'ACCEPTED' || item.assignedToMe);
    const history = all.filter(
        (item) =>
            item.requestStatus === 'REJECTED' ||
            item.requestStatus === 'TAKEN_BY_OTHER' ||
            item.requestStatus === 'EXPIRED' ||
            (item.requestStatus === 'PENDING' && item.assignedProviderName && !item.assignedToMe)
    );

    // Individual worker performance metrics from real DB records
    const rated = acceptedJobs.filter((j) => j.residentRating !== null);
    const avgRating = rated.length > 0
        ? Math.round((rated.reduce((sum, j) => sum + Number(j.residentRating), 0) / rated.length) * 100) / 100
        : null;

    return {
        workerRole,
        category: categoryLabel,
        summary: {
            pendingCount: pendingRequests.length,
            activeCount: acceptedJobs.filter((j) => !['SOLVED', 'CLOSED'].includes(j.complaintStatus)).length,
            completedCount: acceptedJobs.filter((j) => ['SOLVED', 'CLOSED'].includes(j.complaintStatus)).length,
            rejectedCount: history.filter((j) => j.requestStatus === 'REJECTED').length,
            avgRating,
        },
        pendingRequests,
        acceptedJobs,
        history,
    };
}

/**
 * ATOMIC First-Response Worker Acceptance.
 * Uses a PostgreSQL transaction + conditional UPDATE (`assigned_provider_user_id IS NULL`)
 * so that two workers accepting simultaneously can NEVER both win.
 * Automatically marks Step 1 – Contact as COMPLETED (`status = 'CONTACTED'`).
 */
async function acceptComplaintRequest(clusterId, workerUserId, role, societyId) {
    const workerRole = normalizeWorkerRole(role);
    const client = await getClient();
    let cluster;
    let worker;
    let residents = [];
    let presidents = [];
    let otherWorkerIds = [];

    try {
        await client.query('BEGIN');

        // Verify worker belongs to this society, role, and is active
        const wRes = await client.query(
            `SELECT id, username, full_name, phone, role, society_id, is_active
             FROM users
             WHERE id = $1 AND society_id = $2 AND is_active = TRUE`,
            [workerUserId, societyId]
        );
        worker = wRes.rows[0];
        if (!worker || normalizeWorkerRole(worker.role) !== workerRole) {
            await client.query('ROLLBACK');
            const err = new Error('Worker account not authorized for this category.');
            err.statusCode = 403;
            throw err;
        }

        // Verify this worker has an active request for this cluster in their category & society
        const reqRes = await client.query(
            `SELECT * FROM complaint_provider_requests
             WHERE cluster_id = $1 AND provider_user_id = $2 AND society_id = $3 AND provider_category = $4
             FOR UPDATE`,
            [clusterId, workerUserId, societyId, workerRole]
        );
        const providerReq = reqRes.rows[0];
        if (!providerReq) {
            await client.query('ROLLBACK');
            const err = new Error('Complaint request not found for your category.');
            err.statusCode = 404;
            throw err;
        }
        if (providerReq.status === 'REJECTED') {
            await client.query('ROLLBACK');
            const err = new Error('You have already rejected this complaint request.');
            err.statusCode = 409;
            throw err;
        }
        if (providerReq.status === 'EXPIRED') {
            await client.query('ROLLBACK');
            const err = new Error('This request expired after SLA escalation and is now handled by the President.');
            err.statusCode = 409;
            throw err;
        }

        const workerDisplayName = worker.full_name || worker.username;
        const vendorEntry = {
            source: 'CATEGORY_WORKER',
            vendorType: 'CATEGORY_WORKER',
            vendorId: worker.id,
            vendorName: workerDisplayName,
            vendorPhone: worker.phone || '',
            trade: ROLE_TO_LABEL[workerRole] || workerRole,
            status: 'ASSIGNED',
            contactedAt: new Date().toISOString(),
            acceptedAutomatically: true,
        };

        // ATOMIC conditional UPDATE — only succeeds if NO worker has been assigned yet
        const assignRes = await client.query(
            `UPDATE issue_clusters
             SET assigned_provider_user_id = $1,
                 assigned_provider_name = $2,
                 assigned_provider_phone = $3,
                 assigned_provider_category = $4,
                 accepted_at = NOW(),
                 assignment_mode = 'AUTO_WORKER',
                 status = CASE WHEN status IN ('NEW', 'REOPENED') THEN 'CONTACTED' ELSE status END,
                 step1_auto_completed = TRUE,
                 step1_completed_at = NOW(),
                 step1_completed_by_mode = 'SERVICE_PROVIDER_ACCEPT',
                 sla_status = CASE WHEN sla_status IN ('ESCALATED') THEN 'ESCALATED' ELSE 'MET' END,
                 assigned_vendors_json = jsonb_build_array($5::jsonb),
                 version = COALESCE(version, 1) + 1,
                 updated_at = NOW()
             WHERE id = $6
               AND society_id = $7
               AND assigned_provider_user_id IS NULL
               AND status IN ('NEW', 'REOPENED')
               AND COALESCE(sla_status, 'PENDING') <> 'ESCALATED'
             RETURNING *`,
            [
                worker.id,
                workerDisplayName,
                worker.phone || '',
                workerRole,
                JSON.stringify(vendorEntry),
                clusterId,
                societyId,
            ]
        );

        if (assignRes.rows.length === 0) {
            await client.query('ROLLBACK');
            const current = await query(
                `SELECT assigned_provider_name, sla_status, status FROM issue_clusters WHERE id = $1 AND society_id = $2`,
                [clusterId, societyId]
            );
            const cur = current.rows[0];
            if (!cur) {
                const err = new Error('Complaint not found.');
                err.statusCode = 404;
                throw err;
            }
            const err = new Error(
                cur.assigned_provider_name
                    ? `Already accepted by ${cur.assigned_provider_name}.`
                    : cur.sla_status === 'ESCALATED'
                        ? 'This complaint has already escalated to the President for manual assignment.'
                        : 'This complaint is no longer open for acceptance.'
            );
            err.statusCode = 409;
            err.alreadyAssigned = Boolean(cur.assigned_provider_name);
            throw err;
        }

        cluster = assignRes.rows[0];

        // Mark winner ACCEPTED
        await client.query(
            `UPDATE complaint_provider_requests
             SET status = 'ACCEPTED', responded_at = NOW()
             WHERE cluster_id = $1 AND provider_user_id = $2`,
            [clusterId, workerUserId]
        );

        // Mark all other workers TAKEN_BY_OTHER
        const othersRes = await client.query(
            `UPDATE complaint_provider_requests
             SET status = 'TAKEN_BY_OTHER', responded_at = NOW()
             WHERE cluster_id = $1 AND provider_user_id <> $2 AND status = 'PENDING'
             RETURNING provider_user_id`,
            [clusterId, workerUserId]
        );
        otherWorkerIds = othersRes.rows.map((r) => r.provider_user_id);

        const resUsers = await client.query(
            `SELECT DISTINCT resident_id FROM complaints WHERE cluster_id = $1 AND resident_id IS NOT NULL`,
            [clusterId]
        );
        residents = resUsers.rows.map((r) => r.resident_id);

        const presUsers = await client.query(
            `SELECT id FROM users WHERE society_id = $1 AND role = 'president' AND is_active = TRUE`,
            [societyId]
        );
        presidents = presUsers.rows.map((p) => p.id);

        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK').catch(() => { });
        throw err;
    } finally {
        client.release();
    }

    const workerDisplayName = worker.full_name || worker.username;
    const catLabel = ROLE_TO_CATEGORY[workerRole] || 'Maintenance';

    // Real-time & persisted notifications (outside transaction)
    for (const rid of residents) {
        await sendNotification(
            rid,
            `${catLabel} Worker Assigned`,
            `${workerDisplayName} accepted your complaint "${cluster.title}". Step 1 (Contact) is completed.`,
            'COMPLAINT_WORKER_ACCEPTED',
            cluster.id,
            {
                module: 'complaints',
                clusterId: cluster.id,
                workerName: workerDisplayName,
                workerPhone: worker.phone || '',
                category: catLabel,
            }
        );
    }
    for (const pid of presidents) {
        await sendNotification(
            pid,
            `Step 1 Auto-Completed: ${catLabel}`,
            `${workerDisplayName} (${worker.phone || 'no phone'}) accepted "${cluster.title}". Step 1 – Contact is automatically completed; proceed from Step 2 (WIP).`,
            'COMPLAINT_STEP1_AUTO_COMPLETED',
            cluster.id,
            {
                module: 'complaints-admin',
                clusterId: cluster.id,
                workerName: workerDisplayName,
                workerPhone: worker.phone || '',
                category: catLabel,
            }
        );
    }
    for (const oid of otherWorkerIds) {
        if (io) {
            io.to(`user:${oid}`).emit('complaint:taken', {
                clusterId: cluster.id,
                assignedTo: workerDisplayName,
                message: 'This complaint has already been assigned to another worker.',
            });
        }
    }
    if (io) {
        io.to(`society:${societyId}`).emit('complaint:assigned', {
            clusterId: cluster.id,
            assignedProviderName: workerDisplayName,
            category: catLabel,
            status: cluster.status,
            step1AutoCompleted: true,
        });
    }

    return {
        cluster,
        assignedWorker: {
            userId: worker.id,
            name: workerDisplayName,
            phone: worker.phone || '',
            category: catLabel,
            role: workerRole,
        },
        step1AutoCompleted: true,
    };
}

async function rejectComplaintRequest(clusterId, workerUserId, role, societyId, reason) {
    const workerRole = normalizeWorkerRole(role);
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
        const err = new Error('Please provide a rejection reason.');
        err.statusCode = 400;
        throw err;
    }

    const res = await query(
        `UPDATE complaint_provider_requests
         SET status = 'REJECTED', rejection_reason = $1, responded_at = NOW()
         WHERE cluster_id = $2
           AND provider_user_id = $3
           AND society_id = $4
           AND provider_category = $5
           AND status = 'PENDING'
         RETURNING *`,
        [cleanReason, clusterId, workerUserId, societyId, workerRole]
    );
    if (res.rows.length === 0) {
        const err = new Error('Pending complaint request not found or already handled.');
        err.statusCode = 404;
        throw err;
    }

    const remainingRes = await query(
        `SELECT COUNT(*)::int AS cnt FROM complaint_provider_requests WHERE cluster_id = $1 AND status = 'PENDING'`,
        [clusterId]
    );
    const remainingPending = remainingRes.rows[0].cnt;

    const clusterRes = await query(`SELECT id, title, assigned_provider_user_id FROM issue_clusters WHERE id = $1`, [clusterId]);
    const cluster = clusterRes.rows[0];
    const workerRes = await query(`SELECT full_name, username FROM users WHERE id = $1`, [workerUserId]);
    const workerName = workerRes.rows[0]?.full_name || workerRes.rows[0]?.username || 'Worker';

    // Notify president if all workers rejected (complaint stays open until SLA escalates)
    const presRes = await query(
        `SELECT id FROM users WHERE society_id = $1 AND role = 'president' AND is_active = TRUE`,
        [societyId]
    );
    for (const p of presRes.rows) {
        await sendNotification(
            p.id,
            remainingPending === 0 ? 'All Workers Rejected Request' : 'Worker Rejected Request',
            `${workerName} rejected "${cluster?.title || 'Complaint'}" (Reason: ${cleanReason}). ${remainingPending === 0 ? 'No pending workers remain — will escalate on SLA or assign manually.' : `${remainingPending} worker(s) still pending.`}`,
            'COMPLAINT_WORKER_REJECTED',
            clusterId,
            { module: 'complaints-admin', clusterId, reason: cleanReason, remainingPending }
        );
    }

    return {
        request: res.rows[0],
        remainingPending,
    };
}

module.exports = {
    registerCategoryServiceProvider,
    listCategoryServiceProviders,
    updateCategoryServiceProvider,
    routeComplaintToCategoryWorkers,
    getWorkerDashboard,
    acceptComplaintRequest,
    rejectComplaintRequest,
};
