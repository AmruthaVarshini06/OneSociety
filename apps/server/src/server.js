"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const path_1 = __importDefault(require("path"));
require("dotenv").config({ path: path_1.default.resolve(__dirname, '../../../.env') });
const http_1 = __importDefault(require("http"));
const app_1 = __importDefault(require("./app"));
const supabase_1 = require("./config/supabase");
const socket_1 = require("./config/socket");
const agenda_1 = require("./config/agenda");
const { shutdownRateLimiters } = require("./middleware/rateLimiter");
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const DB_CONNECT_ATTEMPTS = 5;

async function connectToDatabase() {
    for (let attempt = 1; attempt <= DB_CONNECT_ATTEMPTS; attempt++) {
        try {
            await (0, supabase_1.testConnection)();
            return;
        }
        catch (err) {
            if (attempt === DB_CONNECT_ATTEMPTS) {
                throw err;
            }
            const delayMs = Math.min(1000 * (2 ** (attempt - 1)), 8000);
            console.warn(`[SERVER] Supabase connection attempt ${attempt}/${DB_CONNECT_ATTEMPTS} failed: ${err.message}. Retrying in ${delayMs}ms.`);
            await new Promise(resolve => setTimeout(resolve, delayMs));
        }
    }
}
async function bootstrap() {
    try {
        await connectToDatabase();
        const server = http_1.default.createServer(app_1.default);
        (0, socket_1.initSocket)(server);
        server.listen(PORT, '0.0.0.0', () => {
            console.info(`[SERVER] OneSociety Server running on http://localhost:${PORT} (${process.env.NODE_ENV ?? 'development'})`);
            console.info(`[SERVER] Database: Supabase PostgreSQL connected`);
        });
        (0, agenda_1.startAgenda)().catch((err) => {
            console.warn('[SCHEDULER] Background scheduler notice:', err?.message);
        });
        const shutdown = async (signal) => {
            console.info(`[SERVER] ${signal} received — shutting down gracefully`);
            try {
                await agenda_1.agenda.stop();
            }
            catch {
            }
            try {
                shutdownRateLimiters();
            }
            catch {
            }
            server.close(() => {
                console.info('[SERVER] HTTP server closed');
                process.exit(0);
            });
        };
        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('SIGINT', () => shutdown('SIGINT'));
    }
    catch (err) {
        console.error('[SERVER] Fatal startup error:', err);
        process.exit(1);
    }
}
bootstrap();
