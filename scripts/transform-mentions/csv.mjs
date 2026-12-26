import { readFileSync } from 'node:fs';

import Papa from 'papaparse';

const fields = ['role', 'surname', 'given_name', 'middle_name', 'relationship', 'date', 'archive_case', 'page', 'note'];
const prefix = 'extra:';
const columns = ['source_row', 'mapping_status', ...fields];

export function encodeMentions(records) {
  const labels = new Set();
  for (const { attributes } of records) {
    for (const label of Object.keys(attributes)) {
      if (label !== 'source_row' && label !== 'mapping_status') labels.add(label);
    }
  }
  const attributes = [...labels].toSorted((left, right) => left < right ? -1 : Number(left > right));
  return Papa.unparse({
    fields: [...columns, ...attributes.map((label) => prefix + label)],
    data: records.map((record) => [
      record.attributes.source_row, record.attributes.mapping_status,
      ...fields.map((field) => record[field]),
      ...attributes.map((label) => record.attributes[label]),
    ]),
  }, { newline: '\n' }) + '\n';
}

export function decodeMentions(contents, tableId) {
  const { data, errors } = Papa.parse(contents, { delimiter: ',', skipEmptyLines: true });
  const [header, ...rows] = data;
  if (!header || errors.length > 0 || columns.some((field, index) => header[index] !== field)
    || new Set(header).size !== header.length || header.slice(columns.length).some((field) => !field.startsWith(prefix))) {
    throw new Error('Invalid structured CSV for ' + tableId);
  }
  const labels = header.slice(columns.length).map((label) => label.slice(prefix.length));
  return rows.map((row) => {
    const sourceRow = Number(row[0]);
    if (row.length !== header.length || !Number.isSafeInteger(sourceRow) || sourceRow < 1) {
      throw new Error('Invalid structured source row for ' + tableId);
    }
    const attributes = Object.fromEntries(labels.map((label, index) => [label, row[columns.length + index]])
      .filter(([, value]) => value !== ''));
    attributes.source_row = sourceRow;
    if (row[1]) attributes.mapping_status = row[1];
    const values = Object.fromEntries(fields.map((field, index) => [field, row[index + 2] || null]));
    return { ...values, table_id: tableId, attributes };
  });
}

export function readMentions(filename, tableId) {
  return decodeMentions(readFileSync(filename, 'utf8'), tableId);
}
