import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = [
  'Рік',
  'Подія',
  'Рядок Excel',
  'Місяць у книзі',
  'День народження',
  'День хрещення',
  'День миропомазання',
  'Дата вінчання',
  'День смерті',
  'День похорону',
  'Число будинку',
  'Ім’я дитини',
  'Батьки',
  'Стан батьків',
  'Куми',
  'Стан кумів',
  'Наречений',
  'Вік нареченого',
  'Неодружений',
  'Вдівець',
  'Наречена',
  'Вік нареченої',
  'Незаміжня',
  'Вдова',
  'Свідки',
  'Стан свідків',
  'Померла особа',
  'Вік померлого',
  'Причина смерті',
  'Греко-католицьке віросповідання (дитина, наречений або померлий)',
  'Інше віросповідання (дитина, наречений або померлий)',
  'Наречена греко-католичка',
  'Наречена іншого віросповідання',
  'Чоловіча стать',
  'Жіноча стать',
  'Законне народження',
  'Незаконне народження',
  'Примітка',
  'Архівна справа',
];

const sourceColumns = columnReference(columns);
const year = sourceColumns[0];
const event = sourceColumns[1];
const child = sourceColumns[11];
const groom = sourceColumns[16];
const bride = sourceColumns[20];
const deceased = sourceColumns[26];
const note = sourceColumns[37];

function description(role, field) {
  return { role, fields: { combined: [field] }, combinedMode: 'written-name' };
}

// The first pair precedes a relationship or occupation. Keep the complete
// description for relatives, uncertain readings and alternate spellings.
const adult =
  /^(\p{Lu}\p{Ll}+)\s+(\p{Lu}\p{Ll}+)(?=,|$|\s+(?:син|донька|жінка|вдова|чоловік|селянин|рільник|слуга|з)(?:\s|$))/u;
const infant = /^\p{Lu}[\p{Ll}’-]+$/u;
const unnamed = /^(?:мертво|нежив|близнят)/iu;

export function createTableConverter(header, tableId) {
  const references = columnReference(header);
  const eventIndex = references.indexOf(event);
  const childIndex = references.indexOf(child);
  const register = (people) =>
    createConverter(
      header,
      {
        people,
        dateColumns: [year],
        eventColumns: [event],
        notes: [note],
      },
      tableId,
    );
  const birth = register([{ role: 'дитина', fields: { given_name: [child] } }]);
  const marriage = register([
    description('наречений', groom),
    description('наречена', bride),
  ]);
  const death = register([description('померла особа', deceased)]);
  const unknown = register([]);
  const descriptions = new Map([
    ['наречений', references.indexOf(groom)],
    ['наречена', references.indexOf(bride)],
    ['померла особа', references.indexOf(deceased)],
  ]);

  return (row, sourceRow) => {
    const kind = row[eventIndex]?.trim();
    if (kind === 'Народження') {
      const name = row[childIndex]?.trim();
      return infant.test(name ?? '') && !unnamed.test(name)
        ? birth(row, sourceRow)
        : unknown(row, sourceRow);
    }
    if (kind !== 'Вінчання' && kind !== 'Похорони')
      return unknown(row, sourceRow);
    const result =
      kind === 'Вінчання' ? marriage(row, sourceRow) : death(row, sourceRow);
    for (const mention of result.mentions) {
      const value = row[descriptions.get(mention.role)]?.trim() ?? '';
      const match = adult.exec(value);
      if (!match || unnamed.test(value)) continue;
      mention.given_name = match[1];
      mention.surname = match[2];
      delete mention.attributes.mapping_status;
    }
    return result;
  };
}
