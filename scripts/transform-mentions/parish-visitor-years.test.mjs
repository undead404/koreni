// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-93442269514588.mjs';
import { loadTableConverter } from './transform.mjs';

describe('parish visitors with a separate year and no volost', () => {
  it.each([
    ['?', '1880', '1880'],
    ['травень?', '1887?', null],
  ])(
    'preserves the original date %s and year %s after reordering',
    async (date, year, expected) => {
      const header = columns.toReversed();
      const row = [
        'Рогачевский',
        'Шмуль-Герш',
        '',
        'мещанин',
        'Александровск (город)',
        '',
        'Екатеринославская',
        'батько',
        'народження',
        date,
        year,
        '1 зв.',
        "им'я дружини не прочитано",
      ].toReversed();
      const metadata = { id: 'visitors', archiveItems: ['ДАДнО-193-3-215'] };
      const convert = await loadTableConverter({
        header,
        rows: [row],
        metadata,
      });
      expect(convert(row, 1)).toStrictEqual({
        mentions: [
          {
            table_id: metadata.id,
            surname: 'Рогачевский',
            given_name: 'Шмуль-Герш',
            middle_name: null,
            role: 'батько',
            relationship: null,
            date: expected,
            archive_case: 'ДАДнО-193-3-215',
            page: '1 зв.',
            note: "им'я дружини не прочитано",
            attributes: {
              source_row: 1,
              'Стан/звання': 'мещанин',
              'Населений пункт': 'Александровск (город)',
              Губернія: 'Екатеринославская',
              Подія: 'народження',
              Дата: date,
              Аркуш: '1 зв.',
              ...(expected === null && { Рік: year }),
            },
          },
        ],
        unresolved: null,
      });
    },
  );
});
