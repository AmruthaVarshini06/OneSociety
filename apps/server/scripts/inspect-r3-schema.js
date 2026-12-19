require('dotenv').config({ path: require('path').resolve(__dirname, '../../../.env') });
const { pool } = require('../src/config/supabase');

(async () => {
  const tables = await pool.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name"
  );
  console.log('TABLES:', tables.rows.map((r) => r.table_name));

  for (const t of [
    'societies',
    'blocks',
    'flats',
    'users',
    'service_providers',
    'vendors',
    'issue_clusters',
    'complaints',
    'notifications',
    'rental_items',
    'rental_bookings',
  ]) {
    const cols = await pool.query(
      `SELECT column_name, data_type, is_nullable, column_default
       FROM information_schema.columns
       WHERE table_schema='public' AND table_name=$1
       ORDER BY ordinal_position`,
      [t]
    );
    console.log(`\n--- ${t} (${cols.rows.length} cols) ---`);
    cols.rows.forEach((c) =>
      console.log(`  ${c.column_name}: ${c.data_type} (null=${c.is_nullable})`)
    );
  }

  const users = await pool.query('SELECT id, username, role, society_id, is_active FROM users ORDER BY role, username');
  console.log('\nUSERS COUNT:', users.rows.length);
  users.rows.forEach((u) => console.log(`  ${u.role} | ${u.username} | active=${u.is_active}`));

  const socs = await pool.query('SELECT id, name FROM societies');
  console.log('\nSOCIETIES:', socs.rows);

  const ic = await pool.query('SELECT id, title, category, status, priority, assigned_vendor_id FROM issue_clusters LIMIT 10');
  console.log('\nISSUE_CLUSTERS:', ic.rows);

  await pool.end();
})().catch((e) => {
  console.error('ERR:', e.message);
  process.exit(1);
});
