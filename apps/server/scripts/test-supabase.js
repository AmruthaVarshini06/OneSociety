"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const supabase_1 = require("../src/config/supabase");
async function test() {
    console.info('[SUPABASE] Testing Supabase Client and PostgreSQL queries...');
    const sqlRes = await (0, supabase_1.query)('SELECT count(*) FROM societies');
    console.info('[SUPABASE] PostgreSQL Pool query success. Society count:', sqlRes.rows[0].count);
    const { data, error, count } = await supabase_1.supabase.from('societies').select('*', { count: 'exact' });
    if (error) {
        console.error('[SUPABASE] Supabase JS Client error:', error);
        process.exit(1);
    }
    console.info('[SUPABASE] Supabase JS Client query success! Count:', count);
    console.info('[SUPABASE] Connection test 100% successful!');
    process.exit(0);
}
test();
