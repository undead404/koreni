import { createConverter, normalizeDate } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

import { columns as scanColumns, createTableConverter as createRegister } from './columns-101282515728984.mjs';

export const columns = scanColumns.toSpliced(1, 0, 'Рік');
export const shouldInheritPage = false;

const [event, year, number, date, , subject, family, , , , , clergy, , notes] = columnReference(columns);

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
  const [eventIndex, yearIndex, numberIndex, dateIndex, subjectIndex, familyIndex, clergyIndex] =
    [event, year, number, date, subject, family, clergy].map((key) => references.indexOf(key));
  const register = createRegister(header, tableId);
  const unassigned = createConverter(header, {
    people: [], dateColumns: [date, year], eventColumns: [event], notes: [notes],
  }, tableId);

  return (row, sourceRow) => {
    const person = row[subjectIndex]?.trim() ?? '';
    // Duplicate scans may be flagged only in the officiant column.
    if ([person, row[clergyIndex]?.trim()].some((value) => /^ДУБЛИКАТ|^Не окремий запис/iu.test(value))
      || person.startsWith('[закрито') || (row[eventIndex]?.trim() === 'Шлюб' && !/^\d+\.?$/u.test(row[numberIndex]?.trim()))) {
      return unassigned(row, sourceRow);
    }

    const result = register(row, sourceRow);
    // Preserve both original date cells. An inserted extract may contradict the register date.
    const day = row[dateIndex]?.trim().replace(/ г\.$/u, '');
    const recordYear = normalizeDate(row[yearIndex]);
    const eventDate = normalizeDate(day + ' ' + recordYear) ?? normalizeDate(day) ?? recordYear;
    for (const mention of result.mentions) {
      mention.date = eventDate;
      readDescription(mention, mention.role === 'наречена' ? row[familyIndex]?.trim() : person);
    }
    if (result.unresolved) result.unresolved.date = eventDate;
    return result;
  };
}
