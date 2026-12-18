import { createConverter } from './convert-row.mjs';
import { columnReference, normalizedHeader } from './source.mjs';

// Reusable mappings promise that these headers have the same meaning for
// every eligible table. Use tableIds when the meaning needs a human decision.
export const reviewedLayouts = [
  {
    id: 'one-person-per-row',
    columns: ['surname', 'given_name', 'middle_name', 'date', 'role', 'relationship', 'note'],
    standard: true,
    createTableConverter(header, tableId) {
      const [surname, givenName, middleName, date, role, relationship, note] = columnReference(header);
      return createConverter(header, {
        people: [{ primary: true, fields: { surname: [surname], given_name: [givenName], middle_name: [middleName], role: [role] } }],
        dateColumns: [date],
        relationshipColumns: [relationship],
        notes: [note],
      }, tableId);
    },
  },
  {
    id: 'surname-and-confession',
    columns: ['Прізвище', 'Віросповідання'],
    createTableConverter(header, tableId) {
      const [surname] = columnReference(header);
      return createConverter(header, { people: [{ primary: true, fields: { surname: [surname] } }] }, tableId);
    },
  },
];

export function matchReviewedLayout(source, layouts = reviewedLayouts) {
  const { header, metadata } = source;
  const normalized = header.map((column) => normalizedHeader(column));
  const candidates = layouts.filter(({ columns, tableIds, locale }) =>
    (!tableIds || tableIds.includes(metadata.id)) &&
    (!locale || locale === metadata.tableLocale) &&
    columns.length === normalized.length &&
    columns.every((column, index) => normalizedHeader(column) === normalized[index]));
  const scoped = candidates.filter(({ tableIds }) => tableIds);
  const matches = scoped.length > 0 ? scoped : candidates;
  if (matches.length > 1) return { status: 'ambiguous', matches };
  if (matches.length === 0) return { status: 'unsupported' };
  return { status: 'supported', layout: matches[0] };
}
