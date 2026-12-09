"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerServiceHubJobs = registerServiceHubJobs;
const agenda_1 = require("../../../config/agenda");
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const service_payment_service_1 = require("../payments/service-payment.service");
function registerServiceHubJobs() {
    agenda_1.agenda.define('sh-expire-stale-requests', async () => {
        try {
            const res = await (0, supabase_1.query)(`UPDATE service_requests
         SET status = 'EXPIRED'
         WHERE status = 'REQUESTED' AND expires_at < NOW()
         RETURNING *`);
            for (const req of res.rows) {
                if (req.seeker_id) {
                    await (0, notification_service_1.sendNotification)(req.seeker_id.toString(), 'Request expired', 'Your service request expired with no response.', 'SERVICE_REQUEST_EXPIRED', req.id.toString(), {});
                }
                if (req.provider_user_id) {
                    await (0, notification_service_1.sendNotification)(req.provider_user_id.toString(), 'Request expired', 'A service request you received expired.', 'SERVICE_REQUEST_EXPIRED', req.id.toString(), {});
                }
            }
            if (res.rows.length)
                console.info(`[SH] Expired ${res.rows.length} stale requests`);
        }
        catch (err) {
            console.error('[SH] Error expiring stale requests:', err);
        }
    });
    agenda_1.agenda.define('sh-schedule-reminders', async () => {
        try {
            const tomorrowVisits = await (0, supabase_1.query)(`SELECT * FROM service_visits
         WHERE scheduled_date = CURRENT_DATE + INTERVAL '1 day' AND status = 'SCHEDULED'`);
            for (const visit of tomorrowVisits.rows) {
                if (visit.provider_user_id) {
                    await (0, notification_service_1.sendNotification)(visit.provider_user_id.toString(), 'Tomorrow\'s visit reminder', `You have a visit at Flat ${visit.flat_code} tomorrow.`, 'SERVICE_REMINDER_EVENING', visit.id.toString(), {});
                }
                if (visit.seeker_id) {
                    await (0, notification_service_1.sendNotification)(visit.seeker_id.toString(), 'Visit tomorrow', `Your service provider is coming tomorrow.`, 'SERVICE_REMINDER_EVENING', visit.id.toString(), {});
                }
            }
        }
        catch (err) {
            console.error('[SH] Error sending visit reminders:', err);
        }
    });
    agenda_1.agenda.define('sh-auto-complete-one-time', async () => {
        try {
            await (0, supabase_1.query)(`UPDATE service_visits
         SET status = 'COMPLETED', completed_at = NOW()
         WHERE status = 'IN_PROGRESS' AND scheduled_date < CURRENT_DATE`);
        }
        catch (err) {
            console.error('[SH] Error auto-completing visits:', err);
        }
    });
    agenda_1.agenda.define('sh-process-overdue-payments', async () => {
        try {
            const overdue = await (0, supabase_1.query)(`SELECT id FROM service_payments
         WHERE status = 'PENDING' AND window_end < NOW()`);
            for (const row of overdue.rows) {
                await (0, service_payment_service_1.markOverdue)(row.id).catch(() => { });
            }
        }
        catch (err) {
            console.error('[SH] Error processing overdue payments:', err);
        }
    });
    console.info('[SH] ServiceHub background jobs registered successfully');
}
