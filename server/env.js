import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Loads key=value pairs from project root .env into process.env.
 * Re-reads .env if LLM_API_KEY is still empty so users can paste their key
 * without needing to restart the dev server.
 */
export function loadServerEnv(rootDir = DEFAULT_ROOT) {
  for (const filename of ['.env', '.env.local']) {
    const envPath = path.join(rootDir, filename);
    if (!fs.existsSync(envPath)) continue;

    const raw = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;

      // Support optional `export KEY=VALUE` syntax
      const cleanLine = line.startsWith('export ') ? line.slice(7).trim() : line;
      const eqIndex = cleanLine.indexOf('=');
      if (eqIndex <= 0) continue;

      const key = cleanLine.slice(0, eqIndex).trim();
      let value = cleanLine.slice(eqIndex + 1).trim();

      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      if (!(key in process.env) || process.env[key] === '') {
        process.env[key] = value;
      }
    }
  }
}
