"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const auth_service_1 = require("../src/shared/auth/auth.service");
const supabase_1 = require("../src/config/supabase");
async function testLogins() {
    console.info('[SUPABASE LOGIN TEST] Testing user logins directly against Supabase database...');
    const accounts = [
        { u: 'suresh.kumar', p: 'Demo@1234', role: 'resident' },
        { u: 'ramesh.naidu', p: 'Demo@1234', role: 'president' },
        { u: 'guard.gate1', p: 'Guard@1234', role: 'guard' },
        { u: 'sunita_maid', p: 'Provider#123', role: 'provider_external' },
    ];
    for (const acc of accounts) {
        const account = await (0, supabase_1.query)('SELECT society_id FROM users WHERE LOWER(username) = LOWER($1)', [acc.u]);
        const societyId = account.rows[0]?.society_id;
        if (!societyId) {
            throw new Error(`Demo account ${acc.u} has no registered society`);
        }
        const res = await (0, auth_service_1.login)(acc.u, acc.p, societyId);
        console.info(`✓ Successfully logged in as ${acc.u} (${res.role}). JWT token generated: ${res.accessToken.slice(0, 25)}...`);
    }
    console.info('[SUPABASE LOGIN TEST] All test accounts successfully authenticated against Supabase!');
    process.exit(0);
}
testLogins().catch((err) => {
    console.error('[SUPABASE LOGIN TEST] Failed:', err);
    process.exit(1);
});
