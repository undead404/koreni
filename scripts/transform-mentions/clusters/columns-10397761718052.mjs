import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = [
  "Подія",
  "Номер запису",
  "Дата події",
  "Дата хрещення / похорону",
  "Особа (дитина / наречений / померлий)",
  "Батьки / наречена",
  "Вік (нареченого / померлого)",
  "Вік нареченої",
  "Хрещені / поручителі",
  "Причина смерті",
  "Священник (хрестив / вінчав / ховав)",
  "Хто сповідав",
  "Примітки / підписи",
  "Перевірено людиною на uaroots"
];

const [event, , date, , subject, family, age, brideAge, , cause, , , notes] = columnReference(columns);

function register(people) {
  return { people, dateColumns: [date], eventColumns: [event], notes: [notes] };
}

function description(role, field, attributes = []) {
  return { role, fields: { combined: [field] }, combinedMode: 'written-name', attributes };
}

// Only extract a name after an explicit status or occupation. Preserve the full
// description, including surname alternatives and doubtful readings, in attributes.
const adult = /(?:соб\.|собств\.|собственник|собственница|унтер-офицер|побилетный села \p{Lu}\p{L}+|крестьянин) (\p{Lu}\p{L}+) (\p{Lu}\p{L}+) (\p{Lu}\p{L}+)(?: \([^)]+\))?(?:;|$)/u;
const child = /(?:сын|дочь) (\p{Lu}\p{L}+)$/u;

function extractName(mention, value) {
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
  const eventIndex = references.indexOf(event);
  const subjectIndex = references.indexOf(subject);
  const familyIndex = references.indexOf(family);
  const birth = createConverter(header, register([
    { role: 'дитина', fields: { given_name: [subject] } },
  ]), tableId);
  const marriage = createConverter(header, register([
    description('наречений', subject, [age]),
    description('наречена', family, [brideAge]),
  ]), tableId);
  const death = createConverter(header, register([description('померла особа', subject, [age, cause])]), tableId);
  const unknown = createConverter(header, register([]), tableId);

  return (row, sourceRow) => {
    const person = row[subjectIndex]?.trim();
    const relatives = row[familyIndex]?.trim();
    switch (row[eventIndex]?.trim()) {
      case 'Народження': {
        return /^\p{Lu}\p{L}+$/u.test(person ?? '') ? birth(row, sourceRow) : unknown(row, sourceRow);
      }
      case 'Шлюб': {
        const result = marriage(row, sourceRow);
        for (const mention of result.mentions) {
          extractName(mention, mention.role === 'наречений' ? person : relatives);
        }
        return result;
      }
      case 'Смерть': {
        const result = death(row, sourceRow);
        if (result.mentions.length > 0) extractName(result.mentions[0], person);
        return result;
      }
      default: {
        return unknown(row, sourceRow);
      }
    }
  };
}
