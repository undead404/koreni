// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns, createTableConverter } from './clusters/columns-277108267063081.mjs';

function convert(values) {
  const row = columns.map((_, index) => values[index] ?? '');
  return createTableConverter(columns.toReversed(), 'register')(row.toReversed(), 1);
}

describe('parish events with a separate year and scan', () => {
  it('combines reordered year and date cells for both spouses and retains their descriptions', () => {
    const groom = 'Села Борсуков крестьянин собс. Фома Евсевиев Чорный; первым браком.';
    const bride = 'Села Борсуков крестьянка собс. Мария Пантелеимонова Ивасечка; первым браком.';
    const { mentions } = convert({ 0: 'Шлюб', 1: '1885', 2: '1', 3: '13 Января', 5: groom, 6: bride });
    expect(mentions.map(({ role, given_name, middle_name, surname, date }) =>
      [role, given_name, middle_name, surname, date])).toStrictEqual([
      ['наречений', 'Фома', 'Евсевиев', 'Чорный', '1885-01-13'],
      ['наречена', 'Мария', 'Пантелеимонова', 'Ивасечка', '1885-01-13'],
    ]);
    expect(mentions[0].attributes[columns[5]]).toBe(groom);
    expect(mentions[1].attributes[columns[6]]).toBe(bride);
  });

  it('preserves an inserted extract with conflicting dates as unresolved', () => {
    const extract = 'Вклеєний документ: Иван, нар. 4, хрещ. 31 липня';
    const { unresolved } = convert({ 0: 'Народження', 1: '1894', 3: '4 Июня', 5: extract });
    expect(unresolved.attributes[columns[5]]).toBe(extract);
    expect(unresolved.attributes[columns[3]]).toBe('4 Июня');
  });

  it('keeps duplicate scans flagged in the clergy field and unnumbered summaries searchable', () => {
    const death = convert({ 0: 'Смерть', 5: 'дочь Анна', 11: 'ДУБЛИКАТ: друге фото' });
    const summary = convert({ 0: 'Шлюб', 2: '-', 5: 'Итого в течении месяца браков не было' });
    expect(death.mentions).toStrictEqual([]);
    expect(death.unresolved.attributes[columns[11]]).toBe('ДУБЛИКАТ: друге фото');
    expect(summary.unresolved.attributes[columns[5]]).toBe('Итого в течении месяца браков не было');
  });

  it('uses the death date and extracts only the child name', () => {
    const { mentions } = convert({
      0: 'Смерть', 1: '1885', 3: '11 Апреля', 4: '13 Апреля',
      5: 'Крестьянина собственника Игнатия Иоаннова Тысячнаго дочь Ксения.',
    });
    expect(mentions[0]).toMatchObject({ role: 'померла особа', given_name: 'Ксения', surname: null, date: '1885-04-11' });
  });
});
