// Dev-only migration validator using real PostgreSQL compiled to WASM (PGlite).
// Usage: node database/validate_migrations.mjs
// This validates SQL execution and key constraints without a local Postgres server.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const files = [
  'database/migrations/0001_init.sql',
  'database/migrations/0002_rls_and_functions.sql',
  'database/seed.sql',
];

const db = new PGlite();
try {
  for (const file of files) {
    await db.exec(readFileSync(file, 'utf8'));
    console.log(`OK  ${file}`);
  }
  const shop = await db.query('SELECT name, slug FROM shops');
  const settings = await db.query('SELECT receipt_header, token_max FROM shop_settings');
  const counter = await db.query('SELECT last_token FROM shop_token_counters');
  console.log('Shop:', shop.rows[0]);
  console.log('Settings:', settings.rows[0]);
  console.log('Counter:', counter.rows[0]);

  // Constraint check: unique (shop_id, token_number)
  const uniqueCheck = await db.query(`
    SELECT count(*)::int AS cnt FROM pg_constraint
    WHERE conname = 'orders_shop_id_token_number_key'
  `);
  if (uniqueCheck.rows[0].cnt !== 1) throw new Error('Missing UNIQUE(shop_id, token_number)');

  // RLS check: all eight business tables enabled
  const rlsCheck = await db.query(`
    SELECT count(*)::int AS cnt FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
  `);
  if (rlsCheck.rows[0].cnt < 8) throw new Error('RLS not enabled on all tables');

  // Ephemeral in-memory checks of RLS isolation and atomic token allocation.
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';
  const shopA = (await db.query('SELECT id FROM shops WHERE slug = $1', ['shivaay-laundry'])).rows[0].id;
  const shopB = (await db.query(
    `INSERT INTO shops (name, slug) VALUES ('Other Laundry', 'other-laundry') RETURNING id`
  )).rows[0].id;
  await db.query(`INSERT INTO shop_settings (shop_id) VALUES ($1)`, [shopB]);
  await db.query(`INSERT INTO shop_token_counters (shop_id, last_token) VALUES ($1, 40)`, [shopB]);
  await db.query(`INSERT INTO shop_members (shop_id, user_id) VALUES ($1, $2), ($3, $4)`, [shopA, userA, shopB, userB]);

  await db.exec(`SELECT set_config('request.jwt.claims', '{"sub":"${userA}","role":"authenticated"}', false);`);
  await db.exec(`SET ROLE authenticated;`);

  const visibleShops = await db.query('SELECT id FROM shops');
  if (visibleShops.rows.length !== 1 || visibleShops.rows[0].id !== shopA) {
    throw new Error('RLS isolation failed: user A can see another shop');
  }

  let forbidden = false;
  try {
    await db.query('SELECT allocate_order_token($1::uuid) AS token', [shopB]);
  } catch (err) {
    forbidden = String(err.message).includes('FORBIDDEN');
  }
  if (!forbidden) throw new Error('Token allocation did not reject cross-shop shop_id');

  const t1 = (await db.query('SELECT allocate_order_token($1::uuid) AS token', [shopA])).rows[0].token;
  const t2 = (await db.query('SELECT allocate_order_token($1::uuid) AS token', [shopA])).rows[0].token;
  if (t1 !== 1 || t2 !== 2) throw new Error(`Expected tokens 1,2; got ${t1},${t2}`);

  await db.exec('RESET ROLE;');
  console.log('RLS isolation + cross-shop token guard + sequential allocation PASSED (tokens 1, 2)');
  console.log('Migration validation PASSED');
} finally {
  await db.close();
}
