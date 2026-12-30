import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = ['Номер двору', 'Господар(ка) двору', 'Вік 1795'];
const [household, head, age] = columnReference(columns);

const mapping = {
  people: [
    {
      role: 'голова двору',
      fields: { combined: [head] },
      combinedMode: 'confession',
      attributes: [household, age],
    },
  ],
};

export function createTableConverter(header, tableId) {
  const nameIndex = columnReference(header).indexOf(head);
  const convert = createConverter(header, mapping, tableId);

  return (row, sourceRow) => {
    // The register also lists companions under a household's existing number.
    const written = row[nameIndex];
    const prefix = /^(?:зятя )?товарищ\s+/iu.exec(written);
    if (!prefix) return convert(row, sourceRow);
    const result = convert(
      row.with(nameIndex, written.slice(prefix[0].length)),
      sourceRow,
    );
    for (const mention of result.mentions) {
      mention.role = prefix[0].trim();
      mention.attributes = {
        ...mention.attributes,
        [header[nameIndex]]: written,
      };
    }
    return result;
  };
}
