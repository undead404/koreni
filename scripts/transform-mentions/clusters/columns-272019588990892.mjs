import { createConverter, normalizeDate } from '../convert-row.mjs';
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
  'Дата події',
  'Справа',
  'Аркуш',
  'Роки справи',
  'Прочитання прізвища',
  'Текст запису (машинне розпізнавання, не звірено)',
];
const [surname, given, middle, , role, event, date, , , , , text] =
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
  dateColumns: [date],
  notes: [text],
};

export function createTableConverter(header, tableId) {
  const convert = createConverter(header, mapping, tableId);
  const dateIndex = columnReference(header).indexOf(date);
  return (row, sourceRow) => {
    const result = convert(row, sourceRow);
    const monthYear = /^(\d{1,2})\.(\d{4})$/u.exec(row[dateIndex]?.trim());
    if (monthYear) {
      const records = result.unresolved ? [result.unresolved] : result.mentions;
      for (const record of records) {
        record.date = normalizeDate(monthYear[2] + '-' + monthYear[1]);
      }
    }
    return result;
  };
}
