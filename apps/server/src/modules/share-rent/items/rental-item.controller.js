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
exports.getCatalog = getCatalog;
exports.verifyPrice = verifyPrice;
exports.createItem = createItem;
exports.listItems = listItems;
exports.getMyItems = getMyItems;
exports.getItemById = getItemById;
exports.updateItem = updateItem;
exports.toggleAvailability = toggleAvailability;
exports.deleteItem = deleteItem;
exports.escalateItem = escalateItem;
exports.listPendingReviews = listPendingReviews;
exports.presidentReviewItem = presidentReviewItem;
const rentalItemService = __importStar(require("./rental-item.service"));
const rental_item_schema_1 = require("./rental-item.schema");
async function getCatalog(req, res) {
    const societyId = req.user.societyId;
    const catalog = await rentalItemService.getCatalogWithCounts(societyId);
    res.json({ success: true, data: catalog });
}
async function verifyPrice(req, res) {
    const validated = rental_item_schema_1.verifyPriceSchema.parse(req.body);
    const result = await rentalItemService.verifyPrice(validated);
    res.json({ success: true, data: result });
}
async function createItem(req, res) {
    const validated = rental_item_schema_1.createRentalItemSchema.parse(req.body);
    const item = await rentalItemService.createItem(validated, req.user.userId, req.user.societyId);
    res.status(201).json({ success: true, data: item });
}
async function listItems(req, res) {
    const query = rental_item_schema_1.listRentalItemsQuerySchema.parse(req.query);
    const result = await rentalItemService.listItems(req.user.societyId, query);
    res.json({ success: true, data: result });
}
async function getMyItems(req, res) {
    const items = await rentalItemService.getMyItems(req.user.userId);
    res.json({ success: true, data: items });
}
async function getItemById(req, res) {
    const item = await rentalItemService.getItemById(req.params.id, req.user.societyId);
    if (!item) {
        res.status(404).json({ success: false, message: 'Item not found' });
        return;
    }
    res.json({ success: true, data: item });
}
async function updateItem(req, res) {
    const validated = rental_item_schema_1.updateRentalItemSchema.parse(req.body);
    const item = await rentalItemService.updateItem(req.params.id, req.user.userId, validated);
    res.json({ success: true, data: item });
}
async function toggleAvailability(req, res) {
    const isAvailable = typeof req.body.isAvailable === 'boolean' ? req.body.isAvailable : undefined;
    const item = await rentalItemService.toggleAvailability(req.params.id, req.user.userId, isAvailable);
    res.json({ success: true, data: item });
}
async function deleteItem(req, res) {
    await rentalItemService.deleteItem(req.params.id, req.user.userId);
    res.json({ success: true, message: 'Item deleted successfully' });
}
async function escalateItem(req, res) {
    const reason = (req.body.reason || 'Price dispute with AI recommendation').trim();
    const item = await rentalItemService.escalateToPresident(req.params.id, req.user.userId, reason);
    res.json({ success: true, data: item });
}
async function listPendingReviews(req, res) {
    const items = await rentalItemService.listPendingReviews(req.user.societyId);
    res.json({ success: true, data: items });
}
async function presidentReviewItem(req, res) {
    const { decision, reason } = rental_item_schema_1.presidentReviewSchema.parse(req.body);
    const item = await rentalItemService.presidentReviewItem(req.params.id, req.user.userId, req.user.societyId, decision, reason);
    res.json({ success: true, data: item });
}
