"use strict";

const {
    calculateReminderSchedule,
    buildExpiryNotification,
    MS_PER_MINUTE,
    MS_PER_HOUR,
} = require('../src/modules/share-rent/bookings/rental-reminder.service');

describe('Smart Rental Expiry Reminder Calculation', () => {
    const start = new Date('2026-12-18T04:30:00.000Z'); // 2026-12-18 10:00 AM IST

    test.each([
        { label: '72 hours', durationMs: 72 * MS_PER_HOUR, expectedRule: 'ONE_DAY_BEFORE', expectedOffsetMs: 48 * MS_PER_HOUR },
        { label: '48 hours', durationMs: 48 * MS_PER_HOUR, expectedRule: 'ONE_DAY_BEFORE', expectedOffsetMs: 24 * MS_PER_HOUR },
        { label: '25 hours', durationMs: 25 * MS_PER_HOUR, expectedRule: 'ONE_DAY_BEFORE', expectedOffsetMs: 1 * MS_PER_HOUR },
        { label: '24 hours (boundary -> 20% rule)', durationMs: 24 * MS_PER_HOUR, expectedRule: 'TWENTY_PERCENT_REMAINING', expectedOffsetMs: 19.2 * MS_PER_HOUR },
        { label: '10 hours', durationMs: 10 * MS_PER_HOUR, expectedRule: 'TWENTY_PERCENT_REMAINING', expectedOffsetMs: 8 * MS_PER_HOUR },
        { label: '5 hours', durationMs: 5 * MS_PER_HOUR, expectedRule: 'TWENTY_PERCENT_REMAINING', expectedOffsetMs: 4 * MS_PER_HOUR },
        { label: '30 minutes', durationMs: 30 * MS_PER_MINUTE, expectedRule: 'TWENTY_PERCENT_REMAINING', expectedOffsetMs: 24 * MS_PER_MINUTE },
    ])('$label uses $expectedRule', ({ durationMs, expectedRule, expectedOffsetMs }) => {
        const end = new Date(start.getTime() + durationMs);
        const result = calculateReminderSchedule(start, end);

        expect(result).not.toBeNull();
        expect(result.rule).toBe(expectedRule);
        expect(result.reminderAt.getTime() - start.getTime()).toBe(Math.round(expectedOffsetMs));
    });

    test('exact example from spec: Dec 18 10:00 AM to Dec 21 10:00 AM reminds Dec 20 10:00 AM', () => {
        const s = new Date('2026-12-18T10:00:00+05:30');
        const e = new Date('2026-12-21T10:00:00+05:30');
        const sched = calculateReminderSchedule(s, e);
        expect(sched.rule).toBe('ONE_DAY_BEFORE');
        expect(sched.reminderAt.toISOString()).toBe(new Date('2026-12-20T10:00:00+05:30').toISOString());

        const notif = buildExpiryNotification(sched.rule, 'Bosch Drill', s, e, sched.reminderAt);
        expect(notif.body).toContain('Reminder: Your rental period for Bosch Drill ends tomorrow.');
        expect(notif.body).toContain('Please return the item by');
        expect(notif.data.itemName).toBe('Bosch Drill');
        expect(notif.data.remainingTime).toBe('24h');
    });

    test('<= 24h notification wording matches spec', () => {
        const s = new Date('2026-12-18T10:00:00+05:30');
        const e = new Date('2026-12-18T20:00:00+05:30');
        const sched = calculateReminderSchedule(s, e);
        expect(sched.rule).toBe('TWENTY_PERCENT_REMAINING');

        const notif = buildExpiryNotification(sched.rule, 'Projector', s, e, sched.reminderAt);
        expect(notif.body).toContain('Rental Expiry Alert: Only 20% of your rental time remains for Projector.');
        expect(notif.body).toContain('Please return the item by');
        expect(notif.data.remainingTime).toBe('2h');
    });

    test('returns null for missing, invalid, or non-positive durations', () => {
        expect(calculateReminderSchedule(null, new Date())).toBeNull();
        expect(calculateReminderSchedule(new Date(), null)).toBeNull();
        expect(calculateReminderSchedule('invalid', new Date())).toBeNull();
        expect(calculateReminderSchedule(start, start)).toBeNull();
        expect(calculateReminderSchedule(new Date(start.getTime() + 1000), start)).toBeNull();
    });
});
