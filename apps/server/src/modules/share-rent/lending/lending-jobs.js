"use strict";

const { agenda } = require('../../../config/agenda');
const { processLendingReturnReminders } = require('./lending.service');

let lendingTimer = null;

function registerLendingJobs() {
    agenda.define('lending-return-reminders', async () => {
        await processLendingReturnReminders();
    });

    if (!lendingTimer) {
        // Sweep every 15 minutes (deduplicated per request + reminder_type in DB)
        lendingTimer = setInterval(() => {
            processLendingReturnReminders().catch((err) => {
                console.error('[LENDING SCHEDULER] Reminder sweep failed:', err.message);
            });
        }, 15 * 60 * 1000);
        if (typeof lendingTimer.unref === 'function') {
            lendingTimer.unref();
        }
        console.info('[LENDING] R3 1-day-before return reminder scheduler active');
    }
}

module.exports = { registerLendingJobs };
