"use strict";
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { query, pool } = require('../src/config/supabase');

async function main() {
    const sqlPath = path.resolve(__dirname, '../migrations/rental_expiry_reminders.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    await query(sql);
    console.log('✅ Applied rental_expiry_reminders.sql successfully');
    const cols = await query(
        "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'rental_bookings' AND column_name IN ('rental_duration_minutes','reminder_rule','reminder_scheduled_at','reminder_status','reminder_sent_at','overdue_notified_at','actual_end_at','extensions')"
    );
    console.table(cols.rows);
    const tbl = await query("SELECT to_regclass('public.rental_reminders') AS rental_reminders_table");
    console.log('rental_reminders table:', tbl.rows[0].rental_reminders_table);
    await pool.end();
}

main().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
});
