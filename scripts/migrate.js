import { loadServerEnv } from '../server/env.js';
import { closePool, runMigrations, seedMissingData, validateDbEnv } from '../server/db.js';
import { ensureSuperAdmin } from '../server/lib/auth.js';

loadServerEnv();

async function main() {
  validateDbEnv();
  const { applied, skipped } = await runMigrations();
  await seedMissingData();
  if ((process.env.ADMIN_EMAIL || '').trim() && (process.env.ADMIN_PASSWORD || '').trim()) {
    await ensureSuperAdmin();
  }
  console.log('[db:migrate] Complete:', { applied, skipped });
  await closePool();
}

main().catch(async (err) => {
  console.error('[db:migrate] Failed:', err?.message || String(err));
  await closePool();
  process.exit(1);
});
