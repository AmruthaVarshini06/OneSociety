"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.upsertDemandSchema = void 0;
const zod_1 = require("zod");
exports.upsertDemandSchema = zod_1.z.object({
    quantityWanted: zod_1.z.number().int().min(1).max(1000),
});
