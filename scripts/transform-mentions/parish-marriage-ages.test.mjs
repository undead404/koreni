// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-178193247520793.mjs';
import { loadTableConverter } from './transform.mjs';

const metadata = {
  id: 'marriages',
  archiveItems: ['ДАЖО-1-75-59', 'ДАЖО-1-75-62'],
};

describe('marriages with a written description and age for each spouse', () => {
  it('associates each age with its spouse after reordering the headings', async () => {
    const header = columns.toReversed();
    const row = [
      '10.11.1891',
      'Никита Трофимов Белый',
      '25',
      'Иулиания Исидорова Кузьмич',
      '18',
    ].toReversed();
    const convert = await loadTableConverter({ header, rows: [row], metadata });
    const shared = {
      date: '1891-11-10',
      table_id: metadata.id,
      relationship: null,
      note: null,
      archive_case: null,
      page: null,
    };
    expect(convert(row, 1)).toStrictEqual({
      mentions: [
        {
          ...shared,
          role: 'наречений',
          surname: 'Белый',
          given_name: 'Никита',
          middle_name: 'Трофимов',
          attributes: {
            source_row: 1,
            'Дата вінчання': '10.11.1891',
            Наречений: 'Никита Трофимов Белый',
            'Вік нареченого': '25',
          },
        },
        {
          ...shared,
          role: 'наречена',
          surname: 'Кузьмич',
          given_name: 'Иулиания',
          middle_name: 'Исидорова',
          attributes: {
            source_row: 1,
            'Дата вінчання': '10.11.1891',
            Наречена: 'Иулиания Исидорова Кузьмич',
            'Вік нареченої': '18',
          },
        },
      ],
      unresolved: null,
    });
  });

  it('keeps descriptions naming parents intact without assigning their names to spouses', async () => {
    const groom = 'Деревни Барбаровки Симеон Даниила Мартинюка сын';
    const bride = 'Девица Мария умершаго Григория Кармазына дочь';
    const row = ['22.01.1839', groom, '20', bride, '20'];
    const convert = await loadTableConverter({
      header: columns,
      rows: [row],
      metadata,
    });
    const { mentions } = convert(row, 1);
    expect(
      mentions.map(({ role, surname, given_name, middle_name, attributes }) => [
        role,
        surname,
        given_name,
        middle_name,
        attributes.mapping_status,
        attributes[role === 'наречений' ? 'Наречений' : 'Наречена'],
      ]),
    ).toStrictEqual([
      ['наречений', null, null, null, 'name-as-written', groom],
      ['наречена', null, null, null, 'name-as-written', bride],
    ]);
  });
});
