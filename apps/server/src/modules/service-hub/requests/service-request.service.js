"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getProviderRequests = exports.getSeekerRequests = void 0;
exports.timeSlotsOverlap = timeSlotsOverlap;
exports.daysOverlap = daysOverlap;
exports.dateRangesOverlap = dateRangesOverlap;
exports.checkProviderScheduleOverlap = checkProviderScheduleOverlap;
exports.createServiceRequest = createServiceRequest;
exports.listSeekerRequests = listSeekerRequests;
exports.listProviderRequests = listProviderRequests;
exports.getRequestById = getRequestById;
exports.respondToRequest = respondToRequest;
exports.updateRequestStatus = updateRequestStatus;
exports.cancelRequest = cancelRequest;
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");

const VALID_TRANSITIONS = {
    PENDING: ['NEGOTIATING', 'ACCEPTED', 'REJECTED', 'CANCELLED'],
    NEGOTIATING: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
    REQUESTED: ['NEGOTIATING', 'ACCEPTED', 'REJECTED', 'CANCELLED'],
    ACCEPTED: ['IN_PROGRESS', 'COMPLETED'],
    ACTIVE: ['IN_PROGRESS', 'COMPLETED'],
    IN_PROGRESS: ['COMPLETED'],
};

function timeSlotsOverlap(slotA, slotB) {
    return slotA.from < slotB.to && slotA.to > slotB.from;
}
function daysOverlap(daysA, daysB) {
    return daysA.some((d) => daysB.includes(d));
}
function dateRangesOverlap(startA, endA, isOngoingA, startB, endB, isOngoingB) {
    const effectiveEndA = isOngoingA || !endA ? new Date('2099-12-31') : endA;
    const effectiveEndB = isOngoingB || !endB ? new Date('2099-12-31') : endB;
    return startA <= effectiveEndB && effectiveEndA >= startB;
}
async function checkProviderScheduleOverlap() {
    return { hasConflict: false };
}

function mapAgreementRow(row) {
    if (!row)
        return null;
    const schedule = row.schedule || {};
    const timeStr = row.preferred_time || schedule.time || '10:00 - 12:00';
    const [fromPart, toPart] = String(timeStr).split('-').map((s) => s.trim());
    return {
        ...row,
        _id: row.id,
        id: row.id,
        seekerId: row.seeker_id,
        providerUserId: row.provider_user_id,
        providerType: row.provider_type || (row.provider_account_type === 'INTERNAL' ? 'RESIDENT' : 'EXTERNAL'),
        serviceOfferingId: row.service_offering_id,
        flatNumber: row.flat_code,
        seekerFlatCode: row.flat_code,
        optionSlug: row.category,
        serviceCategory: row.category,
        description: row.description || '',
        requirementsText: row.description || row.category,
        preferredDate: row.preferred_date || schedule.date || (row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : ''),
        preferredTime: timeStr,
        startDate: row.preferred_date || row.created_at,
        dailyTimeSlot: { from: fromPart || '10:00', to: toPart || '12:00' },
        rejectionReason: row.rejection_reason || null,
        proposedBudgetPaise: Number(row.rate_paise) || 0,
        seekerName: row.seeker_name || row.seeker_username || 'Resident',
        seekerPhone: row.seeker_phone || null,
        providerName: row.provider_name || 'Service Provider',
        providerPhone: row.provider_phone || null,
        unreadChatCount: Number(row.unread_chat_count) || 0,
        createdAt: row.created_at,
        updatedAt: row.updated_at || row.created_at,
    };
}

