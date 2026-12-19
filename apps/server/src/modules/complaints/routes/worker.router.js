"use strict";

const { Router } = require('express');
const { authenticate } = require('../../../middleware/auth');
const { requireRole } = require('../../../middleware/requireRole');
const { WORKER_ROLES } = require('../../../shared/auth/roles');
const workerController = require('../controllers/worker.controller');
const { writeApiLimiter } = require('../../../middleware/rateLimiter');
const { z, uuidSchema, validateParams, validateBody } = require('../../../middleware/validate');

const clusterIdParamSchema = z.object({ clusterId: uuidSchema });
const rejectRequestSchema = z.object({
    reason: z.string().trim().max(500, 'Reason must be at most 500 characters').optional(),
});

const router = Router();
router.use(authenticate);
router.use(requireRole(...WORKER_ROLES, 'guard'));

router.get('/dashboard', workerController.getWorkerDashboardHandler);
router.post('/requests/:clusterId/accept', writeApiLimiter, validateParams(clusterIdParamSchema), workerController.acceptRequestHandler);
router.post('/requests/:clusterId/reject', writeApiLimiter, validateParams(clusterIdParamSchema), validateBody(rejectRequestSchema), workerController.rejectRequestHandler);

module.exports = router;
