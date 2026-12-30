// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-128420225244432.mjs';
import { loadTableConverter } from './transform.mjs';

const metadata = { id: 'births', archiveItems: ['ЦДІАЛ-201-4а-146'] };

describe('parish births with godparents recorded as text', () => {
  it('joins the child surname and given name while retaining both parents and the source date after reordering', async () => {
    const header = columns.toReversed();
    const row = [
      '1',
      '16',
      '27.02.1785н',
      '',
      'Гурч',
      'Ян',
      'Гурч',
      'Ян',
      '',
      '',
      'Марія',
      '',
      'Кітляк Григорій та Ільницька Аполлонія',
    ].toReversed();
    const convert = await loadTableConverter({ header, rows: [row], metadata });
    const shared = {
      table_id: metadata.id,
      date: '1785-02-27',
      middle_name: null,
      relationship: null,
      archive_case: 'ЦДІАЛ-201-4а-146',
      page: null,
      note: null,
      attributes: {
        source_row: 1,
        '№': '1',
        '№хати': '16',
        'Дата (н)': '27.02.1785н',
        'Хрещені батьки': 'Кітляк Григорій та Ільницька Аполлонія',
      },
    };
    expect(convert(row, 1)).toStrictEqual({
      mentions: [
        { ...shared, role: 'дитина', surname: 'Гурч', given_name: 'Ян' },
        { ...shared, role: 'батько', surname: 'Гурч', given_name: 'Ян' },
        { ...shared, role: 'мати', surname: null, given_name: 'Марія' },
      ],
      unresolved: null,
    });
  });

  it('keeps absence readings without using them as names', async () => {
    const row = [
      '5',
      '8',
      '12.07.1792н',
      '',
      'нема прізвища',
      'Тимко',
      'невідомий',
      '',
      '',
      'нема прізвища',
      'Марія',
      '',
      'Бірдзак Василь та Ільницька Аполлонія',
    ];
    const convert = await loadTableConverter({
      header: columns,
      rows: [row],
      metadata,
    });
    const { mentions } = convert(row, 1);
    expect(
      mentions.map(({ role, surname, given_name }) => [
        role,
        surname,
        given_name,
      ]),
    ).toStrictEqual([
      ['дитина', null, 'Тимко'],
      ['мати', null, 'Марія'],
    ]);
    expect(mentions[0].attributes).toMatchObject({
      Прізвище: 'нема прізвища',
      'Прізвище тата': 'невідомий',
      'Прізвище мами': 'нема прізвища',
    });
  });

  it('keeps the hyphen and both listed children without duplicating their parents', async () => {
    const row = [
      '2',
      '33',
      '18.05.1797н',
      '',
      'Колосовський',
      'Ян-Петро і Антоній',
      'Клосковський',
      'Йосиф',
      '',
      'Дзвіноґродська',
      'Єлизавета',
      '(не Віноґродська)',
      "Клосковський Ян та Тур'янська Марія",
    ];
    const convert = await loadTableConverter({
      header: columns,
      rows: [row],
      metadata,
    });
    const { mentions } = convert(row, 78);
    expect(
      mentions.map(({ role, given_name }) => [role, given_name]),
    ).toStrictEqual([
      ['дитина', 'Ян-Петро'],
      ['дитина', 'Антоній'],
      ['батько', 'Йосиф'],
      ['мати', 'Єлизавета'],
    ]);
    expect(mentions[0].attributes["Ім'я дитини"]).toBe('Ян-Петро і Антоній');
    expect(mentions[3].attributes['Батьки мами']).toBe('(не Віноґродська)');
  });
});
