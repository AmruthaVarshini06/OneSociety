"use strict";

const { query, getClient } = require('../../../config/supabase');
const { sendNotification } = require('../../../shared/notifications/notification.service');

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

const EXPIRY_REMINDER_TYPES = ['EXPIRY_ONE_DAY_BEFORE', 'EXPIRY_TWENTY_PERCENT'];
const ACTIVE_REMINDER_BOOKING_STATUSES = ['ACCEPTED', 'PICKUP_PENDING', 'IN_USE'];

function toValidDate(val) {
    if (!val) return null;
    const d = val instanceof Date ? val : new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
}

function formatDurationHuman(ms) {
    const safeMs = Math.max(0, Number(ms) || 0);
    const totalMinutes = Math.round(safeMs / MS_PER_MINUTE);
    if (totalMinutes < 60) {
        return `${totalMinutes}m`;
    }
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (mins === 0) {
        return `${hours}h`;
    }
    return `${hours}h ${mins}m`;
}

function formatDateTime(val) {
    const d = toValidDate(val);
    if (!d) return '—';
    try {
        return d.toLocaleString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
            timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
        });
    } catch {
        return d.toISOString();
    }
}

/**
 * Pure smart reminder calculation per specification:
 * - Duration > 24 hours: remind 24 hours (1 day) before rental end.
 * - Duration <= 24 hours (including exactly 24h & sub-hour): remind when 20% remains (start + 80% * duration).
 */
function calculateReminderSchedule(startInput, endInput) {
    const startAt = toValidDate(startInput);
    const endAt = toValidDate(endInput);
    if (!startAt || !endAt) return null;
    const durationMs = endAt.getTime() - startAt.getTime();
    if (durationMs <= 0) return null;

    const durationMinutes = Math.round((durationMs / MS_PER_MINUTE) * 100) / 100;
    const durationHours = Math.round((durationMs / MS_PER_HOUR) * 100) / 100;

    if (durationMs > MS_PER_DAY) {
        const reminderAt = new Date(endAt.getTime() - MS_PER_DAY);
        return {
            startAt,
            endAt,
            durationMs,
            durationMinutes,
            durationHours,
            durationLabel: formatDurationHuman(durationMs),
            rule: 'ONE_DAY_BEFORE',
            reminderType: 'EXPIRY_ONE_DAY_BEFORE',
            reminderAt,
            remainingAtReminderMs: MS_PER_DAY,
            remainingAtReminderLabel: formatDurationHuman(MS_PER_DAY),
        };
    }

    const elapsedBeforeReminderMs = Math.round(durationMs * 0.8);
    const reminderAt = new Date(startAt.getTime() + elapsedBeforeReminderMs);
    const remainingAtReminderMs = Math.max(0, durationMs - elapsedBeforeReminderMs);
    return {
        startAt,
        endAt,
        durationMs,
        durationMinutes,
        durationHours,
        durationLabel: formatDurationHuman(durationMs),
        rule: 'TWENTY_PERCENT_REMAINING',
        reminderType: 'EXPIRY_TWENTY_PERCENT',
        reminderAt,
        remainingAtReminderMs,
        remainingAtReminderLabel: formatDurationHuman(remainingAtReminderMs),
    };
}

function buildExpiryNotification(rule, itemName, startAt, endAt, now) {
    const endFormatted = formatDateTime(endAt);
    const startFormatted = formatDateTime(startAt);
    const refNow = toValidDate(now) || new Date();
    const totalDurationMs = Math.max(0, endAt.getTime() - startAt.getTime());
    const remainingMs = Math.min(totalDurationMs, Math.max(0, endAt.getTime() - refNow.getTime()));
    const remainingLabel = formatDurationHuman(remainingMs);
    const safeName = itemName || 'your rented item';

    if (rule === 'ONE_DAY_BEFORE') {
        return {
            title: `Return Reminder: ${safeName} Due Tomorrow`,
            body: `Reminder: Your rental period for ${safeName} ends tomorrow. Please return the item by ${endFormatted}.`,
            notificationType: 'RENTAL_EXPIRY_REMINDER',
            data: {
                module: 'rentals',
                itemName: safeName,
                reminderRule: rule,
                rentalStartTime: startAt.toISOString(),
                rentalEndTime: endAt.toISOString(),
                rentalStartFormatted: startFormatted,
                returnDeadline: endFormatted,
                remainingTime: remainingLabel,
            },
        };
    }

    return {
        title: `Rental Expiry Alert: ${safeName}`,
        body: `Rental Expiry Alert: Only 20% of your rental time remains for ${safeName}. Please return the item by ${endFormatted}.`,
        notificationType: 'RENTAL_EXPIRY_REMINDER',
        data: {
            module: 'rentals',
            itemName: safeName,
            reminderRule: rule,
            rentalStartTime: startAt.toISOString(),
            rentalEndTime: endAt.toISOString(),
            rentalStartFormatted: startFormatted,
            returnDeadline: endFormatted,
            remainingTime: remainingLabel,
        },
    };
}

