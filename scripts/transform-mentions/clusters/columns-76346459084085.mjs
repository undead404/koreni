import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

// These selected participants can come from unrelated entries on distant folios.
export const shouldInheritPage = false;
export const columns = [
  'Прізвище',
  "Ім'я",
  'По батькові',
  'Стан/звання',
  'Роль у записі',
  'Подія',
  'Опис',
  'Справа',
  'Роки справи',
  'Церква',
  'Прочитання прізвища',
  'Текст запису (машинне розпізнавання, не звірено)',
];
const [surname, given, middle, , role, event, , , , , , text] =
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
  // Роки справи describes the volume, not an individual event.
  dateColumns: [],
  notes: [text],
};

export function createTableConverter(header, tableId) {
  return createConverter(header, mapping, tableId);
}
