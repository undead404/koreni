import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = [
  'Прізвище',
  "Ім'я",
  'По батькові',
  'Стан/звання',
  'Населений пункт',
  'Волость',
  'Повіт',
  'Губернія',
  'Роль у записі',
  'Подія',
  'Дата',
  'Рік',
  'Аркуш',
  'Примітка',
];

const [surname, given, middle, , , , , , role, event, date, year, , note] =
  columnReference(columns);

export const mapping = {
  people: [
    {
      primary: true,
      fields: {
        surname: [surname],
        given_name: [given],
        middle_name: [middle],
        role: [role],
      },
    },
  ],
  eventColumns: [event],
  dateColumns: [date, year],
  notes: [note],
};

export function createTableConverter(header, tableId) {
  return createConverter(header, mapping, tableId);
}
