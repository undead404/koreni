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
  'Примітки',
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
  ,
  ,
  notes,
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
  notes: [notes],
};

// Zeroes mark unknown components. A day without a month can only be indexed by year.
function birthDate(value) {
  const written = value.trim().replace(/н$/iu, '');
  const parts = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/u.exec(written);
  if (!parts) return normalizeDate(written);
  const [, day, month, year] = parts;
  if (month === '00') return normalizeDate(year);
  if (day === '00') return normalizeDate(year + '-' + month);
  return normalizeDate(written);
}

export function createTableConverter(header, tableId) {
  const birthIndex = columnReference(header).indexOf(birth);
  const convert = createConverter(header, mapping, tableId);

  return (row, sourceRow) => {
    const result = convert(row, sourceRow);
    const date = birthDate(row[birthIndex]);
    const records = result.unresolved ? [result.unresolved] : result.mentions;
    for (const record of records) {
      record.date = date;
    }
    return result;
  };
}
