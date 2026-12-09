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
exports.agenda = void 0;
exports.startAgenda = startAgenda;
exports.defineJob = defineJob;
exports.scheduleJob = scheduleJob;
class InfluxScheduler {
    handlers = new Map();
    timers = new Set();
    define(name, handler) {
        this.handlers.set(name, handler);
    }
    every(interval, name, ...args) {
        return this;
    }
    async schedule(when, name, data) {
        const handler = this.handlers.get(name);
        if (!handler) {
            console.warn(`[SCHEDULER] No handler registered for job "${name}"`);
            return;
        }
        const targetTime = typeof when === 'string' ? new Date(when).getTime() : when.getTime();
        const delay = Math.max(0, targetTime - Date.now());
        const timer = setTimeout(async () => {
            this.timers.delete(timer);
            try {
                await handler({ attrs: { data } });
            }
            catch (err) {
                console.error(`[SCHEDULER] Error executing job "${name}":`, err);
            }
        }, delay);
        this.timers.add(timer);
    }
    async stop() {
        for (const timer of this.timers) {
            clearTimeout(timer);
        }
        this.timers.clear();
    }
}
exports.agenda = new InfluxScheduler();
async function startAgenda() {
    try {
        const { registerAllJobs } = await Promise.resolve().then(() => __importStar(require('../shared/jobs/registry')));
        registerAllJobs();
        console.info('[SCHEDULER] Background job scheduler started');
    }
    catch (err) {
        console.warn('[SCHEDULER] Background scheduler notice:', err?.message);
    }
}
function defineJob(name, handler) {
    exports.agenda.define(name, handler);
}
async function scheduleJob(name, when, data) {
    await exports.agenda.schedule(when, name, data);
}
