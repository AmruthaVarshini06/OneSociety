"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const auth_1 = require("../../middleware/auth");
const upload_service_1 = require("./upload.service");
const { uploadLimiter } = require("../../middleware/rateLimiter");

const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
});

const router = (0, express_1.Router)();
router.use(auth_1.authenticate);

router.post('/', uploadLimiter, upload.single('file'), async (req, res) => {
    try {
        const rawFolder = String(req.body?.folder || req.query?.folder || 'visitors').trim();
        if (!/^[a-zA-Z0-9_-]{1,40}$/.test(rawFolder)) {
            res.status(422).json({
                message: 'Validation error',
                error: 'Invalid upload folder name.',
                errors: [{ field: 'folder', path: 'folder', message: 'Invalid upload folder name.' }],
            });
            return;
        }
        const folder = rawFolder;
        if (req.file && req.file.buffer) {
            const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
            if (!allowed.includes(String(req.file.mimetype || '').toLowerCase())) {
                res.status(422).json({
                    message: 'Validation error',
                    error: 'Only JPEG, PNG, and WebP images are supported.',
                    errors: [{ field: 'file', path: 'file', message: 'Only JPEG, PNG, and WebP images are supported.' }],
                });
                return;
            }
            const stored = await (0, upload_service_1.uploadFile)(req.file.buffer, {
                folder,
                mimeType: req.file.mimetype,
            });
            res.status(201).json(stored);
            return;
        }
        const imageData = req.body?.imageBase64 || req.body?.dataUrl || req.body?.photo;
        if (!imageData) {
            res.status(422).json({
                message: 'Validation error',
                error: 'Image file or dataUrl is required.',
                errors: [{ field: 'file', path: 'file', message: 'Image file or dataUrl is required.' }],
            });
            return;
        }
        const stored = await (0, upload_service_1.saveDataUrlImage)(imageData, { folder });
        res.status(201).json(stored);
    }
    catch (err) {
        res.status(err.statusCode || 422).json({ error: err.message || 'Image upload failed.' });
    }
});

router.get('/:id/signed-url', async (req, res) => {
    try {
        const url = await (0, upload_service_1.getSignedUrl)(req.params.id);
        if (!url) {
            res.status(404).json({ error: 'Upload not found.' });
            return;
        }
        res.json({ url });
    }
    catch (err) {
        res.status(400).json({ error: err.message || 'Failed to generate signed URL.' });
    }
});

exports.default = router;
