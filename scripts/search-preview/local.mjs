import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';

import { meiliOrigin, meiliPort, mentionsIndex, statePath, tablesIndex } from './config.mjs';
import { readTables, syncTables } from './corpus.mjs';
import { initializeIndexes } from './indexes.mjs';
import { createMeiliClient } from './meili.mjs';

const { argv, env, stdout } = process;
if (!Number.isSafeInteger(meiliPort) || meiliPort < 1024 || meiliPort > 65_535 || [8107, 8108].includes(meiliPort)) {
  throw new Error('Choose separate preview ports outside Typesense ports 8107 and 8108.');
}
const binary = env.KORENI_PREVIEW_MEILI_BIN || path.join(statePath, 'meilisearch');
if (binary.includes('/') && !existsSync(binary)) {
  throw new Error('Set KORENI_PREVIEW_MEILI_BIN to a Meilisearch executable. See scripts/search-preview/README.md.');
}
const rebuild = argv.includes('--rebuild');
await mkdir(statePath, { recursive: true, mode: 0o700 });

async function privateKey(filename, generate) {
  const keyPath = path.join(statePath, filename);
  try {
    const text = await readFile(keyPath, 'utf8');
    return text.trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const key = await generate();
    await writeFile(keyPath, key + '\n', { flag: 'wx', mode: 0o600 });
    return key;
  }
}

const master = await privateKey('master-key', () => randomBytes(32).toString('hex'));
const request = createMeiliClient(meiliOrigin, master);
let fatalError;
const engine = spawn(binary, [], {
  stdio: 'inherit',
  env: {
    ...env,
    MEILI_ENV: 'production',
    MEILI_HTTP_ADDR: '127.0.0.1:' + meiliPort,
    MEILI_DB_PATH: path.join(statePath, 'index'),
    MEILI_MASTER_KEY: master,
    MEILI_NO_ANALYTICS: 'true',
    MEILI_MAX_INDEXING_MEMORY: env.KORENI_PREVIEW_INDEX_MEMORY || '512MiB',
    MEILI_MAX_INDEXING_THREADS: env.KORENI_PREVIEW_INDEX_THREADS || '2',
  },
});
engine.on('error', (error) => { fatalError = error; });
engine.on('exit', (code) => {
  fatalError = new Error('Meilisearch exited with code ' + code);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    engine.kill(signal);
  });
}

try {
  for (let attempt = 0; ; attempt += 1) {
    if (fatalError) throw fatalError;
    try {
      await request('/version', { timeout: 1000 });
      break;
    } catch (error) {
      if (attempt === 60 || [401, 403].includes(error.status)) throw error;
      await delay(250);
    }
  }
  await initializeIndexes(request);
  await privateKey('structured-search-key', async () => {
    const { key } = await request('/keys', {
      method: 'POST',
      body: { name: 'Koreni structured search', actions: ['search'], indexes: [mentionsIndex, tablesIndex], expiresAt: null },
    });
    return key;
  });
  const tables = await readTables();
  const summary = await syncTables(request, tables, (count) => stdout.write('Indexed ' + count + ' records.\n'), rebuild);
  stdout.write('Structured index ready. ' + JSON.stringify(summary) + '\n');
} catch (error) {
  engine.kill();
  throw error;
}
