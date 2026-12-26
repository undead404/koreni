import assert from 'node:assert/strict';

import { digest } from './source.mjs';

export const seed = 'koreni-structured-2026-12-07';
export const sampleSize = 5;
const requiredKeys = ['archive_case', 'attributes', 'date', 'given_name', 'middle_name', 'note', 'page', 'relationship', 'role', 'surname', 'table_id'];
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
    assert.match(attributes.mapping_status, /^unassigned-source-row$/u);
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

export function verifyRows(source, mentions, unresolved, convert) {
  let previousRow = 0;
  for (const record of mentions) previousRow = validateRecord(record, source, previousRow);
  previousRow = 0;
  for (const record of unresolved) previousRow = validateRecord(record, source, previousRow, true);
  const check = new Set(randomRows(source));
  const { id } = source.metadata;
  const samples = [];
  let atMention = 0;
  let atUnresolved = 0;
  for (const [index, input] of source.rows.entries()) {
    const number = index + 1;
    const output = [];
    while (mentions[atMention]?.attributes.source_row === number) output.push(mentions[atMention++]);
    const leftover = unresolved[atUnresolved]?.attributes.source_row === number ? unresolved[atUnresolved++] : null;
    if (input.every((cell) => !cell.trim())) {
      assert.equal(output.length, 0);
      assert.equal(leftover, null);
      if (check.has(number)) samples.push({ row: number, populatedCells: 0, mentions: 0, unresolved: false });
      continue;
    }
    assert.ok((output.length > 0) !== Boolean(leftover), 'Missing or doubly classified source row ' + id + ' row ' + number);
    const reference = convert(input, number);
    const citation = reference.unresolved ?? reference.mentions[0];
    const records = leftover ? [leftover] : output;
    for (const record of records) {
      assert.equal(record.page, citation.page, 'Page mismatch in ' + id + ' row ' + number);
      assert.equal(record.archive_case, citation.archive_case);
    }
    checkRetainedCells(input, records, id, number);
    if (check.has(number)) {
      checkSampleEvidence(input, output, id, number);
      assert.deepEqual({ mentions: output, unresolved: leftover }, reference);
      samples.push({ row: number, populatedCells: input.filter((cell) => cell.trim()).length, mentions: output.length, unresolved: Boolean(leftover) });
    }
  }
  assert.equal(atMention, mentions.length);
  assert.equal(atUnresolved, unresolved.length);
  assert.equal(samples.length, check.size);
  return samples;
}
