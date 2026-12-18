import { env } from 'node:process';

import { meiliOrigin } from './config.mjs';
import { initializeIndexes } from './indexes.mjs';
import { createMeiliClient } from './meili.mjs';

if (!env.MEILI_MASTER_KEY) throw new Error('Set MEILI_MASTER_KEY on the Meilisearch host.');
await initializeIndexes(createMeiliClient(meiliOrigin, env.MEILI_MASTER_KEY));
