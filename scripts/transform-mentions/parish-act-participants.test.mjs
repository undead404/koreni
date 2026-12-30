// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-2195100604496.mjs';
import { loadTableConverter } from './transform.mjs';

const metadata = { id: 'acts', archiveItems: ['ДАЖО-1-74-57'] };

describe('individual participants in parish acts', () => {
  it('keeps the role, age and note with the participant after reordering', async () => {
    const header = columns.toReversed();
    const row = [
      'Савчук',
      'Наталия',
      'Данилова',
      'шлюб',
      'наречена',
      '16',
      '15.01.1806',
      'дочь Даниила Климового',
    ].toReversed();
    const convert = await loadTableConverter({ header, rows: [row], metadata });
    expect(convert(row, 1)).toStrictEqual({
      mentions: [
        {
          table_id: metadata.id,
          surname: 'Савчук',
          given_name: 'Наталия',
          middle_name: 'Данилова',
          role: 'наречена',
          relationship: null,
          date: '1806-01-15',
          archive_case: 'ДАЖО-1-74-57',
          page: null,
          note: 'дочь Даниила Климового',
          attributes: {
            source_row: 1,
            'Тип акту': 'шлюб',
            Вік: '16',
            'Дата події': '15.01.1806',
          },
        },
      ],
      unresolved: null,
    });
  });

  it('keeps a parent’s role distinct from the deceased person in the same act', async () => {
    const rows = [
      [
        'Чухим',
        'Василий',
        'Павлов',
        'смерть',
        'померла особа',
        '1',
        '23.12.1806',
        '',
      ],
      [
        'Чухим',
        'Павло',
        'Стефанов',
        'смерть',
        'батько померлої особи',
        '',
        '23.12.1806',
        '',
      ],
    ];
    const convert = await loadTableConverter({
      header: columns,
      rows,
      metadata,
    });
    expect(
      rows.map((row, index) => convert(row, index + 1).mentions[0].role),
    ).toStrictEqual(['померла особа', 'батько померлої особи']);
  });
});
