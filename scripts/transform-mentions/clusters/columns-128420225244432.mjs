import { createConverter, normalizeDate } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = [
  '№',
  '№хати',
  'Дата (н)',
  'Дата (ш)',
  'Прізвище',
  "Ім'я дитини",
  'Прізвище тата',
  "Ім'я тата",
  'Батьки тата',
  'Прізвище мами',
  "Ім'я мами",
  'Батьки мами',
  'Хрещені батьки',
];

const [
  ,
  ,
  birth,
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
};

export function createTableConverter(header, tableId) {
  const references = columnReference(header);
  const birthIndex = references.indexOf(birth);
  const nameIndices = [
    surname,
    given,
    fatherSurname,
    fatherGiven,
    motherSurname,
    motherGiven,
  ].map((key) => references.indexOf(key));
  const convert = createConverter(header, mapping, tableId);

  return (row, sourceRow) => {
    const values = [...row];
    const original = {};
    const missing = nameIndices.filter((index) =>
      /^(?:невідомий|нема прізвища)$/iu.test(row[index].trim()),
    );
    for (const index of missing) {
      original[header[index]] = row[index];
      values[index] = '';
    }

    const result = convert(values, sourceRow);
    const date = normalizeDate(row[birthIndex].trim().replace(/н$/iu, ''));
    const records = result.unresolved ? [result.unresolved] : result.mentions;
    for (const record of records) {
      record.date = date;
      Object.assign(record.attributes, original);
    }

    // Some births list two children together. Keep the original reading with each name.
    result.mentions = result.mentions.flatMap((mention) => {
      if (mention.role !== 'дитина' || !mention.given_name?.includes(' і '))
        return [mention];
      return mention.given_name.split(' і ').map((name) => ({
        ...mention,
        given_name: name,
        attributes: {
          ...mention.attributes,
          [header[references.indexOf(given)]]: mention.given_name,
        },
      }));
    });
    return result;
  };
}
