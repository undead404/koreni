// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-75926594102475.mjs';
import { loadTableConverter } from './transform.mjs';

describe('parish acts with a spaced patronymic heading', () => {
  it('distinguishes the numbered witness from the groom after reordering columns', async () => {
    const header = columns.toReversed();
    const rows = [
      [
        'Новак',
        'Стефан',
        'Казмиров',
        'шлюб',
        'наречений',
        '25',
        '02.02.1881',
        'крестьянин села Котелянки',
      ],
      [
        'Мартынюк',
        'Емилиян',
        'Никифоров ',
        'шлюб',
        'поручитель 4',
        '',
        '02.02.1881',
        '',
      ],
    ].map((row) => row.toReversed());
    const metadata = { id: 'acts', archiveItems: ['ДАЖО-1-91-86'] };
    const convert = await loadTableConverter({ header, rows, metadata });
    const shared = {
      table_id: metadata.id,
      relationship: null,
      date: '1881-02-02',
      archive_case: 'ДАЖО-1-91-86',
      page: null,
    };
    expect(
      rows.flatMap((row, index) => convert(row, index + 1).mentions),
    ).toStrictEqual([
      {
        ...shared,
        surname: 'Новак',
        given_name: 'Стефан',
        middle_name: 'Казмиров',
        role: 'наречений',
        note: 'крестьянин села Котелянки',
        attributes: {
          source_row: 1,
          'Тип акту': 'шлюб',
          Вік: '25',
          'Дата події': '02.02.1881',
        },
      },
      {
        ...shared,
        surname: 'Мартынюк',
        given_name: 'Емилиян',
        middle_name: 'Никифоров',
        role: 'поручитель 4',
        note: null,
        attributes: {
          source_row: 2,
          'Тип акту': 'шлюб',
          'Дата події': '02.02.1881',
        },
      },
    ]);
  });
});
