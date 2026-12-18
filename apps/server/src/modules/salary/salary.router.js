"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../middleware/auth");
const salary_controller_1 = require("./salary.controller");

const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.post('/watchman', salary_controller_1.recordWatchmanSalaryHandler);
router.get('/guard', salary_controller_1.getGuardSalaryRecordsHandler);
router.get('/guards', salary_controller_1.getSocietyGuardsHandler);
exports.default = router;
