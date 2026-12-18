// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { checkContribution } from './check-contribution.mjs';
import { matchReviewedLayout, reviewedLayouts } from './reviewed-layouts.mjs';
import { listTables, readSource, technicalColumnNames } from './source.mjs';
import { loadCluster, loadTableConverter } from './transform.mjs';

const metadata = { id: 'example', tableLocale: 'uk' };
const surnameAndConfession = ['Прізвище', 'Віросповідання'];
const table = (header, rows) => ({ header, rows, metadata, widthMismatches: 0 });

describe('structured data contributions', () => {
  it('keeps blank and repeated headings addressable without taking a literal heading', () => {
    expect(technicalColumnNames([' Name ', 'NAME', '', 'name_2', '_column_3', ''])).toStrictEqual([
      'name', 'name_3', '_column_3_2', 'name_2', '_column_3', '_column_6',
    ]);
  });

  it('matches normalized headings, preserves column order, and resolves a scoped mapping', () => {
    const layout = reviewedLayouts.find(({ id }) => id === 'surname-and-confession');
    const normalized = table([' ПРІЗВИЩЕ ', 'віросповідання'], []);
    const scoped = { ...layout, id: 'example-table', tableIds: [metadata.id] };
    expect(matchReviewedLayout(normalized)).toStrictEqual({ status: 'supported', layout });
    expect(matchReviewedLayout(table(surnameAndConfession.toReversed(), []))).toStrictEqual({ status: 'unsupported' });
    expect(matchReviewedLayout(normalized, [layout, { ...layout, id: 'other' }]).status).toBe('ambiguous');
    expect(matchReviewedLayout(normalized, [layout, scoped])).toStrictEqual({ status: 'supported', layout: scoped });
  });

  it('shows the first five rows while verifying and counting the whole table', async () => {
    const rows = Array.from({ length: 6 }, (_, index) => ['Surname ' + (index + 1), 'Confession']);
    rows[1][0] = '';
    const { status, details } = await checkContribution(table(surnameAndConfession, rows));
    expect(status).toBe('ready');
    expect(details).toContain('6 source rows · 5 mentions · 1 unresolved row');
    expect(details).toContain('Source row 5');
    expect(details).toContain('Unresolved');
    expect(details).not.toContain('Surname 6');
  });

  it('gives a short result for the standard template', async () => {
    const header = ['surname', 'given_name', 'middle_name', 'date', 'role', 'relationship', 'note'];
    const row = ['Koval', 'Olena', '', '1856-03-01', 'witness', '', 'Folio 5'];
    const source = table(header, [row]);
    expect(await checkContribution(source)).toStrictEqual({
      status: 'standard', details: '1 source row · 1 mention · 0 unresolved rows',
    });
    const convert = await loadTableConverter(source);
    expect(convert(row, 1).mentions).toStrictEqual([{
      table_id: metadata.id, surname: 'Koval', given_name: 'Olena', middle_name: null, date: '1856-03-01',
      role: 'witness', relationship: null, note: 'Folio 5', attributes: { source_row: 1 },
    }]);
  });

  it('distinguishes malformed data from a layout awaiting review', async () => {
    const source = table(['Name', 'Name'], [['Parent', 'Witness']]);
    expect(await checkContribution(source)).toStrictEqual({
      status: 'unsupported', details: 'Normalized headers: ["name","name_2"]',
    });
    const malformed = await checkContribution({ ...source, widthMismatches: 1 });
    expect(malformed.status).toBe('invalid');
  });

  it('preserves historical output for the promoted surname and confession layout', async () => {
    const source = readSource(listTables().find(({ metadata: record }) => record.id === '1897-Chesnopol'));
    const { createTableConverter } = await loadCluster(source.cluster);
    const legacy = createTableConverter(source.header, source.metadata.id);
    const reviewed = await loadTableConverter(source);
    for (const [index, row] of source.rows.entries()) {
      expect(reviewed(row, index + 1)).toStrictEqual(legacy(row, index + 1));
    }
  });
});
