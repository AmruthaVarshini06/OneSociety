"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectDB = connectDB;
exports.disconnectDB = disconnectDB;
const supabase_1 = require("./supabase");
async function connectDB() {
    await (0, supabase_1.testConnection)();
}
async function disconnectDB() {
}
