"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.exampleJob = exampleJob;
async function exampleJob(job) {
    const { userId } = job.attrs.data;
    console.info(`[JOB] welcome-notification executing for userId=${userId}`);
}
