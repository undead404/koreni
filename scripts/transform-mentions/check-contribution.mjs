import { writeFileSync } from 'node:fs';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

import { clusterId, clusterScriptName, InvalidSourceError, listTables, readSource, technicalColumnNames } from './source.mjs';
import { loadCluster, loadTableConverter } from './transform.mjs';
import { verifyRows } from './verify-rows.mjs';

const previewSize = 5;
const { argv, stderr, stdout } = process;

function counted(count, singular) {
  return count + ' ' + singular + (count === 1 ? '' : 's');
}

function previewValue(value, limit = 1000) {
  const text = JSON.stringify(value);
  return text.length > limit ? text.slice(0, limit) + '…' : text;
}

function previewMention(mention) {
  const fields = Object.fromEntries(Object.entries(mention).filter(([key, value]) =>
    key !== 'table_id' && key !== 'attributes' && value !== null));
  const details = Object.fromEntries(Object.entries(mention.attributes).filter(([key]) => key !== 'source_row'));
  if (Object.keys(details).length > 0) fields.attributes = details;
  return fields;
}

export async function checkContribution(source) {
  if (source.rows.length === 0 || source.widthMismatches > 0) {
    return {
      status: 'invalid',
      details: source.rows.length === 0 ? 'The source CSV needs at least one data row.' :
        counted(source.widthMismatches, 'source row') + ' with a different number of cells than the header.',
    };
  }
  const id = clusterId(source.header);
  const cluster = await loadCluster(id);
  if (!cluster) {
    return {
      status: 'unsupported',
      details: 'Missing converter: ' + clusterScriptName(id) + '\nNormalized headers: ' + previewValue(technicalColumnNames(source.header), 4000),
    };
  }
  const names = technicalColumnNames(source.header);
  const convert = await loadTableConverter(source);
  const mentions = [];
  const unresolved = [];
  const preview = [];
  const missingPages = [];
  let blank = 0;
  let cases = 0;
  for (const [index, row] of source.rows.entries()) {
    const result = convert(row, index + 1);
    const record = result.unresolved ?? result.mentions[0];
    if (!record) {
      blank += 1;
      continue;
    }
    if (!record.page) missingPages.push(index + 1);
    if (record.archive_case) cases += 1;
    mentions.push(...result.mentions);
    if (result.unresolved) unresolved.push(result.unresolved);
    if (preview.length < previewSize && !cluster.isStandard) {
      preview.push({
        sourceRow: index + 1,
        source: Object.fromEntries(row.map((cell, column) => [names[column], cell])),
        converted: result.unresolved ? 'Unresolved' : result.mentions.map((mention) => previewMention(mention)),
      });
    }
  }
  verifyRows(source, mentions, unresolved, convert);
  const populated = source.rows.length - blank;
  const counts = [counted(populated, 'source row'), counted(mentions.length, 'mention'),
    counted(unresolved.length, 'unresolved row')].join(' · ');
  return {
    status: cluster.isStandard ? 'standard' : 'ready',
    details: [
      'Converter: ' + clusterScriptName(id),
      counts,
      counted(blank, 'blank row') + ' skipped',
      'Archive cases: ' + cases + '/' + populated + ' · Page references: ' + (populated - missingPages.length) + '/' + populated,
      ...(populated > 0 && missingPages.length === populated ? ['No page references found. No contributor changes required.'] : []),
      ...(missingPages.length > 0 ? ['Missing page references on source rows ' + missingPages.slice(0, 5).join(', ') +
        '. No contributor changes required.'] : []),
      ...(unresolved.length > 0 ? ['Could not identify a person on source rows ' +
        unresolved.slice(0, 5).map((record) => record.attributes.source_row).join(', ') +
        '. These rows remain searchable. No contributor changes required.'] : []),
      ...preview.flatMap(({ sourceRow, source: input, converted }) => [
        '', 'Source row ' + sourceRow, 'Input     ' + previewValue(input), 'Converted ' + previewValue(converted),
      ])].join('\n'),
  };
}

async function main(tableId, reportPath) {
  let report;
  try {
    const table = listTables().find(({ metadata }) => metadata.id.toLowerCase() === tableId?.toLowerCase());
    if (!table) throw new Error('No table metadata found. Pass the table ID from data/records.');
    report = await checkContribution(readSource(table));
  } catch (error) {
    stderr.write((error.stack ?? String(error)) + '\n');
    report = error instanceof InvalidSourceError ? { status: 'invalid', details: error.message } : { status: 'failed' };
  }
  if (reportPath) writeFileSync(reportPath, JSON.stringify(report) + '\n');
  stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (report.status !== 'ready' && report.status !== 'standard') process.exitCode = 1;
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) await main(argv[2], argv[3]);
