"use strict";

const { query, getClient } = require('../../../config/supabase');
const { sendNotification } = require('../../../shared/notifications/notification.service');
const { io } = require('../../../config/socket');
const { R3_CATEGORIES, normalizeCategory } = require('../constants');

const DEFAULT_SLA_HOURS = 24;
const DEFAULT_WARNING_MINUTES = 120;

async function ensureSocietySlaConfigs(societyId) {
    for (const cat of R3_CATEGORIES) {
        await query(
            `INSERT INTO complaint_sla_configs (society_id, category, sla_hours, sla_minutes, warning_before_minutes)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (society_id, category) DO NOTHING`,
            [societyId, cat, DEFAULT_SLA_HOURS, DEFAULT_SLA_HOURS * 60, DEFAULT_WARNING_MINUTES]
        );
    }
}

async function getSlaConfigs(societyId) {
    await ensureSocietySlaConfigs(societyId);
    const res = await query(
        `SELECT * FROM complaint_sla_configs WHERE society_id = $1 ORDER BY
         CASE category
           WHEN 'Plumbing' THEN 1
           WHEN 'Electrical' THEN 2
           WHEN 'Security' THEN 3
           WHEN 'Housekeeping' THEN 4
           ELSE 5
         END`,
        [societyId]
    );
    return res.rows.map((r) => ({
        id: r.id,
        societyId: r.society_id,
        category: r.category,
        slaHours: Number(r.sla_hours),
        slaMinutes: Number(r.sla_minutes),
        warningBeforeMinutes: Number(r.warning_before_minutes),
        updatedAt: r.updated_at,
    }));
}

async function getCategorySla(societyId, category) {
    const normalized = normalizeCategory(category);
    const res = await query(
        `SELECT * FROM complaint_sla_configs WHERE society_id = $1 AND category = $2 LIMIT 1`,
        [societyId, normalized]
    );
    if (res.rows[0]) {
        return {
            category: normalized,
            slaHours: Number(res.rows[0].sla_hours),
            slaMinutes: Number(res.rows[0].sla_minutes),
            warningBeforeMinutes: Number(res.rows[0].warning_before_minutes),
        };
    }
    return {
        category: normalized,
        slaHours: DEFAULT_SLA_HOURS,
        slaMinutes: DEFAULT_SLA_HOURS * 60,
        warningBeforeMinutes: DEFAULT_WARNING_MINUTES,
    };
}

async function updateSlaConfig(societyId, category, payload, presidentId) {
    const normalized = normalizeCategory(category);
    let slaMinutes;
    let slaHours;
    if (payload.slaMinutes !== undefined && payload.slaMinutes !== null && Number(payload.slaMinutes) > 0) {
        slaMinutes = Number(payload.slaMinutes);
        slaHours = Math.round((slaMinutes / 60) * 10000) / 10000;
    } else if (payload.slaHours !== undefined && payload.slaHours !== null && Number(payload.slaHours) > 0) {
        slaHours = Number(payload.slaHours);
        slaMinutes = Math.round(slaHours * 60 * 100) / 100;
    } else {
        throw new Error('slaHours or slaMinutes must be a positive number');
    }

    const warningBeforeMinutes = payload.warningBeforeMinutes !== undefined && payload.warningBeforeMinutes !== null
        ? Math.max(0, Number(payload.warningBeforeMinutes))
        : Math.min(DEFAULT_WARNING_MINUTES, Math.floor(slaMinutes * 0.25));

    const res = await query(
        `INSERT INTO complaint_sla_configs (society_id, category, sla_hours, sla_minutes, warning_before_minutes, updated_by, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (society_id, category)
         DO UPDATE SET
            sla_hours = EXCLUDED.sla_hours,
            sla_minutes = EXCLUDED.sla_minutes,
            warning_before_minutes = EXCLUDED.warning_before_minutes,
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()
         RETURNING *`,
        [societyId, normalized, slaHours, slaMinutes, warningBeforeMinutes, presidentId || null]
    );
    const r = res.rows[0];
    return {
        id: r.id,
        societyId: r.society_id,
        category: r.category,
        slaHours: Number(r.sla_hours),
        slaMinutes: Number(r.sla_minutes),
        warningBeforeMinutes: Number(r.warning_before_minutes),
        updatedAt: r.updated_at,
    };
}

/**
 * Checks all open, unassigned complaints for:
 * 1) Approaching SLA deadline notifications (deduplicated)
 * 2) Overdue SLA escalations to President (deduplicated, activates manual Step 1 Contact)
 */
