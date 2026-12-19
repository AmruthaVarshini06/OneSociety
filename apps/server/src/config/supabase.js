"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pool = exports.supabase = void 0;
exports.query = query;
exports.getClient = getClient;
exports.testConnection = testConnection;
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
dotenv_1.default.config();
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../.env') });
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../../../.env') });
const supabase_js_1 = require("@supabase/supabase-js");
const pg_1 = require("pg");
function requireEnv(name) {
    const value = process.env[name];
    if (!value) {
        throw new Error(`${name} environment variable is required`);
    }
    return value;
}
const supabaseUrl = requireEnv('SUPABASE_URL');
const supabaseKey = requireEnv('SUPABASE_KEY');
const databaseUrl = requireEnv('DATABASE_URL');
exports.supabase = (0, supabase_js_1.createClient)(supabaseUrl, supabaseKey);
exports.pool = new pg_1.Pool({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
});
async function query(text, params) {
    return exports.pool.query(text, params);
}
async function getClient() {
    return exports.pool.connect();
}
async function testConnection() {
    const res = await query('SELECT NOW() as current_time');
    console.info(`[SUPABASE] PostgreSQL connected. Server time: ${res.rows[0].current_time}`);
}
