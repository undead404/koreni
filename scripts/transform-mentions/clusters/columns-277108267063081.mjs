import { createConverter, normalizeDate } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

import {
  columns as scanColumns,
  createTableConverter as createRegister,
} from './columns-101282515728984.mjs';

export const shouldInheritPage = false;
export const columns = scanColumns.toSpliced(1, 0, 'Рік');
const [event, year, , date, , subject, , , , , , , , notes] =
  columnReference(columns);

export function createTableConverter(header, tableId) {
  const references = columnReference(header);
  const yearIndex = references.indexOf(year);
  const dateIndex = references.indexOf(date);
  const subjectIndex = references.indexOf(subject);
  const register = createRegister(header, tableId);
  const unresolved = createConverter(
    header,
    {
      people: [],
      dateColumns: [date],
      eventColumns: [event],
      notes: [notes],
    },
    tableId,
  );

  return (row, sourceRow) => {
    // Repeated photos, covered entries and monthly totals are not new people.
    const skip =
      row.some((cell) => /^ДУБЛИКАТ:/iu.test(cell.trim())) ||
      /^(?:\[.*\]$|Итого )/iu.test(row[subjectIndex]?.trim());
    const result = skip ? unresolved(row, sourceRow) : register(row, sourceRow);

    // A December birth can precede its January baptism by a calendar year.
    const eventDate = row[dateIndex]?.trim();
    const registerYear = normalizeDate(row[yearIndex]);
    const normalized =
      normalizeDate(eventDate) ??
      (registerYear && normalizeDate(eventDate + ' ' + registerYear)) ??
      registerYear;
    const records = result.unresolved ? [result.unresolved] : result.mentions;
    for (const record of records) {
      record.date = normalized;
    }
    return result;
  };
}
