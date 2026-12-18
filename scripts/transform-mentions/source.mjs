import { createHash } from 'node:crypto';
import { readdirSync,readFileSync } from 'node:fs';
import path from 'node:path';
import { env } from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { TextDecoder } from 'node:util';

import Papa from 'papaparse';
import { parse as parseYaml } from 'yaml';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const outputFolder = path.resolve(root, env.KORENI_STRUCTURED_OUTPUT || 'data/structured');
export const clustersFolder = env.KORENI_STRUCTURED_CLUSTERS ? path.resolve(root, env.KORENI_STRUCTURED_CLUSTERS) : fileURLToPath(new URL('clusters/', import.meta.url));

export function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function normalizedHeader(value) {
  return value.normalize('NFC').trim().toLowerCase().replaceAll(/\s+/gu, ' ');
}

export function columnReference(header) {
  const occurrences = new Map();
  return header.map((label) => {
    const key = normalizedHeader(label);
    const occurrence = (occurrences.get(key) ?? 0) + 1;
    occurrences.set(key, occurrence);
    return JSON.stringify([key, occurrence]);
  });
}

export function technicalColumnNames(header) {
  const normalized = header.map((column) => normalizedHeader(column));
  const reserved = new Set(normalized.filter(Boolean));
  const used = new Set();
  return normalized.map((label, index) => {
    const base = label || '_column_' + (index + 1);
    let name = base;
    let suffix = 2;
    if (!label || used.has(label)) {
      while (reserved.has(name) || used.has(name)) name = base + '_' + suffix++;
    }
    used.add(name);
    return name;
  });
}

function compareText(left, right) {
  return left < right ? -1 : Number(left > right);
}

export function clusterScriptName(id) {
  return 'columns-' + Number.parseInt(id, 16) + '.mjs';
}

export function clusterId(header) {
  return digest(JSON.stringify(header.map((value) => normalizedHeader(value)).toSorted(compareText))).slice(0, 12);
}

export function listTables() {
  const folder = path.resolve(root, 'data/records');
  const ids = new Set();
  const sourcePaths = new Set();
  return readdirSync(folder).filter((file) => file.endsWith('.yaml')).toSorted(compareText).map((file) => {
    const metadataText = readFileSync(path.resolve(folder, file), 'utf8');
    const metadata = parseYaml(metadataText);
    if (typeof metadata.id !== 'string' || /[/\\\0]/u.test(metadata.id)
      || path.basename(file, '.yaml').toLowerCase() !== metadata.id.toLowerCase()
      || typeof metadata.tableFilePath !== 'string'
      || ['data/csv', 'public/csv'].every((directory) =>
        !path.resolve(root, metadata.tableFilePath).startsWith(path.resolve(root, directory) + path.sep))
      || ids.has(metadata.id.toLowerCase()) || sourcePaths.has(metadata.tableFilePath)) {
      throw new Error('Invalid or duplicate table metadata in ' + file);
    }
    ids.add(metadata.id.toLowerCase());
    sourcePaths.add(metadata.tableFilePath);
    return { metadata, metadataDigest: digest(metadataText), metadataPath: 'data/records/' + file };
  });
}

export class InvalidSourceError extends Error {}

export function readSource(table) {
  const buffer = readFileSync(path.resolve(root, table.metadata.tableFilePath));
  let contents;
  try {
    contents = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch (error) {
    throw new InvalidSourceError('The source CSV must be valid UTF-8.', { cause: error });
  }
  const isLegacyMixedQuotes = table.metadata.id === 'DAKO-384-12-Khyzhnia';
  // The Khyzhnia export wraps some rows as comma CSV around a four-field semicolon layout.
  // The three semicolons are consistent. Preserve the folio and comment payload verbatim.
  const { data, errors, meta } = isLegacyMixedQuotes ? {
    data: contents.split(/\r?\n/u).filter((line) => line.trim()).map((line) => {
      const cells = line.split(';');
      if (cells.length !== 4) throw new InvalidSourceError('Unexpected Khyzhnia source row width');
      cells[0] = cells[0].replace(/^"/u, '');
      return cells;
    }),
    errors: [], meta: { delimiter: ';' },
  } : Papa.parse(contents, { skipEmptyLines: true });
  const blockingErrors = errors.filter(({ type }) => type !== 'Delimiter');
  if (blockingErrors.length > 0 || data.length === 0) {
    throw new InvalidSourceError('Could not parse ' + table.metadata.tableFilePath + ' ' + JSON.stringify(errors.slice(0, 4)));
  }
  const [header, ...rows] = data;
  return {
    ...table, header, rows, delimiter: meta.delimiter,
    inputDigest: digest(buffer), cluster: clusterId(header),
    widthMismatches: rows.filter((row) => row.length !== header.length).length,
    delimiterDetected: errors.length === 0 && !isLegacyMixedQuotes, legacyMixedQuotes: isLegacyMixedQuotes,
  };
}

export function discoverClusters(tables) {
  const result = new Map();
  for (const table of tables) {
    const source = readSource(table);
    const member = { ...table, header: source.header };
    const existing = result.get(source.cluster);
    if (existing) {
      existing.tables.push(member);
    } else {
      result.set(source.cluster, { tables: [member] });
    }
  }
  return new Map([...result].toSorted(([left], [right]) => compareText(left, right)));
}
