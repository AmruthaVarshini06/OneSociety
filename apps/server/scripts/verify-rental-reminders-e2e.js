"use strict";
const path = require('path');
const assert = require('assert');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { query, pool } = require('../src/config/supabase');
const {
    scheduleOrRecalculateReminder,
    cancelPendingReminders,
    processRentalExpiryReminders,
    MS_PER_HOUR,
    MS_PER_MINUTE,
} = require('../src/modules/share-rent/bookings/rental-reminder.service');

async function main() {
    const itemRes = await query("SELECT id, society_id, owner_id, flat_id FROM rental_items LIMIT 1");
    assert(itemRes.rows[0], 'Need at least 1 rental_item for E2E verification');
    const item = itemRes.rows[0];
    const renterRes = await query(
        "SELECT id, flat_id FROM users WHERE society_id = $1 AND role = 'resident' AND id <> $2 AND flat_id IS NOT NULL LIMIT 1",
        [item.society_id, item.owner_id]
    );
    assert(renterRes.rows[0], 'Need a second resident for E2E verification');
    const renter = renterRes.rows[0];

    const createdIds = [];
    const insertTestBooking = async (startAt, endAt, status = 'IN_USE', billingUnit = 'HOUR', units = 10) => {
        const res = await query(
            `INSERT INTO rental_bookings (
                society_id, item_id, renter_id, owner_id, renter_flat_id, owner_flat_id,
                billing_unit, booked_units, rate_per_unit_paise, charge_paise,
                safe_deposit_paise, total_escrow_paise, start_at, actual_start_at,
                expected_end_at, effective_end_at, status, reminder_status
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,10000,100000,50000,150000,$9,$9,$10,$10,$11,'NONE')
             RETURNING id`,
            [
                item.society_id, item.id, renter.id, item.owner_id,
                renter.flat_id, item.flat_id, billingUnit, units,
                startAt.toISOString(), endAt.toISOString(), status,
            ]
        );
        createdIds.push(res.rows[0].id);
        return res.rows[0].id;
    };

    try {
        const base = new Date('2026-12-20T10:00:00+05:30');

        // 1. > 24h (72h) -> reminds 24h before expiry + deduplication + overdue transition (never RETURNED)
        const b72 = await insertTestBooking(base, new Date(base.getTime() + 72 * MS_PER_HOUR), 'IN_USE', 'DAY', 3);
        const r72 = await scheduleOrRecalculateReminder(b72, { deliverIfDue: false, now: base });
        assert.strictEqual(r72.reminder_type, 'EXPIRY_ONE_DAY_BEFORE');
        assert.strictEqual(new Date(r72.scheduled_for).getTime(), base.getTime() + 48 * MS_PER_HOUR);

        // Before reminder time -> 0 sent
        const sEarly = await processRentalExpiryReminders({ bookingId: b72, referenceTime: new Date(base.getTime() + 47 * MS_PER_HOUR) });
        assert.strictEqual(sEarly.remindersSent, 0);

        // At reminder time -> exactly 1 sent
        const sDue = await processRentalExpiryReminders({ bookingId: b72, referenceTime: new Date(base.getTime() + 48 * MS_PER_HOUR) });
        assert.strictEqual(sDue.remindersSent, 1);

        // Duplicate sweep -> 0 sent
        const sDup = await processRentalExpiryReminders({ bookingId: b72, referenceTime: new Date(base.getTime() + 49 * MS_PER_HOUR) });
        assert.strictEqual(sDup.remindersSent, 0);

        // After deadline -> marked OVERDUE (NOT RETURNED!), borrower + owner notified once
        const sOver = await processRentalExpiryReminders({ bookingId: b72, referenceTime: new Date(base.getTime() + 73 * MS_PER_HOUR) });
        assert.strictEqual(sOver.overdueMarked, 1);
        assert.strictEqual(sOver.overdueNotificationsSent, 2);
        const b72Row = (await query('SELECT status FROM rental_bookings WHERE id = $1', [b72])).rows[0];
        assert.strictEqual(b72Row.status, 'OVERDUE', 'Expired rental must become OVERDUE, never RETURNED');
        const sOverDup = await processRentalExpiryReminders({ bookingId: b72, referenceTime: new Date(base.getTime() + 74 * MS_PER_HOUR) });
        assert.strictEqual(sOverDup.overdueMarked, 0);
        console.log('PASSED: 72h rule, dedup, overdue transition & dual alerts');

        // 2. 24h boundary & 30m sub-hour -> 20% rule
        const b24 = await insertTestBooking(base, new Date(base.getTime() + 24 * MS_PER_HOUR));
        const r24 = await scheduleOrRecalculateReminder(b24, { deliverIfDue: false, now: base });
        assert.strictEqual(r24.reminder_type, 'EXPIRY_TWENTY_PERCENT');
        assert.strictEqual(new Date(r24.scheduled_for).getTime(), base.getTime() + 19.2 * MS_PER_HOUR);

        const b30m = await insertTestBooking(base, new Date(base.getTime() + 30 * MS_PER_MINUTE));
        const r30m = await scheduleOrRecalculateReminder(b30m, { deliverIfDue: false, now: base });
        assert.strictEqual(r30m.reminder_type, 'EXPIRY_TWENTY_PERCENT');
        assert.strictEqual(new Date(r30m.scheduled_for).getTime(), base.getTime() + 24 * MS_PER_MINUTE);
        console.log('PASSED: 24h boundary (19.2h) and 30m (24m) scheduling');

        // 3. Extension / date change recalculates reminder & cancels old pending
        await scheduleOrRecalculateReminder(b30m, {
            startAt: base,
            endAt: new Date(base.getTime() + 48 * MS_PER_HOUR),
            deliverIfDue: false,
            now: base,
        });
        const r30mRows = (await query('SELECT schedule_version, reminder_type, status FROM rental_reminders WHERE booking_id = $1 ORDER BY schedule_version', [b30m])).rows;
        assert.strictEqual(r30mRows[0].status, 'CANCELLED');
        assert.strictEqual(r30mRows[1].status, 'PENDING');
        assert.strictEqual(r30mRows[1].reminder_type, 'EXPIRY_ONE_DAY_BEFORE');
        console.log('PASSED: date change cancels prior reminder and reschedules');

        // 4. Early return / cancellation cancels pending reminder
        await cancelPendingReminders(b24, { updateBookingStatus: true });
        const b24State = (await query('SELECT reminder_status FROM rental_bookings WHERE id = $1', [b24])).rows[0];
        assert.strictEqual(b24State.reminder_status, 'CANCELLED');
        const b24After = await processRentalExpiryReminders({ bookingId: b24, referenceTime: new Date(base.getTime() + 20 * MS_PER_HOUR) });
        assert.strictEqual(b24After.remindersSent, 0);
        console.log('PASSED: cancellation prevents reminder delivery');

        // 5. Edge case #10: reminder time already passed when approved & still active -> immediate send
        const bPastRem = await insertTestBooking(base, new Date(base.getTime() + 10 * MS_PER_HOUR));
        await scheduleOrRecalculateReminder(bPastRem, {
            deliverIfDue: true,
            now: new Date(base.getTime() + 9 * MS_PER_HOUR), // 8h passed, 10h not yet reached
        });
        const bPastState = (await query('SELECT reminder_status FROM rental_bookings WHERE id = $1', [bPastRem])).rows[0];
        assert.strictEqual(bPastState.reminder_status, 'SENT');
        console.log('PASSED: immediate delivery when reminder time already elapsed on active booking');

        // 6. Edge case #8: rejected/pending never get reminders
        const bReq = await insertTestBooking(base, new Date(base.getTime() + 10 * MS_PER_HOUR), 'REQUESTED');
        const rReq = await scheduleOrRecalculateReminder(bReq, { deliverIfDue: false, now: base });
        assert.strictEqual(rReq, null);
        console.log('PASSED: unapproved REQUESTED bookings are not scheduled');

        console.log('\n🎉 ALL SMART RENTAL EXPIRY REMINDER E2E CHECKS PASSED!');
    } finally {
        if (createdIds.length > 0) {
            await query('DELETE FROM notifications WHERE reference_id = ANY($1::uuid[])', [createdIds]);
            await query('DELETE FROM rental_bookings WHERE id = ANY($1::uuid[])', [createdIds]);
        }
        await pool.end();
    }
}

main().catch((err) => {
    console.error('FAILED:', err);
    process.exit(1);
});
