import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = [
  'Прізвище',
  "Ім'я",
  'По батькові',
  'Тип акту',
  'Роль',
  'Вік',
  'Дата події',
  'Примітка',
];

const [surname, given, middle, event, role, age, date, note] =
  columnReference(columns);

const mapping = {
  people: [
    {
      primary: true,
      fields: {
        surname: [surname],
        given_name: [given],
        middle_name: [middle],
        role: [role],
      },
      attributes: [age],
    },
  ],
  dateColumns: [date],
  notes: [note],
  eventColumns: [event],
};

export function createTableConverter(header, tableId) {
  return createConverter(header, mapping, tableId);
}
