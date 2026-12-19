"use strict";

const { Router } = require('express');
const { authenticate } = require('../../../middleware/auth');
const { requireRole } = require('../../../middleware/requireRole');
const { WORKER_ROLES } = require('../../../shared/auth/roles');
const workerController = require('../controllers/worker.controller');

const router = Router();
router.use(authenticate);
router.use(requireRole(...WORKER_ROLES, 'guard'));

router.get('/dashboard', workerController.getWorkerDashboardHandler);
router.post('/requests/:clusterId/accept', workerController.acceptRequestHandler);
router.post('/requests/:clusterId/reject', workerController.rejectRequestHandler);

module.exports = router;
