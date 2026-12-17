"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGroupOrder = createGroupOrder;
exports.suggestGroupOrder = suggestGroupOrder;
exports.listSuggestions = listSuggestions;
exports.dismissSuggestion = dismissSuggestion;
exports.listGroupOrders = listGroupOrders;
exports.getGroupOrder = getGroupOrder;
exports.cancelGroupOrder = cancelGroupOrder;
exports.getDemandSummary = getDemandSummary;
const group_order_schema_1 = require("./group-order.schema");
const svc = __importStar(require("./group-order.service"));
async function createGroupOrder(req, res) {
    const data = group_order_schema_1.createGroupOrderSchema.parse(req.body);
    const order = await svc.createGroupOrder(data, req.user.userId, req.user.societyId);
    res.status(201).json({ message: 'Group order created', order });
}
async function suggestGroupOrder(req, res) {
    const productName = String(req.body?.productName || '').trim();
    const productCategory = String(req.body?.productCategory || 'GROCERY').trim();
    const note = String(req.body?.note || '').trim();
    if (productName.length < 2) {
        res.status(400).json({ message: 'Product name must be at least 2 characters' });
        return;
    }
    const result = await svc.suggestGroupOrder({ productName, productCategory, note }, req.user.userId, req.user.societyId);
    res.status(201).json(result);
}
async function listSuggestions(req, res) {
    const suggestions = await svc.listSuggestions(req.user.userId, req.user.societyId);
    res.json({ suggestions });
}
async function dismissSuggestion(req, res) {
    const result = await svc.dismissSuggestion(req.params.id, req.user.userId, req.user.societyId);
    res.json(result);
}
async function listGroupOrders(req, res) {
    const query = group_order_schema_1.listGroupOrdersQuerySchema.parse(req.query);
    const { orders, total } = await svc.listGroupOrders(req.user.societyId, query, req.user.userId);
    res.json({ orders, total, page: query.page, limit: query.limit });
}
async function getGroupOrder(req, res) {
    const order = await svc.getGroupOrderById(req.params.id, req.user.societyId);
    res.json({ order });
}
async function cancelGroupOrder(req, res) {
    const data = group_order_schema_1.cancelGroupOrderSchema.parse(req.body);
    const order = await svc.cancelGroupOrder(req.params.id, req.user.userId, req.user.societyId, data);
    res.json({ message: 'Group order cancelled', order });
}
async function getDemandSummary(req, res) {
    const { items, total } = await svc.getDemandSummary(req.params.id, req.user.societyId);
    res.json({ items, total });
}
