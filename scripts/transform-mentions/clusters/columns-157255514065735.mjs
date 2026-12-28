import { createConverter, normalizeDate } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = [
  '№',
  '№хати',
  'Дата (н)',
  'Дата (ш)',
  'Дата (с)',
  'Прізвище',
  "Ім'я дитини",
  'Прізвище тата',
  "Ім'я тата",
  'Батьки тата',
  'Прізвище мами',
  "Ім'я мами",
  'Батьки мами',
  'Парох',
  'Архів',
];

const [
  ,
  ,
  birth,
  ,
  ,
  surname,
  given,
  fatherSurname,
  fatherGiven,
  paternal,
  motherSurname,
  motherGiven,
  maternal,
] = columnReference(columns);

const mapping = {
  people: [
    {
      role: 'дитина',
      primary: true,
      fields: { surname: [surname], given_name: [given] },
    },
    {
      role: 'батько',
      fields: { surname: [fatherSurname], given_name: [fatherGiven] },
      attributes: [paternal],
    },
    {
      role: 'мати',
      fields: { surname: [motherSurname], given_name: [motherGiven] },
      attributes: [maternal],
    },
  ],
  dateColumns: [birth],
};

export function createTableConverter(header, tableId) {
  const birthIndex = columnReference(header).indexOf(birth);
  const convert = createConverter(header, mapping, tableId);

  return (row, sourceRow) => {
    const result = convert(row, sourceRow);
    // The birth marker follows the year. Keep the original value in the attributes.
    const written = row[birthIndex].trim();
    if (written.endsWith('н')) {
      const date = normalizeDate(written.slice(0, -1));
      const records = result.unresolved ? [result.unresolved] : result.mentions;
      for (const record of records) {
        record.date = date;
      }
    }
    return result;
  };
}