/**
 * Cancels all pending reminders for a booking (used on cancellation, rejection, early return, or date change).
 */
async function cancelPendingReminders(bookingId, options = {}) {
    const { updateBookingStatus = true, client = null } = options;
    const exec = client ? client.query.bind(client) : query;

    const res = await exec(
        `UPDATE rental_reminders
         SET status = 'CANCELLED', cancelled_at = NOW(), updated_at = NOW()
         WHERE booking_id = $1 AND status = 'PENDING'
         RETURNING id`,
        [bookingId]
    );

    if (updateBookingStatus) {
        await exec(
            `UPDATE rental_bookings
             SET reminder_status = 'CANCELLED', updated_at = NOW()
             WHERE id = $1 AND reminder_status = 'SCHEDULED'`,
            [bookingId]
        );
    }

    return { cancelledCount: res.rows.length };
}

/**
 * Schedules or recalculates the smart expiry reminder for an approved/active rental booking.
 * Persists schedule cleanly in DB so server restarts never lose pending reminders.
 */
async function scheduleOrRecalculateReminder(bookingId, options = {}) {
    const { deliverIfDue = true, now = new Date() } = options;
    const refNow = toValidDate(now) || new Date();

    const client = await getClient();
    let scheduledReminder = null;
    let schedule = null;
    let bookingStatus = null;
    let itemName = null;

    try {
        await client.query('BEGIN');

        const bRes = await client.query(
            `SELECT rb.*, ri.name AS item_name
             FROM rental_bookings rb
             LEFT JOIN rental_items ri ON ri.id = rb.item_id
             WHERE rb.id = $1
             FOR UPDATE OF rb`,
            [bookingId]
        );
        const booking = bRes.rows[0];
        if (!booking) {
            await client.query('ROLLBACK');
            return null;
        }

        bookingStatus = booking.status;
        itemName = booking.item_name || 'Rental Item';

        if (!ACTIVE_REMINDER_BOOKING_STATUSES.includes(booking.status)) {
            await cancelPendingReminders(bookingId, { updateBookingStatus: true, client });
            await client.query('COMMIT');
            return null;
        }

        const startAt = options.startAt || booking.actual_start_at || booking.start_at;
        const endAt = options.endAt || booking.effective_end_at || booking.expected_end_at;
        schedule = calculateReminderSchedule(startAt, endAt);

        if (!schedule) {
            // Invalid or missing start/end time: do not schedule reminder
            await cancelPendingReminders(bookingId, { updateBookingStatus: false, client });
            await client.query(
                `UPDATE rental_bookings
                 SET rental_duration_minutes = NULL,
                     reminder_rule = NULL,
                     reminder_scheduled_at = NULL,
                     reminder_status = 'SKIPPED',
                     updated_at = NOW()
                 WHERE id = $1`,
                [bookingId]
            );
            await client.query('COMMIT');
            return null;
        }

        // Cancel prior pending expiry reminders before inserting the recalculated version
        await client.query(
            `UPDATE rental_reminders
             SET status = 'CANCELLED', cancelled_at = NOW(), updated_at = NOW()
             WHERE booking_id = $1
               AND status = 'PENDING'
               AND reminder_type = ANY($2::text[])`,
            [bookingId, EXPIRY_REMINDER_TYPES]
        );

        const verRes = await client.query(
            `SELECT COALESCE(MAX(schedule_version), 0)::int + 1 AS next_ver
             FROM rental_reminders
             WHERE booking_id = $1`,
            [bookingId]
        );
        const nextVersion = verRes.rows[0].next_ver;

        const payload = {
            itemName,
            startAt: schedule.startAt.toISOString(),
            endAt: schedule.endAt.toISOString(),
            durationMinutes: schedule.durationMinutes,
            durationLabel: schedule.durationLabel,
            rule: schedule.rule,
            remainingAtReminderLabel: schedule.remainingAtReminderLabel,
        };

        const insRes = await client.query(
            `INSERT INTO rental_reminders (
                booking_id, society_id, renter_id, reminder_type, schedule_version,
                scheduled_for, status, payload
             ) VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', $7::jsonb)
             RETURNING *`,
            [
                booking.id,
                booking.society_id,
                booking.renter_id,
                schedule.reminderType,
                nextVersion,
                schedule.reminderAt.toISOString(),
                JSON.stringify(payload),
            ]
        );
        scheduledReminder = insRes.rows[0];

        await client.query(
            `UPDATE rental_bookings
             SET rental_duration_minutes = $1,
                 reminder_rule = $2,
                 reminder_scheduled_at = $3,
                 reminder_status = 'SCHEDULED',
                 reminder_sent_at = NULL,
                 overdue_notified_at = CASE WHEN $4::timestamptz > $5::timestamptz THEN NULL ELSE overdue_notified_at END,
                 updated_at = NOW()
             WHERE id = $6`,
            [
                schedule.durationMinutes,
                schedule.rule,
                schedule.reminderAt.toISOString(),
                schedule.endAt.toISOString(),
                refNow.toISOString(),
                bookingId,
            ]
        );

        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }

    // Edge case #10: If reminder time already passed when approved/started and rental is still active, send immediately
    if (
        deliverIfDue &&
        scheduledReminder &&
        schedule &&
        ACTIVE_REMINDER_BOOKING_STATUSES.includes(bookingStatus) &&
        schedule.reminderAt.getTime() <= refNow.getTime() &&
        schedule.endAt.getTime() > refNow.getTime()
    ) {
        await processRentalExpiryReminders({ referenceTime: refNow, bookingId });
    }

    return scheduledReminder;
}

