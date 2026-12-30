// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-107615574795172.mjs';
import { loadTableConverter } from './transform.mjs';

const metadata = { id: 'births', archiveItems: ['ЦДІАЛ-201-4а-1663'] };

describe('parish births with notes and zero date components', () => {
  it.each([
    ['00.00.1787н', '1787'],
    ['01.00.1788н', '1788'],
    ['00.12.1790н', '1790-12'],
    ['26.04.1787н', '1787-04-26'],
  ])(
    'keeps the original %s while indexing the available precision',
    async (written, expected) => {
      const row = [
        '1',
        '59',
        written,
        '',
        '',
        'Калинич',
        'Анастасія',
        'Калинич',
        'Тимотей',
        '',
        'Дружбяк',
        'Пелагія',
        '',
        '',
        'ЦДІАЛ 201/4а/1663',
        '',
      ];
      const convert = await loadTableConverter({
        header: columns,
        rows: [row],
        metadata,
      });
      const { mentions } = convert(row, 1);
      expect(
        mentions.map(({ date, attributes }) => [date, attributes['Дата (н)']]),
      ).toStrictEqual([
        [expected, written],
        [expected, written],
        [expected, written],
      ]);
    },
  );

  it('retains the shared note and keeps the maternal origin with the mother after reordering', async () => {
    const header = columns.toReversed();
    const row = [
      '9',
      '11',
      '04.11.1788н',
      '',
      '',
      'Денькович',
      'Григорій',
      'Денькович',
      'Андрій',
      '',
      '_',
      'Тетяна?',
      '(з села Синьовидне ?)',
      '',
      'ЦДІАЛ 201/4а/1663',
      '(Танька чи Фецька?)',
    ].toReversed();
    const convert = await loadTableConverter({ header, rows: [row], metadata });
    const shared = {
      table_id: metadata.id,
      date: '1788-11-04',
      middle_name: null,
      relationship: null,
      archive_case: 'ЦДІАЛ-201-4а-1663',
      page: null,
      note: '(Танька чи Фецька?)',
    };
    const attributes = {
      source_row: 9,
      '№': '9',
      '№хати': '11',
      'Дата (н)': '04.11.1788н',
      Архів: 'ЦДІАЛ 201/4а/1663',
    };
    expect(convert(row, 9)).toStrictEqual({
      mentions: [
        {
          ...shared,
          role: 'дитина',
          surname: 'Денькович',
          given_name: 'Григорій',
          attributes,
        },
        {
          ...shared,
          role: 'батько',
          surname: 'Денькович',
          given_name: 'Андрій',
          attributes,
        },
        {
          ...shared,
          role: 'мати',
          surname: null,
          given_name: 'Тетяна?',
          attributes: {
            ...attributes,
            'Прізвище мами': '_',
            'Батьки мами': '(з села Синьовидне ?)',
          },
        },
      ],
      unresolved: null,
    });
  });
});
