import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { test } from 'node:test';

import { encodeMentions } from '../transform-mentions/csv.mjs';

import { mentionsIndex, tablesIndex } from './config.mjs';
import { syncTables } from './corpus.mjs';

test('updates changed tables, trims obsolete rows and records completion last', async (context) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'koreni-structured-test-'));
  context.after(() => rm(directory, { recursive: true }));
  const source = path.join(directory, 'mentions.csv');
  writeFileSync(source, encodeMentions([{
    surname: 'Коваль',
    table_id: 'current',
    attributes: { source_row: 3 },
  }]));
  const calls = [];
  const request = async (endpoint, options) => {
    if (endpoint.startsWith('/tasks/')) return { status: 'succeeded' };
    if (endpoint.endsWith('/documents/fetch')) return {
      results: [
        { id: 'old', table_id: 'current', fingerprint: 'previous' },
        { id: 'removed', table_id: 'removed', fingerprint: 'previous' },
      ],
    };
    calls.push([endpoint, options.body]);
    return { taskUid: calls.length };
  };
  const tables = new Map([['current', {
    id: 'current', title: 'Книга', yearsRange: [1921], tableLocale: 'uk',
    files: [source, path.join(directory, 'unresolved.csv')], fingerprint: 'new',
  }]]);
  assert.deepEqual(await syncTables(request, tables, () => {}), { changed: 1, removed: 1, indexed: 1 });
  assert.equal(calls[0][1][0].fingerprint, null);
  assert.equal(calls[1][0], '/indexes/' + mentionsIndex + '/documents');
  assert.equal(calls[1][1][0].surname, 'Коваль');
  assert.equal(calls[2][0], '/indexes/' + mentionsIndex + '/documents/delete');
  assert.ok(calls[2][1].filter[0].some((filter) => filter.endsWith('sequence > 1)')));
  assert.deepEqual(calls[3], ['/indexes/' + tablesIndex + '/documents/delete-batch', ['removed']]);
  assert.equal(calls[4][1][0].fingerprint, 'new');
});