/**
 * Reliable database-backed sweep that:
 * 1) Sends due expiry reminders atomically (zero duplicates even with concurrent runs).
 * 2) Marks expired active rentals as OVERDUE (never RETURNED) and notifies borrower & owner once.
 */
async function processRentalExpiryReminders(options = {}) {
    const refNow = toValidDate(options.referenceTime) || new Date();
    const bookingFilter = options.bookingId || null;
    const summary = {
        remindersSent: 0,
        remindersCancelledInactive: 0,
        overdueMarked: 0,
        overdueNotificationsSent: 0,
    };

    // -----------------------------------------------------------------------
    // 1. Process due PENDING expiry reminders atomically
    // -----------------------------------------------------------------------
    const client = await getClient();
    let claimed = [];
    try {
        await client.query('BEGIN');
        const params = [refNow.toISOString(), EXPIRY_REMINDER_TYPES];
        let extraFilter = '';
        if (bookingFilter) {
            params.push(bookingFilter);
            extraFilter = ` AND rr.booking_id = $3`;
        }

        const dueRes = await client.query(
            `SELECT rr.id
             FROM rental_reminders rr
             WHERE rr.status = 'PENDING'
               AND rr.reminder_type = ANY($2::text[])
               AND rr.scheduled_for <= $1::timestamptz
               ${extraFilter}
             ORDER BY rr.scheduled_for ASC
             LIMIT 100
             FOR UPDATE OF rr SKIP LOCKED`,
            params
        );

        if (dueRes.rows.length > 0) {
            const ids = dueRes.rows.map((r) => r.id);
            const updRes = await client.query(
                `UPDATE rental_reminders rr
                 SET status = CASE
                     WHEN rb.status = ANY($3::text[]) THEN 'SENT'
                     ELSE 'CANCELLED'
                 END,
                 sent_at = CASE WHEN rb.status = ANY($3::text[]) THEN $2::timestamptz ELSE NULL END,
                 cancelled_at = CASE WHEN rb.status = ANY($3::text[]) THEN NULL ELSE $2::timestamptz END,
                 updated_at = NOW()
                 FROM rental_bookings rb
                 LEFT JOIN rental_items ri ON ri.id = rb.item_id
                 WHERE rr.id = ANY($1::uuid[])
                   AND rr.booking_id = rb.id
                 RETURNING rr.*, rb.status AS booking_status, rb.renter_id AS booking_renter_id,
                           rb.actual_start_at, rb.start_at, rb.effective_end_at, rb.expected_end_at,
                           rb.reminder_rule AS booking_reminder_rule,
                           ri.name AS item_name`,
                [ids, refNow.toISOString(), ACTIVE_REMINDER_BOOKING_STATUSES]
            );
            claimed = updRes.rows;

            for (const row of claimed) {
                if (row.status === 'SENT') {
                    await client.query(
                        `UPDATE rental_bookings
                         SET reminder_status = 'SENT', reminder_sent_at = $1::timestamptz, updated_at = NOW()
                         WHERE id = $2`,
                        [refNow.toISOString(), row.booking_id]
                    );
                }
            }
        }
        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }

    for (const row of claimed) {
        if (row.status !== 'SENT') {
            summary.remindersCancelledInactive += 1;
            continue;
        }
        const rule = row.reminder_type === 'EXPIRY_ONE_DAY_BEFORE' ? 'ONE_DAY_BEFORE' : 'TWENTY_PERCENT_REMAINING';
        const startAt = toValidDate(row.actual_start_at || row.start_at) || refNow;
        const endAt = toValidDate(row.effective_end_at || row.expected_end_at) || refNow;
        const notif = buildExpiryNotification(rule, row.item_name, startAt, endAt, refNow);
        await sendNotification(
            String(row.booking_renter_id),
            notif.title,
            notif.body,
            notif.notificationType,
            String(row.booking_id),
            { bookingId: String(row.booking_id), reminderId: String(row.id), ...notif.data }
        );
        summary.remindersSent += 1;
    }

    // -----------------------------------------------------------------------
    // 2. Mark expired active rentals as OVERDUE (NEVER auto-returned!)
    //    and notify both borrower & owner once (deduplicated via rental_reminders).
    // -----------------------------------------------------------------------
    const overdueParams = [refNow.toISOString()];
    let overdueFilter = '';
    if (bookingFilter) {
        overdueParams.push(bookingFilter);
        overdueFilter = ` AND rb.id = $2`;
    }

    const overdueRes = await query(
        `UPDATE rental_bookings rb
         SET status = 'OVERDUE',
             overdue_notified_at = $1::timestamptz,
             updated_at = NOW()
         FROM rental_items ri
         WHERE rb.item_id = ri.id
           AND rb.status = 'IN_USE'
           AND COALESCE(rb.effective_end_at, rb.expected_end_at) < $1::timestamptz
           ${overdueFilter}
         RETURNING rb.id, rb.society_id, rb.renter_id, rb.owner_id,
                   rb.actual_start_at, rb.start_at, rb.effective_end_at, rb.expected_end_at,
                   ri.name AS item_name`,
        overdueParams
    );

    for (const b of overdueRes.rows) {
        summary.overdueMarked += 1;
        await cancelPendingReminders(b.id, { updateBookingStatus: false });
        const endAt = toValidDate(b.effective_end_at || b.expected_end_at) || refNow;
        const endFormatted = formatDateTime(endAt);

        const insBorrower = await query(
            `INSERT INTO rental_reminders (
                booking_id, society_id, renter_id, reminder_type, schedule_version,
                scheduled_for, status, sent_at, payload
             ) VALUES ($1, $2, $3, 'OVERDUE_BORROWER', 1, $4::timestamptz, 'SENT', $4::timestamptz, $5::jsonb)
             ON CONFLICT (booking_id, reminder_type, schedule_version) DO NOTHING
             RETURNING id`,
            [b.id, b.society_id, b.renter_id, refNow.toISOString(), JSON.stringify({ itemName: b.item_name, endAt: endAt.toISOString() })]
        );
        if (insBorrower.rows.length > 0) {
            await sendNotification(
                String(b.renter_id),
                `Overdue Return: ${b.item_name}`,
                `Your rental return deadline for ${b.item_name} (${endFormatted}) has passed. Please return the item immediately and coordinate with the owner.`,
                'RENTAL_OVERDUE',
                String(b.id),
                {
                    module: 'rentals',
                    bookingId: String(b.id),
                    itemName: b.item_name,
                    returnDeadline: endFormatted,
                    remainingTime: 'Overdue',
                }
            );
            summary.overdueNotificationsSent += 1;
        }

        const insOwner = await query(
            `INSERT INTO rental_reminders (
                booking_id, society_id, renter_id, reminder_type, schedule_version,
                scheduled_for, status, sent_at, payload
             ) VALUES ($1, $2, $3, 'OVERDUE_OWNER', 1, $4::timestamptz, 'SENT', $4::timestamptz, $5::jsonb)
             ON CONFLICT (booking_id, reminder_type, schedule_version) DO NOTHING
             RETURNING id`,
            [b.id, b.society_id, b.owner_id, refNow.toISOString(), JSON.stringify({ itemName: b.item_name, endAt: endAt.toISOString() })]
        );
        if (insOwner.rows.length > 0) {
            await sendNotification(
                String(b.owner_id),
                `Rental Overdue: ${b.item_name}`,
                `The rental deadline for ${b.item_name} (${endFormatted}) has passed and the item has not been confirmed returned yet.`,
                'RENTAL_OVERDUE_OWNER',
                String(b.id),
                {
                    module: 'rentals',
                    bookingId: String(b.id),
                    itemName: b.item_name,
                    returnDeadline: endFormatted,
                }
            );
            summary.overdueNotificationsSent += 1;
        }
    }

    return summary;
}

module.exports = {
    MS_PER_MINUTE,
    MS_PER_HOUR,
    MS_PER_DAY,
    calculateReminderSchedule,
    formatDurationHuman,
    formatDateTime,
    buildExpiryNotification,
    scheduleOrRecalculateReminder,
    cancelPendingReminders,
    processRentalExpiryReminders,
};
