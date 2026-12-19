"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const complaint_router_1 = __importDefault(require("./routes/complaint.router"));
const president_router_1 = __importDefault(require("./routes/president.router"));
const vendor_router_1 = __importDefault(require("./routes/vendor.router"));
const worker_router_1 = __importDefault(require("./routes/worker.router"));
const router = (0, express_1.Router)();
router.use('/worker', worker_router_1.default);
router.use('/', complaint_router_1.default);
router.use('/admin', president_router_1.default);
router.use('/vendors', vendor_router_1.default);
exports.default = router;
