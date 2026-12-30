// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-236332355577306.mjs';
import { loadTableConverter } from './transform.mjs';

const metadata = { id: 'visitors', archiveItems: ['ДАДнО-193-3-664'] };

describe('numbered parish visitor entries', () => {
  it('keeps the entry number separate from the page with reordered headings', async () => {
    const header = columns.toReversed();
    const row = [
      'Баримовцова',
      'Мелания',
      'Прокопова',
      '',
      '',
      '',
      '',
      '',
      'наречена',
      'шлюб',
      '11.01',
      '1904',
      '110 зв.',
      '3',
      '27 р.',
    ].toReversed();
    const convert = await loadTableConverter({ header, rows: [row], metadata });
    expect(convert(row, 1)).toStrictEqual({
      mentions: [
        {
          table_id: metadata.id,
          surname: 'Баримовцова',
          given_name: 'Мелания',
          middle_name: 'Прокопова',
          role: 'наречена',
          relationship: null,
          date: '1904-01-11',
          archive_case: 'ДАДнО-193-3-664',
          page: '110 зв.',
          note: '27 р.',
          attributes: {
            source_row: 1,
            Подія: 'шлюб',
            Дата: '11.01',
            Рік: '1904',
            Аркуш: '110 зв.',
            '№ запису': '3',
          },
        },
      ],
      unresolved: null,
    });
  });

  it.each([
    ['30.12.1903 (хрещ. 1.01.1904)', '1903-12-30'],
    ['13 лютого', '1904-02-13'],
    ['6?.10 (хрещ. 10.10)', '1904'],
  ])(
    'uses the primary event in %s without guessing uncertain days',
    async (date, expected) => {
      const row = [
        'Запорожанина',
        'Мелания?',
        '',
        '',
        '',
        '',
        '',
        '',
        'мати',
        'народження',
        date,
        '1904',
        '84 зв.',
        '',
        '',
      ];
      const convert = await loadTableConverter({
        header: columns,
        rows: [row],
        metadata,
      });
      expect(convert(row, 1).mentions[0].date).toBe(expected);
    },
  );
});
