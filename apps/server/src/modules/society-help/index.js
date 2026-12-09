"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const gate_router_1 = __importDefault(require("./routes/gate.router"));
const maintenance_router_1 = __importDefault(require("./routes/maintenance.router"));
const events_router_1 = __importDefault(require("./routes/events.router"));
const emergency_router_1 = __importDefault(require("./routes/emergency.router"));
const router = (0, express_1.Router)();
router.use('/gate', gate_router_1.default);
router.use('/maintenance', maintenance_router_1.default);
router.use('/events', events_router_1.default);
router.use('/emergency', emergency_router_1.default);
exports.default = router;
