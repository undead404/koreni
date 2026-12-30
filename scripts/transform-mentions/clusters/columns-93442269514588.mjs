import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

import {
  columns as visitorColumns,
  mapping,
} from './columns-162769411690093.mjs';

export const columns = visitorColumns.toSpliced(5, 1).toSpliced(10, 0, 'Рік');
const [, , , , , , , , , date, year] = columnReference(columns);

export function createTableConverter(header, tableId) {
  return createConverter(
    header,
    { ...mapping, dateColumns: [date, year] },
    tableId,
  );
}
