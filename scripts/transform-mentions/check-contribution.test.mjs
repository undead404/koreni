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
  it('keeps Novoukrainka participants separate and dates them by event', async () => {
    const id = '1841-1848-novoukrainka-pokrovy-dakro-139-1-1';
    const header = [
      'Рік', 'Подія', 'Дата події', 'Дата акту', 'Номер запису', 'Роль', 'Прізвище', "Ім'я",
      'По батькові', 'Стать', 'Вік/дата', 'Стан', 'Сімейний стан', 'Сумнів', 'Примітка',
      'Скан (зображення)', 'Текст запису',
    ];
    const source = { ...table(header, []), metadata: { id, tableLocale: 'ru' } };
    const convert = await loadTableConverter(source, matchReviewedLayout(source));
    const birth = ['1841', 'Народження', '1841-12-06', '1841-12-08', 'ж27'];
    const child = convert([...birth, 'Основна', '', 'Анна', '', 'Ж', '', '', '', '', 'note: Почерк трудночитаемый.', 'image_016', ''], 4);
    expect(child.mentions).toMatchObject([{
      date: '1841-12-06', page: 'image_016', role: null, given_name: 'Анна', surname: null, note: 'note: Почерк трудночитаемый.',
      attributes: { 'Роль': 'Основна', 'Дата акту': '1841-12-08', 'Подія': 'Народження', 'Скан (зображення)': 'image_016' },
    }]);
    const father = convert([...birth, 'Батько', '', '', 'Стефан', 'Ч', '', '', '', 'читання:  Стефан(?) ', '', 'image_016', ''], 5);
    expect(father.mentions).toMatchObject([{ role: 'батько', given_name: null, middle_name: 'Стефан' }]);
    const unnamed = convert(['1841', 'Народження', '1841-12-16', '1841-12-17', 'ч20', 'Батько', '', '', '', '', '', '', '', '', '', '', ''], 10);
    expect(unnamed.mentions).toEqual([]);
    expect(unnamed.unresolved.attributes).toMatchObject({ source_row: 10, 'Роль': 'Батько' });
  });

  it('prefers folios, carries them through blanks, and resets them on a case change', async () => {
    const header = [...surnameAndConfession, 'Архівна справа', 'Аркуш', 'Скан'];
    const rows = [
      ['A', '', '384-12-469', '17/34', 'image_021'],
      ['', '', '', '', ''],
      ['B', '', '', '', ''],
      ['C', '', '384-12-467', '', ''],
      ['D', '', '', '', 'image_022'],
    ];
    const source = { ...table(header, rows), metadata: { ...metadata, archiveItems: ['ДАКО-384-12-467', 'ДАКО-384-12-469'] } };
    const layout = reviewedLayouts.find(({ id }) => id === 'surname-and-confession');
    const convert = await loadTableConverter(source, { layout });
    expect(convert(rows[2], 3).mentions[0]).toMatchObject({ archive_case: 'ДАКО-384-12-469', page: '17/34' });
    expect(convert(rows[1], 2)).toStrictEqual({ mentions: [], unresolved: null });
    expect(convert(rows[3], 4).mentions[0]).toMatchObject({ archive_case: 'ДАКО-384-12-467', page: null });
    expect(convert(rows[4], 5).mentions[0]).toMatchObject({ archive_case: 'ДАКО-384-12-467', page: 'image_022' });
  });

  it('resolves partial case codes and embedded folios without inventing pages', async () => {
    const rows = [
      ['K', '', '1', ''],
      ['M', '', '2', 'https://example.org/folder/30'],
      ['N', '', '', 'https://example.org/scan.jpg'],
    ];
    const layout = reviewedLayouts.find(({ id }) => id === 'surname-and-confession');
    const source = {
      ...table([...surnameAndConfession, 'Справа', 'URL'], rows),
      metadata: { ...metadata, archiveItems: ['ДАКО-384-12-'] },
    };
    const convert = await loadTableConverter(source, { layout });
    expect(convert(rows[0], 1).mentions[0]).toMatchObject({ archive_case: 'ДАКО-384-12-1', page: null });
    expect(convert(rows[1], 2).mentions[0]).toMatchObject({ archive_case: 'ДАКО-384-12-2', page: null });
    expect(convert(rows[2], 3).mentions[0]).toMatchObject({ archive_case: 'ДАКО-384-12-2', page: 'https://example.org/scan.jpg' });
    const input = ['K', '', 'ДАЛО ф.Р-3229, о.4, с.58, арк.51'];
    const cited = await loadTableConverter(table([...surnameAndConfession, 'Джерело'], [input]), { layout });
    expect(cited(input, 1).mentions[0]).toMatchObject({ archive_case: 'ДАЛО ф.Р-3229, о.4, с.58', page: '51' });
  });

  it('combines an inventory and suffixed file number with the archive and fund', async () => {
    const header = [...surnameAndConfession, 'Опись', 'Номер дела', 'К-во лист.'];
    const rows = [['K', '', '21', '1-П', '70']];
    const source = { ...table(header, rows), metadata: { ...metadata, archiveItems: ['ДАКрО-П5907-2р-'] } };
    const layout = reviewedLayouts.find(({ id }) => id === 'surname-and-confession');
    const convert = await loadTableConverter(source, { layout });
    expect(convert(rows[0], 1).mentions[0]).toMatchObject({ archive_case: 'ДАКрО-П5907-21-1-П', page: null });
  });

  it('skips empty rows and reports missing pages and people by original row number', async () => {
    const rows = [['Surname', ''], [' ', ''], ['', 'Confession']];
    const { details } = await checkContribution(table(surnameAndConfession, rows));
    expect(details).toContain('2 source rows · 1 mention · 1 unresolved row');
    expect(details).toContain('1 blank row skipped');
    expect(details).toContain('Page references: 0/2');
    expect(details).toContain('source rows 1, 3');
    expect(details).toContain('source rows 3.');
  });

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
    const header = ['role', 'surname', 'given_name', 'middle_name', 'relationship', 'date', 'archive_case', 'page', 'note'];
    const row = ['witness', 'Koval', 'Olena', '', '', '1856-03-01', 'A-1-2-3', '5', 'Folio 5'];
    const source = table(header, [row]);
    expect(await checkContribution(source)).toStrictEqual({
      status: 'standard', details: expect.stringContaining('Archive cases: 1/1 · Page references: 1/1'),
    });
    const convert = await loadTableConverter(source);
    expect(convert(row, 1).mentions).toStrictEqual([{
      table_id: metadata.id, surname: 'Koval', given_name: 'Olena', middle_name: null, date: '1856-03-01',
      archive_case: 'A-1-2-3', page: '5', role: 'witness', relationship: null, note: 'Folio 5', attributes: { source_row: 1 },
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
      const expected = legacy(row, index + 1);
      const records = expected.unresolved ? [expected.unresolved] : expected.mentions;
      for (const record of records) {
        record.page = null;
        record.archive_case = source.metadata.archiveItems?.[0] ?? null;
      }
      expect(reviewed(row, index + 1)).toStrictEqual(expected);
    }
  });
});
