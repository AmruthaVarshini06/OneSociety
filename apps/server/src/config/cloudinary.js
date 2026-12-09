"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cloudinary = void 0;
exports.uploadToCloudinary = uploadToCloudinary;
exports.getSignedUrl = getSignedUrl;
const cloudinary_1 = require("cloudinary");
Object.defineProperty(exports, "cloudinary", { enumerable: true, get: function () { return cloudinary_1.v2; } });
cloudinary_1.v2.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
});
async function uploadToCloudinary(buffer, options = {}) {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary_1.v2.uploader.upload_stream({
            folder: options.folder ?? 'onesociety',
            resource_type: options.resourceType ?? 'auto',
            public_id: options.publicId,
            overwrite: options.overwrite ?? false,
            tags: options.tags,
        }, (error, result) => {
            if (error || !result) {
                return reject(error ?? new Error('Cloudinary upload failed'));
            }
            resolve({
                url: result.secure_url,
                publicId: result.public_id,
                resourceType: result.resource_type,
            });
        });
        uploadStream.end(buffer);
    });
}
function getSignedUrl(publicId, expiresInSeconds) {
    const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
    return cloudinary_1.v2.url(publicId, {
        sign_url: true,
        expires_at: expiresAt,
        secure: true,
    });
}
