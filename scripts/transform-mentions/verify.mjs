import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { stdout } from 'node:process';

import { readMentions } from './csv.mjs';
import { digest, listTables, outputFolder, readSource } from './source.mjs';
import { loadCluster } from './transform.mjs';

const seed = 'koreni-structured-2026-12-07';
const sampleSize = 5;
const requiredKeys = ['attributes', 'date', 'given_name', 'middle_name', 'note', 'relationship', 'role', 'surname', 'table_id'];
const sourceFiles = listTables();

function readRows(filename, tableId) {
  return existsSync(filename) ? readMentions(filename, tableId) : [];
}

function randomRows(source) {
  const count = Math.min(sampleSize, source.rows.length);
  const selected = new Set();
  for (let iteration = 0; selected.size < count; iteration += 1) {
    const random = digest([seed, source.metadata.id, iteration].join(':')).slice(0, 12);
    selected.add(Number.parseInt(random, 16) % source.rows.length + 1);
  }
  return [...selected].toSorted((a, b) => a - b);
}

function validateRecord(record, source, previousRow, isUnresolved = false) {
  const { attributes, date, table_id: tableId, surname, given_name: givenName, middle_name: middleName } = record;
  assert.deepEqual(Object.keys(record).toSorted((left, right) => left.localeCompare(right)), requiredKeys);
  assert.equal(tableId, source.metadata.id);
  assert.ok(attributes && Number.isSafeInteger(attributes.source_row) && attributes.source_row >= 1 && attributes.source_row <= source.rows.length);
  assert.ok(attributes.source_row >= previousRow, 'Rows are out of source order');
  for (const field of requiredKeys) {
    if (field === 'attributes') continue;
    assert.ok(record[field] === null || typeof record[field] === 'string');
  }
  if (date !== null) {
    assert.match(date, /^[12]\d{3}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/u);
    if (date.length === 10) assert.equal(new Date(date).toISOString().slice(0, 10), date);
  }
  if (isUnresolved) {
    assert.match(attributes.mapping_status, /^(?:unassigned|blank)-source-row$/u);
    assert.ok(!surname && !givenName && !middleName);
  } else {
    assert.ok(surname || givenName || middleName || attributes.mapping_status === 'name-as-written');
  }
  return attributes.source_row;
}

function checkRetainedCells(row, records, tableId, rowNumber) {
  const preserved = new Set(records.flatMap((record) =>
    [...Object.values(record.attributes), ...Object.values(record)].filter((value) => typeof value === 'string').map((value) => value.trim())));
  const notes = records.map(({ note }) => note).filter(Boolean);
  for (const cell of row) {
    const value = cell.trim();
    if (value) assert.ok(preserved.has(value) || notes.some((note) => note.includes(value)),
      'Source cell missing from output in ' + tableId + ' row ' + rowNumber + ': ' + JSON.stringify(value));
  }
}

function checkSampleEvidence(input, records, id, number) {
  for (const record of records) {
    for (const field of ['surname', 'given_name', 'middle_name', 'relationship']) {
      const value = record[field];
      assert.ok(!value || input.some((cell) => cell.includes(value)),
        'Could not trace ' + field + ' back to ' + id + ' row ' + number);
    }
  }
}

const verification = [];
let verifiedRows = 0;
let checkedSamples = 0;
const verifiedClusters = new Set();
const publishedCounts = { tables: 0, sourceRows: 0, mentions: 0, unresolvedRows: 0 };
for (const table of sourceFiles) {
  const source = readSource(table);
  const id = table.metadata.id;
  const published = JSON.parse(readFileSync(path.join(outputFolder, 'tables', id + '.json'), 'utf8'));
  assert.equal(published.sourceSha256, source.inputDigest);
  assert.equal(published.sourceMetadataSha256, source.metadataDigest);
  assert.equal(published.cluster, source.cluster);
  assert.deepEqual(published.location, source.metadata.location);
  assert.deepEqual(published.yearsRange, source.metadata.yearsRange);
  const { createTableConverter } = await loadCluster(source.cluster);
  const convert = createTableConverter(source.header, id);
  const mentions = readRows(path.join(outputFolder, 'mentions', id + '.csv'), id);
  const unresolved = readRows(path.join(outputFolder, 'unresolved', id + '.csv'), id);
  let previousRow = 0;
  for (const record of mentions) previousRow = validateRecord(record, source, previousRow);
  previousRow = 0;
  for (const record of unresolved) previousRow = validateRecord(record, source, previousRow, true);
  const check = new Set(randomRows(source));
  const samples = [];
  let atMention = 0;
  let atUnresolved = 0;
  for (const [index, input] of source.rows.entries()) {
    const number = index + 1;
    const output = [];
    while (mentions[atMention]?.attributes.source_row === number) output.push(mentions[atMention++]);
    const leftover = unresolved[atUnresolved]?.attributes.source_row === number ? unresolved[atUnresolved++] : null;
    assert.ok((output.length > 0) !== Boolean(leftover), 'Missing or doubly classified source row ' + id + ' row ' + number);
    checkRetainedCells(input, leftover ? [leftover] : output, id, number);
    if (check.has(number)) {
      checkSampleEvidence(input, output, id, number);
      assert.deepEqual({ mentions: output, unresolved: leftover }, convert(input, number));
      samples.push({ row: number, populatedCells: input.filter((cell) => cell.trim()).length, mentions: output.length, unresolved: Boolean(leftover) });
    }
  }
  assert.equal(atMention, mentions.length);
  assert.equal(atUnresolved, unresolved.length);
  assert.equal(published.counts.sourceRows, source.rows.length);
  assert.equal(published.counts.mentions, mentions.length);
  assert.equal(published.counts.unresolvedRows, unresolved.length);
  assert.equal(samples.length, check.size);
  verification.push({ table_id: id, cluster: source.cluster, samples });
  checkedSamples += samples.length;
  verifiedRows += source.rows.length;
  verifiedClusters.add(source.cluster);
  publishedCounts.tables += 1;
  publishedCounts.sourceRows += source.rows.length;
  publishedCounts.mentions += mentions.length;
  publishedCounts.unresolvedRows += unresolved.length;
}

const manifest = JSON.parse(readFileSync(path.join(outputFolder, 'manifest.json'), 'utf8'));
for (const [key, value] of Object.entries(publishedCounts)) assert.equal(manifest[key], value);
assert.equal(manifest.clusters, verifiedClusters.size);
assert.equal(readdirSync(path.join(outputFolder, 'tables')).length, sourceFiles.length);
assert.equal(readdirSync(path.join(outputFolder, 'mentions')).length, sourceFiles.length);
const report = {
  seed, samplesPerTable: sampleSize, tables: sourceFiles.length, clusters: verifiedClusters.size,
  checkedSourceRows: verifiedRows, checkedRandomSamples: checkedSamples, checkedMentions: manifest.mentions,
  checkedUnresolvedRows: manifest.unresolvedRows,
};
const reportPath = path.join(outputFolder, 'verification.json');
writeFileSync(reportPath + '.tmp', JSON.stringify({ ...report, byTable: verification }, null, 2) + '\n');
renameSync(reportPath + '.tmp', reportPath);
stdout.write(JSON.stringify(report, null, 2) + '\n');
