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
  const references = columnReference(header);
  const birthIndex = references.indexOf(birth);
  const parentNames = [
    fatherSurname,
    fatherGiven,
    motherSurname,
    motherGiven,
  ].map((key) => references.indexOf(key));
  const convert = createConverter(header, mapping, tableId);

  return (row, sourceRow) => {
    // The register can mark either or both parts of a parent’s name as absent.
    const missing = parentNames.filter((index) =>
      /^(?:нема|без прізвища|без імені)$/iu.test(row[index].trim()),
    );
    const result = convert(
      missing.length > 0
        ? row.map((value, index) => (missing.includes(index) ? '' : value))
        : row,
      sourceRow,
    );
    const records = result.unresolved ? [result.unresolved] : result.mentions;
    if (missing.length > 0) {
      const original = Object.fromEntries(
        missing.map((index) => [header[index], row[index]]),
      );
      for (const record of records) {
        record.attributes = { ...record.attributes, ...original };
      }
    }
    // The birth marker follows the year. Keep the original value in the attributes.
    const written = row[birthIndex].trim();
    if (written.endsWith('н')) {
      const date = normalizeDate(written.slice(0, -1));

      for (const record of records) {
        record.date = date;
      }
    }
    return result;
  };
}