async function createServiceRequest(input) {
    const targetId = input.providerProfileId || input.serviceOfferingId || input.providerUserId;
    if (!targetId) {
        throw Object.assign(new Error('A service provider must be selected'), { statusCode: 400 });
    }
    const provRes = await (0, supabase_1.query)(`SELECT id, user_id, society_id, account_type, name, category
       FROM service_providers
       WHERE (id = $1 OR user_id = $1) AND society_id = $2
       LIMIT 1`, [targetId, input.societyId]);
    const provider = provRes.rows[0];
    if (!provider || !provider.user_id) {
        throw Object.assign(new Error('Selected service provider not found'), { statusCode: 404 });
    }
    if (provider.user_id.toString() === input.seekerId.toString()) {
        throw Object.assign(new Error('You cannot request your own service offering'), { statusCode: 400 });
    }
    const flatCode = input.flatNumber || input.seekerFlatCode || 'A-101';
    const categoryLabel = input.optionSlug || input.serviceCategory || input.categorySlug || provider.category || 'Service';
    const description = input.description || input.requirementsText || `${categoryLabel} for Flat ${flatCode}`;
    const preferredDate = input.preferredDate || (input.startDate ? String(input.startDate).slice(0, 10) : new Date().toISOString().slice(0, 10));
    const preferredTime = input.preferredTime || (input.dailyTimeSlot?.from ? `${input.dailyTimeSlot.from} - ${input.dailyTimeSlot.to}` : '10:00 - 12:00');
    const ratePaise = Number(input.proposedBudgetPaise) || 0;
    const providerType = provider.account_type === 'INTERNAL' ? 'RESIDENT' : 'EXTERNAL';
    const schedule = JSON.stringify({ date: preferredDate, time: preferredTime, workType: input.workType || 'TEMPORARY' });

    const res = await (0, supabase_1.query)(`INSERT INTO service_agreements (
        society_id, seeker_id, provider_user_id, provider_type, service_offering_id,
        flat_code, category, description, preferred_date, preferred_time,
        rate_paise, schedule, status, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'PENDING', NOW())
     RETURNING *`, [
        input.societyId,
        input.seekerId,
        provider.user_id,
        providerType,
        provider.id,
        flatCode,
        categoryLabel,
        description,
        preferredDate,
        preferredTime,
        ratePaise,
        schedule,
    ]);
    const created = res.rows[0];
    await (0, notification_service_1.sendNotification)(
        provider.user_id.toString(),
        'New Service Request',
        `Flat ${flatCode} requested ${categoryLabel} on ${preferredDate} (${preferredTime})`,
        'SERVICE_REQUEST_NEW',
        created.id,
        { requestId: created.id, providerType }
    );
    return mapAgreementRow({ ...created, provider_name: provider.name, provider_account_type: provider.account_type });
}

async function listSeekerRequests(seekerId) {
    const res = await (0, supabase_1.query)(`SELECT sa.*,
              COALESCE(sp_id.name, sp_user.name) AS provider_name,
              COALESCE(sp_id.account_type, sp_user.account_type) AS provider_account_type,
              COALESCE(sp_id.phone, sp_user.phone) AS provider_phone,
              (SELECT COUNT(*)::int FROM service_chats sc WHERE sc.request_id = sa.id AND sc.sender_id <> $1 AND COALESCE(sc.is_read, false) = false) AS unread_chat_count
       FROM service_agreements sa
       LEFT JOIN service_providers sp_id ON sa.service_offering_id = sp_id.id
       LEFT JOIN service_providers sp_user ON sa.provider_user_id = sp_user.user_id AND sa.service_offering_id IS NULL
       WHERE sa.seeker_id = $1
       ORDER BY sa.created_at DESC`, [seekerId]);
    return res.rows.map(mapAgreementRow);
}
exports.getSeekerRequests = listSeekerRequests;

async function listProviderRequests(providerUserId) {
    const res = await (0, supabase_1.query)(`SELECT sa.*, u.full_name AS seeker_name, u.username AS seeker_username, u.phone AS seeker_phone,
              (SELECT COUNT(*)::int FROM service_chats sc WHERE sc.request_id = sa.id AND sc.sender_id <> $1 AND COALESCE(sc.is_read, false) = false) AS unread_chat_count
       FROM service_agreements sa
       LEFT JOIN users u ON sa.seeker_id = u.id
       WHERE sa.provider_user_id = $1
       ORDER BY sa.created_at DESC`, [providerUserId]);
    return res.rows.map(mapAgreementRow);
}
exports.getProviderRequests = listProviderRequests;

async function getRequestById(requestId, userId) {
    const res = await (0, supabase_1.query)(`SELECT sa.*,
              COALESCE(sp_id.name, sp_user.name) AS provider_name,
              COALESCE(sp_id.account_type, sp_user.account_type) AS provider_account_type,
              COALESCE(sp_id.phone, sp_user.phone) AS provider_phone,
              u.full_name AS seeker_name,
              u.username AS seeker_username,
              u.phone AS seeker_phone
       FROM service_agreements sa
       LEFT JOIN service_providers sp_id ON sa.service_offering_id = sp_id.id
       LEFT JOIN service_providers sp_user ON sa.provider_user_id = sp_user.user_id AND sa.service_offering_id IS NULL
       LEFT JOIN users u ON sa.seeker_id = u.id
       WHERE sa.id = $1`, [requestId]);
    const row = res.rows[0];
    if (!row)
        return null;
    if (userId && row.seeker_id?.toString() !== userId.toString() && row.provider_user_id?.toString() !== userId.toString()) {
        throw Object.assign(new Error('Forbidden: not a participant in this request'), { statusCode: 403 });
    }
    return mapAgreementRow(row);
}

