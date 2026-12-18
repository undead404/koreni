import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';

import { readMentions } from '../transform-mentions/csv.mjs';
import { outputFolder } from '../transform-mentions/source.mjs';

import { mentionsIndex, tablesIndex } from './config.mjs';
import { completeTask } from './meili.mjs';

const batchSize = 20_000;
// Bump this whenever projected indexed fields change so unchanged CSVs are refreshed too.
const mentionProjectionVersion = 'mentions-v3';

function tableKey(id) {
  return createHash('sha256').update(id).digest('hex');
}

export async function readTables() {
  const directory = path.join(outputFolder, 'tables');
  const filenames = await readdir(directory);
  const tables = new Map();
  for (const filename of filenames) {
    if (!filename.endsWith('.json')) continue;
    const raw = readFileSync(path.join(directory, filename));
    const table = JSON.parse(raw.toString('utf8'));
    const files = ['mentions', 'unresolved'].map((folder) => path.join(outputFolder, folder, table.id + '.csv'));
    const fingerprint = createHash('sha256').update(mentionProjectionVersion + ':').update(raw);
    for (const [index, file] of files.entries()) {
      const contents = index === 0 || existsSync(file) ? readFileSync(file) : null;
      fingerprint.update(':' + (contents?.length ?? 0) + ':');
      if (contents) fingerprint.update(contents);
    }
    tables.set(table.id, { ...table, files, fingerprint: fingerprint.digest('hex') });
  }
  return tables;
}

function sourceCoordinates(location) {
  if (!Array.isArray(location) || location.length !== 2) return;
  const [lat, lng] = location;
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) return;
  return { lat, lng };
}

function projectMention(mention, table, sequence, isUnresolved) {
  const { attributes, ...fields } = mention;
  const { source_row: sourceRow, mapping_status: status, ...details } = attributes;
  const explicitYear = mention.date ? Number(mention.date.slice(0, 4)) : undefined;
  const [start, end = start] = table.yearsRange;
  return {
    ...fields,
    id: table.key + '-' + sequence,
    table_key: table.key,
    sequence,
    source_row: sourceRow,
    table_title: table.title,
    locale: table.tableLocale,
    year_start: explicitYear ?? start,
    year_end: explicitYear ?? end,
    _geo: table.geo,
    record_kind: isUnresolved ? 'source_row' : status === 'name-as-written' ? 'name_as_written' : 'mention',
    attribute_values: Object.values(details).map(String),
    attribute_details: JSON.stringify(details),
  };
}

function tableDocument(table, fingerprint) {
  return {
    id: table.key,
    table_id: table.id,
    title: table.title,
    years: table.yearsRange,
    archiveItems: table.archiveItems,
    author: table.authorName,
    fingerprint,
  };
}

async function indexedTables(request) {
  const result = [];
  for (let offset = 0; ; offset += 500) {
    const { results } = await request('/indexes/' + tablesIndex + '/documents/fetch', {
      method: 'POST', body: { limit: 500, offset, fields: ['id', 'table_id', 'fingerprint'] },
    });
    result.push(...results);
    if (results.length < 500) return result;
  }
}

export async function syncTables(request, tables, report, shouldReindex = false) {
  const current = await indexedTables(request);
  const fingerprints = new Map(current.map(({ table_id: id, fingerprint }) => [id, fingerprint]));
  const changed = tables.values().filter((table) => shouldReindex || fingerprints.get(table.id) !== table.fingerprint)
    .map((table) => ({ ...table, key: tableKey(table.id), geo: sourceCoordinates(table.location) })).toArray();
  const removed = current.filter(({ table_id: id }) => !tables.has(id));
  const putTables = (body) => completeTask(request, '/indexes/' + tablesIndex + '/documents', { method: 'POST', body });
  const deleteMentions = (filter) => completeTask(request, '/indexes/' + mentionsIndex + '/documents/delete', { method: 'POST', body: { filter } });

  // Record pending tables before writing mentions so interrupted runs can retry or delete them.
  if (changed.length > 0) await putTables(changed.map((table) => tableDocument(table, null)));

  let batch = [];
  let indexed = 0;
  async function flush() {
    if (batch.length === 0) return;
    await completeTask(request, '/indexes/' + mentionsIndex + '/documents', { method: 'POST', body: batch, timeout: 60_000 });
    indexed += batch.length;
    batch = [];
    report(indexed);
  }

  const obsolete = removed.map(({ id }) => 'table_key = ' + JSON.stringify(id));
  for (const table of changed) {
    let sequence = 0;
    const files = table.files.map((filename, index) => ({ filename, isUnresolved: index !== 0 }))
      .filter(({ filename, isUnresolved }) => !isUnresolved || existsSync(filename));
    for (const { filename, isUnresolved } of files) {
      const mentions = readMentions(filename, table.id);
      for (const mention of mentions) {
        sequence += 1;
        batch.push(projectMention(mention, table, sequence, isUnresolved));
        if (batch.length === batchSize) await flush();
      }
    }
    obsolete.push('(table_key = ' + JSON.stringify(table.key) + ' AND sequence > ' + sequence + ')');
  }
  await flush();

  for (let offset = 0; offset < obsolete.length; offset += 40) {
    await deleteMentions([obsolete.slice(offset, offset + 40)]);
  }
  if (removed.length > 0) {
    await completeTask(request, '/indexes/' + tablesIndex + '/documents/delete-batch', {
      method: 'POST', body: removed.map(({ id }) => id),
    });
  }
  if (changed.length > 0) await putTables(changed.map((table) => tableDocument(table, table.fingerprint)));
  return { changed: changed.length, removed: removed.length, indexed };
}
