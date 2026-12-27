// @vitest-environment node
import { expect, it } from 'vitest';

import { loadTableConverter } from './transform.mjs';

const metadata = { id: 'example', tableLocale: 'ru' };

it('maps register participants without an entry number in reordered columns', async () => {
  const header = [
    'Примітка',
    'Аркуш',
    'Дата',
    'Подія',
    'Роль у записі',
    'Губернія',
    'Повіт',
    'Волость',
    'Населений пункт',
    'Стан/звання',
    'По батькові',
    "Ім'я",
    'Прізвище',
  ];
  const convert = await loadTableConverter({ header, rows: [], metadata });
  const note = 'Записано «крестьянина Матвея Баево дочь Елена»';
  const row = [
    note,
    '9',
    '?.01',
    'народження',
    'хрещена',
    'Калужская',
    'Перемышльский',
    '',
    '',
    'крестьянка',
    'Матвеевна',
    'Елена',
    'Баева',
  ];
  expect(convert(row, 3)).toStrictEqual({
    mentions: [
      {
        table_id: metadata.id,
        surname: 'Баева',
        given_name: 'Елена',
        middle_name: 'Матвеевна',
        role: 'хрещена',
        relationship: null,
        date: null,
        page: '9',
        archive_case: null,
        note,
        attributes: {
          source_row: 3,
          'Стан/звання': 'крестьянка',
          Повіт: 'Перемышльский',
          Губернія: 'Калужская',
          Подія: 'народження',
          Дата: '?.01',
          Аркуш: '9',
        },
      },
    ],
    unresolved: null,
  });
});
