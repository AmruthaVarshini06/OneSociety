"use strict";

const workerRouting = require('../services/worker-routing.service');

async function getWorkerDashboardHandler(req, res) {
    const data = await workerRouting.getWorkerDashboard(req.user.userId, req.user.role, req.user.societyId);
    res.json(data);
}

async function acceptRequestHandler(req, res) {
    try {
        const result = await workerRouting.acceptComplaintRequest(
            req.params.clusterId,
            req.user.userId,
            req.user.role,
            req.user.societyId
        );
        res.json(result);
    } catch (err) {
        res.status(err.statusCode || 400).json({
            error: err.message,
            alreadyAssigned: Boolean(err.alreadyAssigned),
        });
    }
}

async function rejectRequestHandler(req, res) {
    try {
        const result = await workerRouting.rejectComplaintRequest(
            req.params.clusterId,
            req.user.userId,
            req.user.role,
            req.user.societyId,
            req.body?.reason
        );
        res.json(result);
    } catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message });
    }
}

module.exports = {
    getWorkerDashboardHandler,
    acceptRequestHandler,
    rejectRequestHandler,
};
