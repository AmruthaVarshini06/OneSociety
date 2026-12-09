"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const supplier_router_1 = __importDefault(require("./supplier/supplier.router"));
const group_order_router_1 = __importDefault(require("./group-order/group-order.router"));
const router = (0, express_1.Router)();
router.use('/suppliers', supplier_router_1.default);
router.use('/orders', group_order_router_1.default);
exports.default = router;
