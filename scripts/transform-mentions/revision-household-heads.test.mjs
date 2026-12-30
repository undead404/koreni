// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-281270196358231.mjs';
import { loadTableConverter } from './transform.mjs';

const metadata = { id: 'heads', archiveItems: ['ДАЖО-118-2д-263'] };

describe('revision register household heads', () => {
  it('distinguishes an age from a year and a patronymic from a missing surname', async () => {
    const row = ['23', 'Севастьян Осипов', '3'];
    const convert = await loadTableConverter({
      header: columns.toReversed(),
      rows: [row],
      metadata,
    });
    expect(convert(row, 3)).toStrictEqual({
      mentions: [
        {
          table_id: metadata.id,
          role: 'голова двору',
          given_name: 'Севастьян',
          middle_name: 'Осипов',
          surname: null,
          date: null,
          relationship: null,
          note: null,
          archive_case: 'ДАЖО-118-2д-263',
          page: null,
          attributes: {
            source_row: 3,
            'Номер двору': '3',
            'Господар(ка) двору': 'Севастьян Осипов',
            'Вік 1795': '23',
          },
        },
      ],
      unresolved: null,
    });
  });

  it.each([
    ['зять Иван Михайлов Тарковский', 'зять', 'Иван', 'Тарковский'],
    ['товарищ Иван Иванов Чумак', 'товарищ', 'Иван', 'Чумак'],
    ['зятя товарищ Яким Кирилов Г…', 'зятя товарищ', null, null],
  ])(
    'retains the household qualifier in %s without guessing missing letters',
    async (written, role, given, surname) => {
      const row = ['10', written, '30'];
      const convert = await loadTableConverter({
        header: columns,
        rows: [row],
        metadata,
      });
      const [mention] = convert(row, 1).mentions;
      expect(mention.role).toBe(role);
      expect(mention.given_name).toBe(given);
      expect(mention.surname).toBe(surname);
      expect(mention.attributes['Господар(ка) двору']).toBe(written);
    },
  );
});
