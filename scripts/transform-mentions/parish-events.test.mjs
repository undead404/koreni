// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns as scanColumns, createTableConverter as createScanConverter } from './clusters/columns-101282515728984.mjs';
import { columns, createTableConverter } from './clusters/columns-10397761718052.mjs';
import { loadTableConverter } from './transform.mjs';

function convert(values) {
  const row = columns.map((_, index) => values[index] ?? '');
  return createTableConverter(columns.toReversed(), 'register')(row.toReversed(), 1);
}

describe('mixed parish events', () => {
  it('keeps parents as context and uses the birth date even with reordered headings', () => {
    const parents = 'Дорофей Димитриев Асаулик и законная жена его Евфимия Илиева';
    const result = convert({ 0: 'Народження', 2: '22 Ноября 1882', 3: '9 Января', 4: 'Филимон', 5: parents });
    expect(result.mentions).toHaveLength(1);
    expect(result.mentions[0]).toMatchObject({
      date: '1882-11-22', role: 'дитина', given_name: 'Филимон', surname: null,
      attributes: { [columns[5]]: parents, [columns[3]]: '9 Января' },
    });
  });

  it('separates spouses and preserves the alternative surname in the description', () => {
    const bride = 'Села Борсуков крестьянка собственница Мария Иоаннова Бурбелочка (Бурбела); первым браком.';
    const { mentions } = convert({
      0: 'Шлюб', 2: '30 Января', 4: 'Крестьянин собственник Иаков Евтихиев Дудник; первым браком.',
      5: bride, 6: '22', 7: '20',
    });
    expect(mentions.map(({ role, given_name, middle_name, surname, date }) =>
      [role, given_name, middle_name, surname, date])).toStrictEqual([
      ['наречений', 'Иаков', 'Евтихиев', 'Дудник', null],
      ['наречена', 'Мария', 'Иоаннова', 'Бурбелочка', null],
    ]);
    expect(mentions[1].attributes).toHaveProperty([columns[5]], bride);
    expect(mentions[1].attributes).toHaveProperty([columns[7]], '20');
    expect(mentions[0].attributes).not.toHaveProperty([columns[7]]);
  });

  it('does not assign the father’s name to a deceased daughter', () => {
    const deceased = 'Крестьянина соб. Феодора Иоаннова Бурбелы дочь Елена';
    const { mentions } = convert({ 0: 'Смерть', 4: deceased, 9: 'от дифтерита' });
    expect(mentions[0]).toMatchObject({
      role: 'померла особа', given_name: 'Елена', middle_name: null, surname: null,
      attributes: { [columns[4]]: deceased, [columns[9]]: 'от дифтерита' },
    });
  });

  it('retains unknown event types as unresolved', () => {
    expect(convert({ 0: 'Інше', 4: 'Елена' }).unresolved.attributes[columns[4]]).toBe('Елена');
  });
});

describe('parish events with a scan filename', () => {
  function scanRow(event, subject, scan) {
    const header = scanColumns.toReversed();
    return header.map((heading) => {
      if (heading === 'Подія') return event;
      if (heading === 'Скан (зображення)') return scan;
      if (heading === 'Особа (дитина / наречений / померлий)') return subject;
      return '';
    });
  }

  function convertScan(...values) {
    return createScanConverter(scanColumns.toReversed(), 'register')(scanRow(...values), 1);
  }

  it('retains the scan and the uncertain reading of a deceased child', () => {
    const subject = 'Отставнаго солдата Феодосия Софрониева Кицука сын Прокопий (?)';
    const { mentions } = convertScan('Смерть', subject, 'image_088.jpg');
    expect(mentions).toHaveLength(1);
    expect(mentions[0]).toMatchObject({
      role: 'померла особа', given_name: null, surname: null,
      attributes: {
        'Особа (дитина / наречений / померлий)': subject,
        'Скан (зображення)': 'image_088.jpg',
        mapping_status: 'name-as-written',
      },
    });
  });

  it('does not carry a death scan into a birth without a scan', async () => {
    const header = scanColumns.toReversed();
    const rows = [scanRow('Смерть', 'дочь Елена', 'image_087.jpg'), scanRow('Народження', 'Анна', '')];
    const convertRow = await loadTableConverter({ header, rows, metadata: { id: 'register' } });
    expect(convertRow(rows[0], 1).mentions[0].page).toBe('image_087.jpg');
    expect(convertRow(rows[1], 2).mentions[0].page).toBeNull();
  });

  it('keeps a doubtful birth name searchable as written', () => {
    const { unresolved } = convertScan('Народження', 'Иерасий (?)', '');
    expect(unresolved.attributes['Особа (дитина / наречений / померлий)']).toBe('Иерасий (?)');
  });
});
