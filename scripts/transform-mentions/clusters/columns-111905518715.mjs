import { createConverter, meaningful } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = ['Номер двору', 'Прізвище'];
const [household, surname] = columnReference(columns);

const mapping = {
  people: [{ fields: { surname: [surname] }, attributes: [household] }],
};

export function createTableConverter(header, tableId) {
  const surnameIndex = columnReference(header).indexOf(surname);
  const convert = createConverter(header, mapping, tableId);

  return (row, sourceRow) => {
    const original = row[surnameIndex];
    if (!original?.includes(',')) return convert(row, sourceRow);

    // Keep repeated surnames and parenthetical readings, skipping placeholders.
    const names = original
      .split(',')
      .map((name) => meaningful(name))
      .filter(Boolean);
    if (names.length === 0) {
      const result = convert(row.with(surnameIndex, ''), sourceRow);
      result.unresolved.attributes[header[surnameIndex]] = original;
      return result;
    }

    const mentions = names.flatMap((name) => {
      const result = convert(row.with(surnameIndex, name), sourceRow);
      for (const mention of result.mentions) {
        mention.attributes[header[surnameIndex]] = original;
      }
      return result.mentions;
    });
    return { mentions, unresolved: null };
  };
}
