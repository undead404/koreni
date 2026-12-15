import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';

import concurrently from 'concurrently';

import { meiliOrigin, meiliPort, mentionsIndex, statePath, tablesIndex } from './search-preview/config.mjs';
import { readTables, syncTables } from './search-preview/corpus.mjs';
import { initializeIndexes } from './search-preview/indexes.mjs';
import { createMeiliClient } from './search-preview/meili.mjs';
import { outputFolder, root } from './transform-mentions/source.mjs';

const { argv, env, stdout } = process;
const shouldStartApp = !argv.includes('--meilisearch-only');

function findBinary() {
  if (env.KORENI_PREVIEW_MEILI_BIN) return env.KORENI_PREVIEW_MEILI_BIN;
  const localBinary = path.join(statePath, 'meilisearch');
  if (existsSync(localBinary)) return localBinary;
  if (spawnSync('meilisearch', ['--version'], { stdio: 'ignore' }).status === 0) return 'meilisearch';
}

function startApp(searchKey) {
  const site = env.NEXT_PUBLIC_SITE || 'http://localhost:3001';
  const api = env.NEXT_PUBLIC_API_SITE || `http://localhost:${env.PORT || 4000}`;
  return concurrently([
    { name: 'frontend', command: 'yarn dev', env: searchKey ? { NEXT_PUBLIC_SITE: site, NEXT_PUBLIC_API_SITE: api } : {} },
    { name: 'server', command: 'yarn dev:server', env: searchKey ? {
      NEXT_PUBLIC_SITE: site,
      STRUCTURED_SEARCH_PORT: String(meiliPort),
      STRUCTURED_SEARCH_READ_KEY: searchKey,
    } : {} },
  ], {
    cwd: root,
    prefix: '[{name}]',
    prefixColors: 'auto',
    killOthersOn: ['failure', 'success'],
    successCondition: 'first',
  });
}

async function waitForApp(app, stop) {
  try {
    await app.result;
  } catch {
    process.exitCode = 1;
  } finally {
    stop?.();
  }
}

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

async function prepareCorpus(signal) {
  if (existsSync(path.join(outputFolder, 'manifest.json'))) return;
  const clusters = await mkdtemp(path.join(await realpath(statePath), 'clusters-'));
  try {
    for (const script of ['generate-clusters.mjs', 'transform.mjs']) {
      const child = spawn(process.execPath, [path.join(root, 'scripts/transform-mentions', script)], {
        cwd: root,
        env: { ...env, KORENI_STRUCTURED_CLUSTERS: clusters },
        signal,
        stdio: 'inherit',
      });
      const [code] = await once(child, 'exit');
      if (code !== 0) throw new Error(`${script} exited with code ${code}`);
    }
  } finally {
    await rm(clusters, { recursive: true, force: true });
  }
}

async function runPreview(binary) {
  if (!Number.isSafeInteger(meiliPort) || meiliPort < 1024 || meiliPort > 65_535 || [8107, 8108].includes(meiliPort)) {
    throw new Error('Choose a Meilisearch port outside Typesense ports 8107 and 8108.');
  }
  await mkdir(statePath, { recursive: true, mode: 0o700 });
  const master = await privateKey('master-key', () => randomBytes(32).toString('hex'));
  const request = createMeiliClient(meiliOrigin, master);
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
  const controller = new globalThis.AbortController();
  const { signal } = controller;
  const engineClosed = new Promise((resolve) => engine.once('close', resolve));
  let app;
  let appFinished;
  let fatalError;

  const stop = () => {
    if (signal.aborted) return;
    controller.abort();
    engine.kill();
    const commands = app?.commands ?? [];
    for (const command of commands) command.kill();
  };
  const engineFailed = (error) => {
    if (signal.aborted) return;
    fatalError = error;
    stop();
  };
  engine.once('error', engineFailed);
  engine.once('exit', (code, reason) => engineFailed(new Error(`Meilisearch exited with ${code ?? reason}`)));
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  for (const name of signals) process.once(name, stop);

  try {
    for (let attempt = 0; ; attempt += 1) {
      signal.throwIfAborted();
      try {
        await request('/version', { timeout: 1000 });
        break;
      } catch (error) {
        if (attempt === 60 || [401, 403].includes(error.status)) throw error;
        await delay(250, undefined, { signal });
      }
    }
    await initializeIndexes(request);
    const searchKey = await privateKey('structured-search-key', async () => {
      const { key } = await request('/keys', {
        method: 'POST',
        body: { name: 'Koreni structured search', actions: ['search'], indexes: [mentionsIndex, tablesIndex], expiresAt: null },
      });
      return key;
    });
    signal.throwIfAborted();
    if (shouldStartApp) {
      app = startApp(searchKey);
      appFinished = waitForApp(app, stop);
    }

    await prepareCorpus(signal);
    const tables = await readTables();
    const summary = await syncTables(request, tables, (count) => stdout.write('Indexed ' + count + ' records.\n'), argv.includes('--rebuild'));
    stdout.write('Structured index ready. ' + JSON.stringify(summary) + '\n');
    await (appFinished ?? engineClosed);
  } catch (error) {
    if (!signal.aborted) throw error;
  } finally {
    stop();
    await Promise.all([engineClosed, appFinished]);
    for (const name of signals) process.off(name, stop);
  }
  if (fatalError) throw fatalError;
}

const binary = findBinary();
if (binary) await runPreview(binary);
else {
  const message = 'Meilisearch executable missing. Install it on PATH or set KORENI_PREVIEW_MEILI_BIN. See scripts/search-preview/README.md.';
  if (!shouldStartApp) throw new Error(message);
  process.stderr.write(`${message}\n`);
  await waitForApp(startApp());
}
