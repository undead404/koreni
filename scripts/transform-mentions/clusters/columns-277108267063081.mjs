import { createConverter, normalizeDate } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

import {
  columns as scanColumns,
  createTableConverter as createRegister,
} from './columns-101282515728984.mjs';

export const shouldInheritPage = false;
export const columns = scanColumns.toSpliced(1, 0, 'Рік');
const [event, year, number, date, , subject, family, , , , , , , notes] = columnReference(columns);

// Only split a terminal three-part name after a status or a village designation.
const adult = /(?:собс?\.|собств\.|собственни[кц]а?|села \p{Lu}\p{Ll}+|рядовой|солдатка|солдат) (\p{Lu}\p{Ll}+) (\p{Lu}\p{Ll}+) (\p{Lu}\p{Ll}+)(?:;|\.?$)/u;
const child = /(?:сын|дочь) (\p{Lu}\p{Ll}+)\.$/u;

function readDescription(mention, value) {
  if (!mention.attributes.mapping_status) return;
  const match = adult.exec(value) ?? (mention.role === 'померла особа' && child.exec(value));
  if (!match) return;
  const [, given, middle, surname] = match;
  mention.given_name = given;
  mention.middle_name = middle ?? null;
  mention.surname = surname ?? null;
  delete mention.attributes.mapping_status;
}

export function createTableConverter(header, tableId) {
  const references = columnReference(header);
  const [eventIndex, yearIndex, numberIndex, dateIndex, subjectIndex, familyIndex] =
    [event, year, number, date, subject, family].map((key) => references.indexOf(key));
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
    const person = row[subjectIndex]?.trim() ?? '';
    // Repeated photos, covered entries and monthly totals are not new people.
    const skip =
      row.some((cell) => /^(?:ДУБЛИКАТ|Не окремий запис)/iu.test(cell.trim())) ||
      (row[eventIndex]?.trim() === 'Шлюб' && row[numberIndex]?.trim() === '-') ||
      /^(?:\[.*\]$|Итого )/iu.test(person);
    const result = skip ? unresolved(row, sourceRow) : register(row, sourceRow);

    // A December birth can precede its January baptism by a calendar year.
    const eventDate = row[dateIndex]?.trim().replace(/ г\.$/u, '');
    const registerYear = normalizeDate(row[yearIndex]);
    const normalized =
      normalizeDate(eventDate) ??
      (registerYear && normalizeDate(eventDate + ' ' + registerYear)) ??
      registerYear;
    const records = result.unresolved ? [result.unresolved] : result.mentions;
    for (const record of records) {
      record.date = normalized;
    }
    for (const mention of result.mentions) {
      readDescription(mention, mention.role === 'наречена' ? row[familyIndex]?.trim() : person);
    }
    return result;
  };
}
