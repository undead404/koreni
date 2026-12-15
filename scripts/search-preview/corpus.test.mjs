// @vitest-environment node

import { mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { expect, it } from 'vitest';

import { encodeMentions } from '../transform-mentions/csv.mjs';

import { mentionsIndex, tablesIndex } from './config.mjs';
import { syncTables } from './corpus.mjs';

it('updates changed tables, trims obsolete rows and records completion last', async ({ onTestFinished }) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'koreni-structured-test-'));
  onTestFinished(() => rm(directory, { recursive: true }));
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
  expect(await syncTables(request, tables, () => {})).toStrictEqual({ changed: 1, removed: 1, indexed: 1 });
  expect(calls[0][1][0].fingerprint).toBeNull();
  expect(calls[1][0]).toBe('/indexes/' + mentionsIndex + '/documents');
  expect(calls[1][1][0].surname).toBe('Коваль');
  expect(calls[2][0]).toBe('/indexes/' + mentionsIndex + '/documents/delete');
  expect(calls[2][1].filter[0]).toContainEqual(expect.stringMatching(/sequence > 1\)$/u));
  expect(calls[3]).toStrictEqual(['/indexes/' + tablesIndex + '/documents/delete-batch', ['removed']]);
  expect(calls[4][1][0].fingerprint).toBe('new');
});
