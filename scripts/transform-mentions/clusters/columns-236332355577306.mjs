import { createConverter, normalizeDate } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

import {
  columns as visitorColumns,
  mapping,
} from './columns-162769411690093.mjs';

export const columns = visitorColumns
  .toSpliced(11, 0, 'Рік')
  .toSpliced(13, 0, '№ запису');
const [, , , , , , , , , , date, year] = columnReference(columns);

export function createTableConverter(header, tableId) {
  const references = columnReference(header);
  const dateIndex = references.indexOf(date);
  const yearIndex = references.indexOf(year);
  const convert = createConverter(
    header,
    { ...mapping, dateColumns: [] },
    tableId,
  );

  return (row, sourceRow) => {
    const result = convert(row, sourceRow);
    // A December birth can precede the baptism in the next register year.
    const event = row[dateIndex]?.split(' (', 1)[0].trim();
    const registerYear = normalizeDate(row[yearIndex]);
    const normalized =
      normalizeDate(event) ??
      (registerYear && normalizeDate(event + '.' + registerYear)) ??
      (registerYear && normalizeDate(event + ' ' + registerYear)) ??
      registerYear;
    const records = result.unresolved ? [result.unresolved] : result.mentions;
    for (const record of records) {
      record.date = normalized;
    }
    return result;
  };
}
