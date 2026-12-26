import { mkdirSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { argv, pid, stdout } from 'node:process';
import { pathToFileURL } from 'node:url';

import { encodeMentions } from './csv.mjs';
import { sourceReferences } from './page.mjs';
import { matchReviewedLayout } from './reviewed-layouts.mjs';
import { clusterScriptName, clustersFolder, discoverClusters, listTables, outputFolder, readSource } from './source.mjs';

export const folders = ['tables', 'mentions', 'unresolved'];

function writeAtomically(destination, contents) {
  const temporary = destination + '.' + pid + '.tmp';
  writeFileSync(temporary, contents);
  renameSync(temporary, destination);
}

function ensureExpectedFiles(folder, expected) {
  const unexpected = readdirSync(path.join(outputFolder, folder)).filter((file) => !expected.has(file));
  if (unexpected.length > 0) throw new Error('Unexpected generated paths in ' + folder + ': ' + unexpected.join(', '));
}

export async function loadCluster(id) {
  const filename = path.join(clustersFolder, clusterScriptName(id));
  return import(pathToFileURL(filename).href);
}

export async function loadTableConverter(source, match = matchReviewedLayout(source)) {
  if (match.status === 'ambiguous') {
    throw new Error('Multiple reviewed layouts match ' + source.metadata.id + ': ' + match.matches.map(({ id }) => id).join(', '));
  }
  const { createTableConverter } = match.layout ?? await loadCluster(source.cluster);
  const convert = match.layout ? createTableConverter(source.header) : createTableConverter(source.header, source.metadata.id);
  const references = sourceReferences(source.header, source.rows, source.metadata);
  return (row, number) => {
    const result = convert(row, number);
    const citation = references(row, number);
    const records = result.unresolved ? [result.unresolved] : result.mentions;
    for (const record of records) {
      record.table_id = source.metadata.id;
      record.archive_case = citation.archive_case;
      record.page = citation.page;
      if (match.layout?.standard) {
        const { archive_case: originalCase, page: originalPage, ...other } = record.attributes;
        record.attributes = other;
        if (originalCase && originalCase !== record.archive_case) other.archive_case = originalCase;
        if (originalPage && originalPage !== record.page) other.page = originalPage;
      }
    }
    return result;
  };
}

export async function transform() {
  const tables = listTables();
  const clusters = discoverClusters(tables);
  for (const folder of folders) mkdirSync(path.join(outputFolder, folder), { recursive: true });
  const metadataFiles = new Set(tables.map(({ metadata }) => metadata.id + '.json'));
  const dataFiles = new Set(tables.map(({ metadata }) => metadata.id + '.csv'));
  ensureExpectedFiles('tables', metadataFiles);
  ensureExpectedFiles('mentions', dataFiles);
  ensureExpectedFiles('unresolved', dataFiles);
  const summary = {
    tables: 0, clusters: clusters.size, sourceRows: 0, declaredRows: 0,
    mentions: 0, namedMentions: 0, namesAsWritten: 0, unresolvedRows: 0,
    blankSourceRows: 0, bothReferences: 0, caseOnly: 0, pageOnly: 0, neitherReference: 0, sourceRowsWithMentions: 0, widthMismatches: 0,
    tablesWithCountMismatch: 0, unresolvedByCluster: {},
  };

  for (const [id, { tables: clusterTables }] of clusters) {
    for (const table of clusterTables) {
      const source = readSource(table);
      const metadata = Object.fromEntries(Object.entries(source.metadata).filter(([key]) => key !== 'authorEmail'));
      const match = matchReviewedLayout(source);
      const convert = await loadTableConverter(source, match);
      const mentions = [];
      const unresolved = [];
      const counts = {
        sourceRows: source.rows.length, sourceRowsWithMentions: 0, mentions: 0, namedMentions: 0,
        namesAsWritten: 0, unresolvedRows: 0, blankSourceRows: 0, widthMismatches: source.widthMismatches,
        bothReferences: 0, caseOnly: 0, pageOnly: 0, neitherReference: 0,
      };
      for (const [index, row] of source.rows.entries()) {
        const result = convert(row, index + 1);
        const citation = result.unresolved ?? result.mentions[0];
        if (citation?.archive_case) {
          if (citation.page) counts.bothReferences += 1;
          else counts.caseOnly += 1;
        } else if (citation?.page) counts.pageOnly += 1;
        else if (citation) counts.neitherReference += 1;
        else counts.blankSourceRows += 1;
        mentions.push(...result.mentions);
        counts.sourceRowsWithMentions += Number(result.mentions.length > 0);
        for (const mention of result.mentions) {
          if (mention.attributes.mapping_status === 'name-as-written') counts.namesAsWritten += 1;
          else counts.namedMentions += 1;
        }
        if (result.unresolved) {
          unresolved.push(result.unresolved);
        }
      }
      counts.mentions = mentions.length;
      counts.unresolvedRows = unresolved.length;
      const filename = metadata.id + '.csv';
      const unresolvedPath = path.join(outputFolder, 'unresolved', filename);
      writeAtomically(path.join(outputFolder, 'mentions', filename), encodeMentions(mentions));
      if (unresolved.length > 0) writeAtomically(unresolvedPath, encodeMentions(unresolved));
      else {
        try { unlinkSync(unresolvedPath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      writeAtomically(path.join(outputFolder, 'tables', metadata.id + '.json'), JSON.stringify({
        ...metadata, sourceMetadataPath: table.metadataPath, sourceMetadataSha256: table.metadataDigest,
        sourceSha256: source.inputDigest, cluster: id, clusterScript: clusterScriptName(id), delimiter: source.delimiter, delimiterDetected: source.delimiterDetected,
        ...(match.layout && { reviewedLayout: match.layout.id }),
        ...(source.legacyMixedQuotes && { parsingNote: 'Khyzhnia mixed-quote semicolon export' }),
        counts,
      }, null, 2) + '\n');
      summary.tables += 1;
      summary.declaredRows += metadata.size;
      summary.tablesWithCountMismatch += Number(metadata.size !== source.rows.length);
      for (const [key, value] of Object.entries(counts)) summary[key] += value;
      if (unresolved.length > 0) summary.unresolvedByCluster[id] = (summary.unresolvedByCluster[id] ?? 0) + unresolved.length;
    }
  }

  writeAtomically(path.join(outputFolder, 'manifest.json'), JSON.stringify(summary, null, 2) + '\n');
  stdout.write(JSON.stringify(summary, null, 2) + '\n');
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) await transform();
