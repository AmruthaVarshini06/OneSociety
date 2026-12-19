"use strict";

const { agenda } = require('../../../config/agenda');
const { processRentalExpiryReminders } = require('./rental-reminder.service');

let rentalReminderTimer = null;

function registerRentalReminderJobs() {
    agenda.define('rental-expiry-reminders', async () => {
        await processRentalExpiryReminders();
    });

    if (!rentalReminderTimer) {
        // Immediate startup sweep so any reminders missed during server restart fire right away
        processRentalExpiryReminders().catch((err) => {
            console.error('[RENTAL REMINDERS] Startup sweep failed:', err.message);
        });

        // Database-backed sweep every 30 seconds (supports sub-hour rentals accurately & deduplicates via Postgres)
        rentalReminderTimer = setInterval(() => {
            processRentalExpiryReminders().catch((err) => {
                console.error('[RENTAL REMINDERS] Periodic sweep failed:', err.message);
            });
        }, 30 * 1000);

        if (typeof rentalReminderTimer.unref === 'function') {
            rentalReminderTimer.unref();
        }
        console.info('[SHARE & RENT] Smart rental expiry reminder scheduler active (30s sweep)');
    }
}

module.exports = { registerRentalReminderJobs };
