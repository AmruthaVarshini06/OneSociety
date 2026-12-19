"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadFile = uploadFile;
exports.saveDataUrlImage = saveDataUrlImage;
exports.getSignedUrl = getSignedUrl;

const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const cloudinary_1 = require("../../config/cloudinary");

const PROOFS_ROOT = path_1.default.resolve(__dirname, '../../../public/proofs');
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_EXT = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

function isCloudinaryConfigured() {
    return Boolean(
        process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET
    );
}

function sanitizeFolder(folder) {
    const clean = String(folder || 'visitors').replace(/[^a-zA-Z0-9_-]/g, '');
    return clean || 'visitors';
}

async function uploadFile(buffer, opts = {}) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        const err = new Error('Image buffer is required');
        err.statusCode = 400;
        throw err;
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
        const err = new Error('Image size exceeds 8MB limit');
        err.statusCode = 400;
        throw err;
    }
    const folder = sanitizeFolder(opts.folder || 'visitors');
    const mimeType = String(opts.mimeType || 'image/jpeg').toLowerCase();
    const ext = ALLOWED_MIME_EXT[mimeType] || 'jpg';

    if (isCloudinaryConfigured()) {
        const res = await (0, cloudinary_1.uploadToCloudinary)(buffer, {
            folder: `onesociety/${folder}`,
            resourceType: 'image',
            publicId: opts.publicId,
            overwrite: Boolean(opts.overwrite),
            tags: opts.tags,
        });
        return {
            url: res.url,
            publicId: res.publicId,
            storage: 'cloudinary',
        };
    }

    const targetDir = path_1.default.join(PROOFS_ROOT, folder);
    await fs_1.default.promises.mkdir(targetDir, { recursive: true });
    const filename = `${Date.now()}-${crypto_1.default.randomBytes(6).toString('hex')}.${ext}`;
    const filePath = path_1.default.join(targetDir, filename);
    await fs_1.default.promises.writeFile(filePath, buffer);
    return {
        url: `/proofs/${folder}/${filename}`,
        publicId: `${folder}/${filename}`,
        storage: 'local',
    };
}

async function saveDataUrlImage(input, opts = {}) {
    if (!input || typeof input !== 'string') {
        const err = new Error('Visitor photograph is required');
        err.statusCode = 400;
        throw err;
    }
    const trimmed = input.trim();
    if (trimmed.startsWith('/proofs/') || /^https?:\/\//i.test(trimmed)) {
        return {
            url: trimmed,
            publicId: trimmed,
            storage: 'reference',
        };
    }
    const match = trimmed.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i);
    if (!match) {
        const err = new Error('Invalid image format. Please capture a valid JPEG, PNG, or WebP photograph.');
        err.statusCode = 400;
        throw err;
    }
    const mimeType = match[1].toLowerCase();
    const base64Data = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(base64Data, 'base64');
    return uploadFile(buffer, { ...opts, mimeType });
}

async function getSignedUrl(uploadId) {
    if (!uploadId)
        return null;
    if (String(uploadId).startsWith('/proofs/') || /^https?:\/\//i.test(String(uploadId))) {
        return String(uploadId);
    }
    if (isCloudinaryConfigured()) {
        return (0, cloudinary_1.getSignedUrl)(String(uploadId), 3600);
    }
    return `/proofs/${String(uploadId).replace(/^\/+/, '')}`;
}
