import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = ['Номер двору', 'Прізвище'];
const [household, surname] = columnReference(columns);

const mapping = {
  people: [{ fields: { surname: [surname] }, attributes: [household] }],
};

export function createTableConverter(header, tableId) {
  const surnameLabel = header[columnReference(header).indexOf(surname)];
  const convert = createConverter(header, mapping, tableId);

  return (row, sourceRow) => {
    const result = convert(row, sourceRow);
    // Keep repeated entries and parenthetical readings exactly as indexed.
    result.mentions = result.mentions.flatMap((mention) => {
      const names = mention.surname
        ?.split(',')
        .map((name) => name.trim())
        .filter(Boolean);
      if (!names || names.length < 2) return [mention];
      return names.map((name) => ({
        ...mention,
        surname: name,
        attributes: { ...mention.attributes, [surnameLabel]: mention.surname },
      }));
    });
    return result;
  };
}
