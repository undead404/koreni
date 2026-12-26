import { createConverter } from './convert-row.mjs';
import { columnReference, normalizedHeader } from './source.mjs';

function matchesHeader(header, columns) {
  return columns.length === header.length &&
    columns.every((column, index) => normalizedHeader(column) === normalizedHeader(header[index]));
}

function reviewedLayout({ build, ...layout }) {
  return {
    ...layout,
    createTableConverter(header) {
      if (!matchesHeader(header, layout.columns)) {
        throw new Error('Unexpected header for ' + layout.id);
      }
      const convert = build(header);
      return (row, sourceRow) => {
        if (row.length !== header.length) {
          throw new Error(layout.id + ' row ' + sourceRow + ': expected ' + header.length + ' cells, got ' + row.length);
        }
        return convert(row, sourceRow);
      };
    },
  };
}

export const reviewedLayouts = [
  {
    id: 'one-person-per-row',
    columns: ['role', 'surname', 'given_name', 'middle_name', 'relationship', 'date', 'archive_case', 'page', 'note'],
    standard: true,
    build(header) {
      const [role, surname, givenName, middleName, relationship, date, , , note] = columnReference(header);
      return createConverter(header, {
        people: [{ primary: true, fields: { surname: [surname], given_name: [givenName], middle_name: [middleName], role: [role] } }],
        dateColumns: [date],
        relationshipColumns: [relationship],
        notes: [note],
      });
    },
  },
  {
    id: 'surname-and-confession',
    columns: ['Прізвище', 'Віросповідання'],
    build(header) {
      const [surname] = columnReference(header);
      return createConverter(header, { people: [{ primary: true, fields: { surname: [surname] } }] });
    },
  },
  {
    id: 'novoukrainka-metric-participants',
    columns: [
      'Рік', 'Подія', 'Дата події', 'Дата акту', 'Номер запису', 'Роль', 'Прізвище', "Ім'я",
      'По батькові', 'Стать', 'Вік/дата', 'Стан', 'Сімейний стан', 'Сумнів', 'Примітка',
      'Скан (зображення)', 'Текст запису',
    ],
    build(header) {
      const [year, , eventDate, , , role, surname, givenName, middleName, , , , , , note] = columnReference(header);
      const convert = createConverter(header, {
        people: [{ primary: true, fields: { surname: [surname], given_name: [givenName], middle_name: [middleName], role: [role] } }],
        dateColumns: [eventDate, year],
        notes: [note],
      });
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
  {
    id: 'metric-participants-with-origin',
    columns: [
      'Прізвище', "Ім'я", 'По батькові', 'Стан/звання', 'Населений пункт', 'Волость', 'Повіт', 'Губернія',
      'Роль у записі', 'Подія', 'Дата', 'Аркуш', '№ запису', 'Примітка',
    ],
    build(header) {
      const [surname, givenName, middleName, , , , , , role, event, date, , , note] = columnReference(header);
      return createConverter(header, {
        people: [{ primary: true, fields: { surname: [surname], given_name: [givenName], middle_name: [middleName], role: [role] } }],
        eventColumns: [event],
        dateColumns: [date],
        notes: [note],
      });
    },
  },
].map((layout) => reviewedLayout(layout));

export function matchReviewedLayout(source, layouts = reviewedLayouts) {
  const { header, metadata } = source;
  const matches = layouts.filter(({ columns, locale }) =>
    (!locale || locale === metadata.tableLocale) && matchesHeader(header, columns));
  if (matches.length > 1) return { status: 'ambiguous', matches };
  if (matches.length === 0) return { status: 'unsupported' };
  return { status: 'supported', layout: matches[0] };
}
