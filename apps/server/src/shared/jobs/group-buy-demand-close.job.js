"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.groupBuyDemandCloseJob = groupBuyDemandCloseJob;
const group_order_service_1 = require("../../modules/group-buying/group-order/group-order.service");
async function groupBuyDemandCloseJob(job) {
    const { groupOrderId } = job.attrs.data;
    if (!groupOrderId) {
        console.error('[JOB] group-buy-demand-close: missing groupOrderId');
        return;
    }
    console.info(`[JOB] group-buy-demand-close: closing demand for order ${groupOrderId}`);
    await (0, group_order_service_1.closeDemandWindow)(groupOrderId);
}
