import { createConverter } from './convert-row.mjs';
import { columnReference, normalizedHeader } from './source.mjs';

// Reusable mappings promise that these headers have the same meaning for
// every eligible table. Use tableIds when the meaning needs a human decision.
export const reviewedLayouts = [
  {
    id: 'one-person-per-row',
    columns: ['role', 'surname', 'given_name', 'middle_name', 'relationship', 'date', 'archive_case', 'page', 'note'],
    standard: true,
    createTableConverter(header, tableId) {
      const [role, surname, givenName, middleName, relationship, date, , , note] = columnReference(header);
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
  {
    id: 'novoukrainka-metric-participants',
    tableIds: ['1841-1848-novoukrainka-pokrovy-dakro-139-1-1'],
    columns: [
      'Рік', 'Подія', 'Дата події', 'Дата акту', 'Номер запису', 'Роль', 'Прізвище', "Ім'я",
      'По батькові', 'Стать', 'Вік/дата', 'Стан', 'Сімейний стан', 'Сумнів', 'Примітка',
      'Скан (зображення)', 'Текст запису',
    ],
    createTableConverter(header, tableId) {
      const [year, , eventDate, , , role, surname, givenName, middleName, , , , , , note] = columnReference(header);
      const convert = createConverter(header, {
        people: [{ primary: true, fields: { surname: [surname], given_name: [givenName], middle_name: [middleName], role: [role] } }],
        dateColumns: [eventDate, year],
        notes: [note],
      }, tableId);
      return (row, sourceRow) => {
        const result = convert(row, sourceRow);
        const [mention] = result.mentions;
        if (mention?.role === 'Основна') {
          mention.attributes['Роль'] = mention.role;
          mention.role = null;
        }
        return result;
      };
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
