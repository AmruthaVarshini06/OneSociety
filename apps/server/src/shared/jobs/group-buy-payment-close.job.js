"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.groupBuyPaymentCloseJob = groupBuyPaymentCloseJob;
const commitment_service_1 = require("../../modules/group-buying/commitment/commitment.service");
async function groupBuyPaymentCloseJob(job) {
    const { groupOrderId, societyId } = job.attrs.data;
    if (!groupOrderId || !societyId) {
        console.error('[JOB] group-buy-payment-close: missing groupOrderId or societyId');
        return;
    }
    console.info(`[JOB] group-buy-payment-close: closing payment window for order ${groupOrderId}`);
    await (0, commitment_service_1.closePaymentWindow)(groupOrderId, societyId);
}
