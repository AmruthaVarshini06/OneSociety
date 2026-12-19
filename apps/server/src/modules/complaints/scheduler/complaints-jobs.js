"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerComplaintsJobs = registerComplaintsJobs;
const agenda_1 = require("../../../config/agenda");
const sla_service_1 = require("../services/sla.service");

let slaTimer = null;

function registerComplaintsJobs() {
    agenda_1.agenda.define('complaints-priority-recalc', async () => { });
    agenda_1.agenda.define('complaints-target-sla-reminders', async () => {
        await (0, sla_service_1.processSlaEscalations)();
    });
    agenda_1.agenda.define('complaints-work-overdue-reminders', async () => {
        await (0, sla_service_1.processSlaEscalations)();
    });
    agenda_1.agenda.define('complaints-auto-close', async () => { });

    if (!slaTimer) {
        slaTimer = setInterval(() => {
            (0, sla_service_1.processSlaEscalations)().catch((err) => {
                console.error('[SLA SCHEDULER] Sweep failed:', err.message);
            });
        }, 60 * 1000);
        if (typeof slaTimer.unref === 'function') {
            slaTimer.unref();
        }
        console.info('[COMPLAINTS] R3 SLA escalation scheduler active (60s sweep)');
    }
}
