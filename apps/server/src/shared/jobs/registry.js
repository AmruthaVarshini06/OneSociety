"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerAllJobs = registerAllJobs;
const agenda_1 = require("../../config/agenda");
const example_job_1 = require("./example.job");
const group_buy_demand_close_job_1 = require("./group-buy-demand-close.job");
const group_buy_payment_close_job_1 = require("./group-buy-payment-close.job");
const service_hub_jobs_1 = require("../../modules/service-hub/scheduler/service-hub-jobs");
const complaints_jobs_1 = require("../../modules/complaints/scheduler/complaints-jobs");
const society_help_jobs_1 = require("../../modules/society-help/scheduler/society-help-jobs");
const lending_jobs_1 = require("../../modules/share-rent/lending/lending-jobs");
const rental_reminder_jobs_1 = require("../../modules/share-rent/bookings/rental-reminder-jobs");
function registerAllJobs() {
    agenda_1.agenda.define('welcome-notification', example_job_1.exampleJob);
    agenda_1.agenda.define('group-buy-demand-close', group_buy_demand_close_job_1.groupBuyDemandCloseJob);
    agenda_1.agenda.define('group-buy-payment-close', group_buy_payment_close_job_1.groupBuyPaymentCloseJob);
    (0, service_hub_jobs_1.registerServiceHubJobs)();
    (0, complaints_jobs_1.registerComplaintsJobs)();
    (0, society_help_jobs_1.registerSocietyHelpJobs)();
    (0, lending_jobs_1.registerLendingJobs)();
    (0, rental_reminder_jobs_1.registerRentalReminderJobs)();
}
