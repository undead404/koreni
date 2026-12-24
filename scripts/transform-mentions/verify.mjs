import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { stdout } from 'node:process';

import { readMentions } from './csv.mjs';
import { matchReviewedLayout } from './reviewed-layouts.mjs';
import { listTables, outputFolder, readSource } from './source.mjs';
import { loadTableConverter } from './transform.mjs';
import { sampleSize, seed, verifyRows } from './verify-rows.mjs';

const sourceFiles = listTables();

function readRows(filename, tableId) {
  return existsSync(filename) ? readMentions(filename, tableId) : [];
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
  const match = matchReviewedLayout(source);
  assert.equal(published.reviewedLayout, match.layout?.id);
  const convert = await loadTableConverter(source, match);
  const mentions = readRows(path.join(outputFolder, 'mentions', id + '.csv'), id);
  const unresolved = readRows(path.join(outputFolder, 'unresolved', id + '.csv'), id);
  const samples = verifyRows(source, mentions, unresolved, convert);
  assert.equal(published.counts.sourceRows, source.rows.length);
  assert.equal(published.counts.mentions, mentions.length);
  const blank = source.rows.filter((row) => row.every((cell) => !cell.trim())).length;
  assert.equal(published.counts.blankSourceRows, blank);
  const { bothReferences, caseOnly, pageOnly, neitherReference } = published.counts;
  assert.equal(bothReferences + caseOnly + pageOnly + neitherReference + blank, source.rows.length);
  assert.equal(published.counts.unresolvedRows, unresolved.length);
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