function normalizeTargetStatus(actionOrStatus) {
    const raw = String(actionOrStatus || '').toUpperCase().trim();
    if (raw === 'ACCEPT' || raw === 'ACCEPTED')
        return 'ACCEPTED';
    if (raw === 'REJECT' || raw === 'DECLINE' || raw === 'REJECTED' || raw === 'DECLINED')
        return 'REJECTED';
    if (raw === 'START' || raw === 'IN_PROGRESS')
        return 'IN_PROGRESS';
    if (raw === 'COMPLETE' || raw === 'COMPLETED')
        return 'COMPLETED';
    return raw;
}

async function respondToRequest(requestId, providerUserId, actionOrBody, reasonArg) {
    const existingRes = await (0, supabase_1.query)('SELECT * FROM service_agreements WHERE id = $1', [requestId]);
    const existing = existingRes.rows[0];
    if (!existing) {
        throw Object.assign(new Error('Service request not found'), { statusCode: 404 });
    }
    if (existing.provider_user_id?.toString() !== providerUserId.toString()) {
        throw Object.assign(new Error('Forbidden: you are not assigned to this request'), { statusCode: 403 });
    }
    const actionRaw = typeof actionOrBody === 'string' ? actionOrBody : (actionOrBody?.status || actionOrBody?.action);
    const reason = typeof actionOrBody === 'object' ? (actionOrBody?.rejectionReason || actionOrBody?.declineReason || reasonArg) : reasonArg;
    const nextStatus = normalizeTargetStatus(actionRaw);
    const currentStatus = String(existing.status || 'PENDING').toUpperCase();
    const allowed = VALID_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(nextStatus)) {
        throw Object.assign(new Error(`Invalid status transition from ${currentStatus} to ${nextStatus}`), { statusCode: 400 });
    }

    const res = await (0, supabase_1.query)(`UPDATE service_agreements
       SET status = $1,
           rejection_reason = COALESCE($2, rejection_reason),
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`, [nextStatus, nextStatus === 'REJECTED' ? (reason || 'Unavailable') : null, requestId]);
    const updated = res.rows[0];

    const notifMap = {
        ACCEPTED: {
            title: 'Service Request Accepted',
            body: `Your request for ${existing.category} was accepted. You can now chat with the provider.`,
            type: 'SERVICE_REQUEST_ACCEPTED',
        },
        REJECTED: {
            title: 'Service Request Rejected',
            body: reason ? `Your ${existing.category} request was declined: ${reason}` : `Your ${existing.category} request was declined.`,
            type: 'SERVICE_REQUEST_REJECTED',
        },
        IN_PROGRESS: {
            title: 'Service Started',
            body: `Your ${existing.category} service is now in progress.`,
            type: 'SERVICE_REQUEST_IN_PROGRESS',
        },
        COMPLETED: {
            title: 'Service Completed',
            body: `Your ${existing.category} service has been marked as completed.`,
            type: 'SERVICE_REQUEST_COMPLETED',
        },
    };
    const notif = notifMap[nextStatus];
    if (notif && existing.seeker_id) {
        await (0, notification_service_1.sendNotification)(existing.seeker_id.toString(), notif.title, notif.body, notif.type, requestId, { requestId, status: nextStatus, rejectionReason: reason || null });
    }
    return mapAgreementRow(updated);
}

async function updateRequestStatus(requestId, userId, status, reason) {
    return respondToRequest(requestId, userId, { status, rejectionReason: reason });
}

async function cancelRequest(requestId, userId) {
    const existingRes = await (0, supabase_1.query)('SELECT * FROM service_agreements WHERE id = $1', [requestId]);
    const existing = existingRes.rows[0];
    if (!existing) {
        throw Object.assign(new Error('Service request not found'), { statusCode: 404 });
    }
    if (existing.seeker_id?.toString() !== userId.toString()) {
        throw Object.assign(new Error('Forbidden: only the requesting resident can cancel'), { statusCode: 403 });
    }
    const currentStatus = String(existing.status || 'PENDING').toUpperCase();
    if (!['PENDING', 'REQUESTED'].includes(currentStatus)) {
        throw Object.assign(new Error(`Cannot cancel a request in ${currentStatus} status`), { statusCode: 400 });
    }
    const res = await (0, supabase_1.query)(`UPDATE service_agreements SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1 RETURNING *`, [requestId]);
    if (existing.provider_user_id) {
        await (0, notification_service_1.sendNotification)(
            existing.provider_user_id.toString(),
            'Service Request Cancelled',
            `Flat ${existing.flat_code} cancelled their ${existing.category} request.`,
            'SERVICE_REQUEST_CANCELLED',
            requestId,
            { requestId }
        );
    }
    return mapAgreementRow(res.rows[0]);
}
