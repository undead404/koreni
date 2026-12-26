// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-277108267063081.mjs';
import { loadTableConverter } from './transform.mjs';

async function convert(values) {
  const header = columns.toReversed();
  const row = columns.map((_, index) => values[index] ?? '').toReversed();
  const metadata = { id: 'register', archiveItems: ['ДАОО-898-1а-67'] };
  const convertRow = await loadTableConverter({
    header,
    rows: [row],
    metadata,
  });
  return convertRow(row, 1);
}

describe('parish scans with a separate register year', () => {
  it('combines the event day and register year with reordered headings', async () => {
    const { mentions } = await convert({
      0: 'Народження',
      1: '1895',
      3: '4 Января',
      4: '5 Января',
      5: 'Доминикия',
      14: 'image_004.jpg',
    });
    expect(mentions[0]).toMatchObject({
      date: '1895-01-04',
      role: 'дитина',
      given_name: 'Доминикия',
      archive_case: 'ДАОО-898-1а-67',
      page: 'image_004.jpg',
      attributes: { Рік: '1895', 'Дата події': '4 Января' },
    });
  });

  it('prefers the explicit birth year and keeps the baptism year', async () => {
    const { mentions } = await convert({
      0: 'Народження',
      1: '1895',
      3: '9 Декабря 1894',
      4: '7 Января',
      5: 'Потапий',
    });
    expect(mentions[0]).toMatchObject({
      date: '1894-12-09',
      attributes: { Рік: '1895' },
    });
  });

  it('leaves both spouses undated when the year is missing', async () => {
    const { mentions } = await convert({
      0: 'Шлюб',
      3: '8 Января',
      5: 'Крестьянин села Борсуков Андрей Пантелеимонов Ивасев',
      6: 'Крестьянка села Борсуков Елена Михайлова Михайловская',
      7: '23',
      8: '18',
    });
    expect(mentions.map(({ date, role }) => [date, role])).toStrictEqual([
      [null, 'наречений'],
      [null, 'наречена'],
    ]);
  });

  it('retains duplicate flags even when written in the priest column', async () => {
    const flag = 'ДУБЛИКАТ: друге фото сторинки Грудня 1899';
    const { mentions, unresolved } = await convert({
      0: 'Смерть',
      3: '7 Декабря',
      5: 'того же села и крестьянина Никиты Кондратова дочь Мария',
      11: flag,
      14: 'image_229.jpg',
    });
    expect(mentions).toStrictEqual([]);
    expect(unresolved).toMatchObject({
      date: null,
      page: 'image_229.jpg',
      attributes: { [columns[11]]: flag },
    });
  });

  it.each(['[текст закритий]', 'Итого в Декабре месяце умерло: двое'])(
    'keeps %s unresolved',
    async (subject) => {
      const { unresolved } = await convert({ 0: 'Смерть', 5: subject });
      expect(unresolved.attributes[columns[5]]).toBe(subject);
    },
  );
});
