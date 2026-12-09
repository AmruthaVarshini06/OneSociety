"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../middleware/auth");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.post('/', (_req, res) => res.status(501).json({ message: 'Not implemented yet — P4' }));
router.get('/:id/signed-url', (_req, res) => res.status(501).json({ message: 'Not implemented yet — P4' }));
exports.default = router;
