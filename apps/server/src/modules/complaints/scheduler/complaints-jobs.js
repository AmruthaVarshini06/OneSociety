"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerComplaintsJobs = registerComplaintsJobs;
const agenda_1 = require("../../../config/agenda");
function registerComplaintsJobs() {
    agenda_1.agenda.define('complaints-priority-recalc', async () => { });
    agenda_1.agenda.define('complaints-target-sla-reminders', async () => { });
    agenda_1.agenda.define('complaints-work-overdue-reminders', async () => { });
    agenda_1.agenda.define('complaints-auto-close', async () => { });
}