async function processSlaEscalations(options = {}) {
    const summary = { approachingNotified: 0, escalated: 0, skipped: 0 };
    const filterSocietyId = options.societyId || null;

    // 1) Overdue SLA Escalations
    let overdueSql = `
        SELECT ic.*, cfg.warning_before_minutes
        FROM issue_clusters ic
        LEFT JOIN complaint_sla_configs cfg
          ON cfg.society_id = ic.society_id AND cfg.category = COALESCE(ic.ai_corrected_category, ic.ai_category, 'Other')
        WHERE ic.assigned_provider_user_id IS NULL
          AND ic.status IN ('NEW', 'REOPENED')
          AND ic.sla_deadline_at IS NOT NULL
          AND ic.sla_deadline_at <= NOW()
          AND COALESCE(ic.sla_status, 'PENDING') NOT IN ('ESCALATED', 'MET', 'MANUAL_ASSIGNED')
    `;
    const overdueParams = [];
    if (filterSocietyId) {
        overdueParams.push(filterSocietyId);
        overdueSql += ` AND ic.society_id = $1`;
    }
    const overdueRes = await query(overdueSql, overdueParams);

    for (const cluster of overdueRes.rows) {
        const client = await getClient();
        try {
            await client.query('BEGIN');

            // Re-lock and verify still unassigned inside transaction
            const lockRes = await client.query(
                `SELECT id, society_id, title, ai_category, ai_corrected_category, sla_status, assigned_provider_user_id, status
                 FROM issue_clusters
                 WHERE id = $1 FOR UPDATE`,
                [cluster.id]
            );
            const locked = lockRes.rows[0];
            if (!locked || locked.assigned_provider_user_id || !['NEW', 'REOPENED'].includes(locked.status) || locked.sla_status === 'ESCALATED' || locked.sla_status === 'MET') {
                await client.query('ROLLBACK');
                summary.skipped += 1;
                continue;
            }

            // Deduplication guard: insert escalation history atomically
            const presRes = await client.query(
                `SELECT id FROM users WHERE society_id = $1 AND role = 'president' AND is_active = TRUE`,
                [locked.society_id]
            );
            const presidentIds = presRes.rows.map((p) => p.id);

            const escInsert = await client.query(
                `INSERT INTO complaint_sla_escalations (cluster_id, society_id, event_type, notified_president_ids, details)
                 VALUES ($1, $2, 'OVERDUE_ESCALATED', $3::jsonb, $4::jsonb)
                 ON CONFLICT (cluster_id, event_type) DO NOTHING
                 RETURNING id`,
                [
                    locked.id,
                    locked.society_id,
                    JSON.stringify(presidentIds),
                    JSON.stringify({
                        category: locked.ai_corrected_category || locked.ai_category || 'Other',
                        slaDeadlineAt: cluster.sla_deadline_at,
                        reason: 'No service provider accepted within SLA deadline. Manual assignment activated.',
                    }),
                ]
            );

            if (escInsert.rows.length === 0) {
                await client.query('ROLLBACK');
                summary.skipped += 1;
                continue;
            }

            // Mark issue escalated & activate president manual assignment flow (Step 1 Contact stays manual!)
            await client.query(
                `UPDATE issue_clusters
                 SET sla_status = 'ESCALATED',
                     sla_escalated_at = NOW(),
                     assignment_mode = 'MANUAL_PRESIDENT',
                     updated_at = NOW()
                 WHERE id = $1`,
                [locked.id]
            );

            // Expire pending worker requests so no stale accept happens after escalation
            await client.query(
                `UPDATE complaint_provider_requests
                 SET status = 'EXPIRED', responded_at = NOW()
                 WHERE cluster_id = $1 AND status = 'PENDING'`,
                [locked.id]
            );

            const residentsRes = await client.query(
                `SELECT DISTINCT resident_id FROM complaints WHERE cluster_id = $1 AND resident_id IS NOT NULL`,
                [locked.id]
            );

            await client.query('COMMIT');

            // Real-time & persisted notifications (outside DB lock)
            const catLabel = locked.ai_corrected_category || locked.ai_category || 'Maintenance';
            for (const pid of presidentIds) {
                await sendNotification(
                    pid,
                    `SLA Escalation: Manual Assignment Needed`,
                    `No ${catLabel} worker accepted "${locked.title}" within the SLA window. Please manually assign a vendor from Step 1 – Contact.`,
                    'COMPLAINT_SLA_ESCALATED',
                    locked.id,
                    { module: 'complaints', clusterId: locked.id, category: catLabel, action: 'MANUAL_ASSIGN' }
                );
            }
            for (const r of residentsRes.rows) {
                await sendNotification(
                    r.resident_id,
                    'Complaint Escalated to President',
                    `Your complaint "${locked.title}" did not receive a worker acceptance in time and has been escalated to the Society President for manual assignment.`,
                    'COMPLAINT_SLA_OVERDUE_RESIDENT',
                    locked.id,
                    { module: 'complaints', clusterId: locked.id, category: catLabel }
                );
            }
            if (io) {
                io.to(`society:${locked.society_id}`).emit('complaint:sla_escalated', {
                    clusterId: locked.id,
                    title: locked.title,
                    category: catLabel,
                    escalatedAt: new Date().toISOString(),
                });
            }
            summary.escalated += 1;
        } catch (err) {
            await client.query('ROLLBACK').catch(() => { });
            console.error(`[SLA] Escalation error for cluster ${cluster.id}:`, err.message);
        } finally {
            client.release();
        }
    }

    // 2) Approaching SLA warnings
    let warnSql = `
        SELECT ic.*, COALESCE(cfg.warning_before_minutes, 120) AS warn_mins
        FROM issue_clusters ic
        LEFT JOIN complaint_sla_configs cfg
          ON cfg.society_id = ic.society_id AND cfg.category = COALESCE(ic.ai_corrected_category, ic.ai_category, 'Other')
        WHERE ic.assigned_provider_user_id IS NULL
          AND ic.status IN ('NEW', 'REOPENED')
          AND ic.sla_deadline_at IS NOT NULL
          AND ic.sla_deadline_at > NOW()
          AND ic.sla_approaching_notified_at IS NULL
          AND COALESCE(ic.sla_status, 'PENDING') = 'PENDING'
          AND (ic.sla_deadline_at - NOW()) <= (COALESCE(cfg.warning_before_minutes, 120) * INTERVAL '1 minute')
          AND COALESCE(cfg.warning_before_minutes, 120) > 0
    `;
    const warnParams = [];
    if (filterSocietyId) {
        warnParams.push(filterSocietyId);
        warnSql += ` AND ic.society_id = $1`;
    }
    const warnRes = await query(warnSql, warnParams);

    for (const cluster of warnRes.rows) {
        const ins = await query(
            `INSERT INTO complaint_sla_escalations (cluster_id, society_id, event_type, details)
             VALUES ($1, $2, 'APPROACHING', $3::jsonb)
             ON CONFLICT (cluster_id, event_type) DO NOTHING
             RETURNING id`,
            [cluster.id, cluster.society_id, JSON.stringify({ slaDeadlineAt: cluster.sla_deadline_at })]
        );
        if (ins.rows.length === 0)
            continue;

        await query(
            `UPDATE issue_clusters SET sla_status = 'APPROACHING', sla_approaching_notified_at = NOW(), updated_at = NOW() WHERE id = $1 AND assigned_provider_user_id IS NULL`,
            [cluster.id]
        );

        const workers = await query(
            `SELECT provider_user_id FROM complaint_provider_requests WHERE cluster_id = $1 AND status = 'PENDING'`,
            [cluster.id]
        );
        const presidents = await query(
            `SELECT id FROM users WHERE society_id = $1 AND role = 'president' AND is_active = TRUE`,
            [cluster.society_id]
        );
        const minsLeft = Math.max(1, Math.round((new Date(cluster.sla_deadline_at).getTime() - Date.now()) / 60000));
        for (const w of workers.rows) {
            await sendNotification(
                w.provider_user_id,
                'SLA Deadline Approaching',
                `"${cluster.title}" is waiting for acceptance (~${minsLeft} min remaining before escalation).`,
                'COMPLAINT_SLA_APPROACHING',
                cluster.id,
                { module: 'worker-complaints', clusterId: cluster.id, minsLeft }
            );
        }
        for (const p of presidents.rows) {
            await sendNotification(
                p.id,
                'Complaint SLA Approaching Deadline',
                `"${cluster.title}" has not yet been accepted (~${minsLeft} min left before automatic escalation).`,
                'COMPLAINT_SLA_APPROACHING',
                cluster.id,
                { module: 'complaints', clusterId: cluster.id, minsLeft }
            );
        }
        summary.approachingNotified += 1;
    }

    return summary;
}

async function getEscalationHistory(societyId, limit = 30) {
    const res = await query(
        `SELECT e.*, ic.title, ic.status AS cluster_status, COALESCE(ic.ai_corrected_category, ic.ai_category) AS category
         FROM complaint_sla_escalations e
         JOIN issue_clusters ic ON ic.id = e.cluster_id
         WHERE e.society_id = $1
         ORDER BY e.triggered_at DESC
         LIMIT $2`,
        [societyId, limit]
    );
    return res.rows;
}

module.exports = {
    getSlaConfigs,
    getCategorySla,
    updateSlaConfig,
    processSlaEscalations,
    getEscalationHistory,
    DEFAULT_SLA_HOURS,
};
