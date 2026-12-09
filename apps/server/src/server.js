"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const http_1 = __importDefault(require("http"));
const app_1 = __importDefault(require("./app"));
const supabase_1 = require("./config/supabase");
const socket_1 = require("./config/socket");
const agenda_1 = require("./config/agenda");
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
async function bootstrap() {
    try {
        await (0, supabase_1.testConnection)();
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
