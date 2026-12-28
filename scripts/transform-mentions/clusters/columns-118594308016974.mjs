import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

import {
  columns as visitorColumns,
  mapping,
} from './columns-162769411690093.mjs';

export const columns = visitorColumns.with(10, 'Рік');
const [, , , , , , , , , , year] = columnReference(columns);

export function createTableConverter(header, tableId) {
  return createConverter(header, { ...mapping, dateColumns: [year] }, tableId);
}
