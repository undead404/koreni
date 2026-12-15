import { argv, env, stdout } from 'node:process';

import { meiliOrigin } from './config.mjs';
import { readTables, syncTables } from './corpus.mjs';
import { createMeiliClient } from './meili.mjs';

if (!env.STRUCTURED_SEARCH_WRITE_KEY) throw new Error('Set STRUCTURED_SEARCH_WRITE_KEY to the scoped ingestion key.');
const request = createMeiliClient(meiliOrigin, env.STRUCTURED_SEARCH_WRITE_KEY);
const tables = await readTables();
const summary = await syncTables(request, tables, (count) => stdout.write('Upserted ' + count + ' records.\n'), argv.includes('--all'));
stdout.write(JSON.stringify(summary) + '\n');
