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
exports.createRequest = createRequest;
exports.listRequests = listRequests;
exports.getMyRequests = getMyRequests;
exports.getRequestById = getRequestById;
exports.dismissRequest = dismissRequest;
exports.cancelRequest = cancelRequest;
exports.updateRequest = updateRequest;
exports.makeOffer = makeOffer;
exports.acceptOffer = acceptOffer;
exports.withdrawOffer = withdrawOffer;
const itemRequestService = __importStar(require("./item-request.service"));
const item_request_schema_1 = require("./item-request.schema");
async function createRequest(req, res) {
    const validated = item_request_schema_1.createItemRequestSchema.parse(req.body);
    const request = await itemRequestService.createRequest(validated, req.user.userId, req.user.societyId);
    res.status(201).json({ success: true, data: request });
}
async function listRequests(req, res) {
    const query = item_request_schema_1.listItemRequestsQuerySchema.parse(req.query);
    const result = await itemRequestService.listRequests(req.user.societyId, req.user.userId, query);
    res.json({ success: true, data: result });
}
async function getMyRequests(req, res) {
    const requests = await itemRequestService.getMyRequests(req.user.userId);
    res.json({ success: true, data: requests });
}
async function getRequestById(req, res) {
    const result = await itemRequestService.getRequestById(req.params.id, req.user.societyId);
    res.json({ success: true, data: result });
}
async function dismissRequest(req, res) {
    await itemRequestService.dismissRequest(req.params.id, req.user.userId, req.user.societyId);
    res.json({ success: true, message: 'Request dismissed' });
}
async function cancelRequest(req, res) {
    await itemRequestService.cancelRequest(req.params.id, req.user.userId, req.user.societyId);
    res.json({ success: true, message: 'Request cancelled' });
}
async function updateRequest(req, res) {
    const updated = await itemRequestService.updateRequest(req.params.id, req.user.userId, req.user.societyId, req.body || {});
    res.json({ success: true, data: updated });
}
async function makeOffer(req, res) {
    const validated = item_request_schema_1.createItemOfferSchema.parse(req.body);
    const offer = await itemRequestService.makeOffer(req.params.id, req.user.userId, req.user.societyId, validated);
    res.status(201).json({ success: true, data: offer });
}
async function acceptOffer(req, res) {
    const result = await itemRequestService.acceptOffer(req.params.id, req.params.offerId, req.user.userId, req.user.societyId);
    res.json({ success: true, data: result });
}
async function withdrawOffer(req, res) {
    await itemRequestService.withdrawOffer(req.params.offerId, req.user.userId);
    res.json({ success: true, message: 'Offer withdrawn' });
}
