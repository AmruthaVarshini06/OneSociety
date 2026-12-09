"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRatingSchema = void 0;
const zod_1 = require("zod");
exports.createRatingSchema = zod_1.z.object({
    stars: zod_1.z.number().int().min(1).max(5),
    itemConditionStars: zod_1.z.number().int().min(1).max(5).optional(),
    valueForMoneyStars: zod_1.z.number().int().min(1).max(5).optional(),
    comment: zod_1.z.string().max(1000).optional(),
});
