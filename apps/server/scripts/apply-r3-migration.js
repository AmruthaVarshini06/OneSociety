const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { pool } = require('../src/config/supabase');

async function main() {
  const sqlPath = path.resolve(__dirname, '../migrations/r3_schema.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  console.info('[R3 MIGRATION] Applying r3_schema.sql to Supabase PostgreSQL...');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.info('[R3 MIGRATION] Successfully applied!');

    const check = await client.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN (
          'complaint_provider_requests',
          'complaint_sla_configs',
          'complaint_sla_escalations',
          'complaint_ratings',
          'lending_items',
          'lending_requests',
          'lending_reminders'
        )
      ORDER BY table_name
    `);
    console.info('[R3 MIGRATION] Verified new tables:', check.rows.map((r) => r.table_name));

    const slaCount = await client.query('SELECT COUNT(*)::int AS cnt FROM complaint_sla_configs');
    console.info('[R3 MIGRATION] Default SLA config rows:', slaCount.rows[0].cnt);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[R3 MIGRATION] Failed & rolled back:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
