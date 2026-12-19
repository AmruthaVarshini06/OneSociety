"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSocietyHelpJobs = registerSocietyHelpJobs;
exports.stopVisitorEscalationSweep = stopVisitorEscalationSweep;
const agenda_1 = require("../../../config/agenda");
const supabase_1 = require("../../../config/supabase");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const visitor_approval_service_1 = require("../services/visitor-approval.service");

let escalationSweepTimer = null;

function stopVisitorEscalationSweep() {
    if (escalationSweepTimer) {
        clearInterval(escalationSweepTimer);
        escalationSweepTimer = null;
    }
}

function registerSocietyHelpJobs() {
    agenda_1.agenda.define('society-help-maintenance-reminders', async () => {
        try {
            const now = new Date();
            const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            const dayOfMonth = now.getDate();
            const unpaidDues = await (0, supabase_1.query)(`SELECT * FROM maintenance_dues WHERE billing_month = $1 AND status IN ('PENDING', 'OVERDUE')`, [currentMonthStr]);
            for (const due of unpaidDues.rows) {
                if (dayOfMonth <= 5) {
                    await (0, notification_service_1.sendNotification)(due.resident_user_id.toString(), 'Maintenance Due Reminder', `Maintenance fee of ₹${Number(due.amount_paise) / 100} for ${due.billing_month} is due by the 5th. Please pay in the app.`, 'MAINTENANCE_REMINDER', due.id);
                }
                else {
                    await (0, supabase_1.query)(`UPDATE maintenance_dues SET status = 'OVERDUE' WHERE id = $1`, [due.id]);
                    await (0, notification_service_1.sendNotification)(due.resident_user_id.toString(), 'Maintenance Fee Overdue', `Your maintenance fee of ₹${Number(due.amount_paise) / 100} for ${due.billing_month} is now overdue. Please clear it today.`, 'MAINTENANCE_OVERDUE', due.id);
                }
            }
        }
        catch (err) {
            console.error('[SCHEDULER] Maintenance reminder job error:', err);
        }
    });
    agenda_1.agenda.define('society-help-expired-pass-alert', async () => {
        try {
            const expiredWithInside = await (0, supabase_1.query)(`SELECT * FROM qr_passes
         WHERE pass_type IN ('VISITOR', 'EVENT_GUEST')
           AND valid_until < NOW()
           AND people_currently_inside > 0
           AND status = 'ACTIVE'`);
            for (const pass of expiredWithInside.rows) {
                const guards = await (0, supabase_1.query)(`SELECT id FROM users WHERE society_id = $1 AND role = 'guard'`, [pass.society_id]);
                for (const guard of guards.rows) {
                    await (0, notification_service_1.sendNotification)(guard.id.toString(), '⚠️ Expired Pass - Person Still Inside', `Pass ${pass.pass_code} for Flat ${pass.flat_code} expired, but ${pass.people_currently_inside} visitor(s) are still recorded inside!`, 'GATE_EXPIRED_PASS', pass.id);
                }
            }
        }
        catch (err) {
            console.error('[SCHEDULER] Expired pass alert error:', err);
        }
    });
    agenda_1.agenda.define('society-help-visitor-escalation', async (job) => {
        try {
            const data = job?.attrs?.data || {};
            if (data.requestId && data.targetStage) {
                await (0, visitor_approval_service_1.processVisitorEscalation)(data.requestId, data.targetStage);
            }
            else {
                await (0, visitor_approval_service_1.processDueVisitorEscalations)();
            }
        }
        catch (err) {
            console.error('[SCHEDULER] Visitor escalation job error:', err);
        }
    });

    stopVisitorEscalationSweep();
    const sweepIntervalMs = Number(process.env.VISITOR_ESCALATION_SWEEP_MS || 5000);
    escalationSweepTimer = setInterval(() => {
        (0, visitor_approval_service_1.processDueVisitorEscalations)().catch(() => undefined);
    }, Math.max(1000, sweepIntervalMs));
    if (typeof escalationSweepTimer.unref === 'function') {
        escalationSweepTimer.unref();
    }
}
