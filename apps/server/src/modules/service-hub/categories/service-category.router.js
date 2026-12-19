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
const express_1 = require("express");
const auth_1 = require("../../../middleware/auth");
const svc = __importStar(require("./service-category.service"));
const { writeApiLimiter } = require("../../../middleware/rateLimiter");
const { validateBody } = require("../../../middleware/validate");
const { createCategorySchema } = require("../schemas/service-hub.schema");
const router = (0, express_1.Router)();
router.get('/', async (req, res) => {
    const cats = await svc.listCategories();
    res.json(cats);
});
router.get('/:slug', async (req, res) => {
    const cat = await svc.getCategoryBySlug(req.params.slug);
    if (!cat)
        return res.status(404).json({ message: 'Category not found' });
    res.json(cat);
});
router.post('/', auth_1.authenticate, writeApiLimiter, validateBody(createCategorySchema), async (req, res) => {
    if (req.user?.role !== 'president')
        return res.status(403).json({ message: 'President only' });
    const cat = await svc.createCategory(req.body);
    res.status(201).json(cat);
});
router.post('/:id/options', auth_1.authenticate, writeApiLimiter, async (req, res) => {
    if (req.user?.role !== 'president')
        return res.status(403).json({ message: 'President only' });
    const cat = await svc.addOptionToCategory(req.params.id, req.body);
    res.json(cat);
});
exports.default = router;
