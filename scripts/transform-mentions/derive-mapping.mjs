import { columnReference, normalizedHeader } from './source.mjs';

const surname = /^(?:прізвищ(?:е|ща|ь)|фамил(?:ия|ія|ии|іи)|surname|last name|family name|nazwisko|priezvisko|пр-ще|фам\.?|фамил\.?|прізв\.?|прізви\.?)(?: \((?:до шлюбу|при народженні|в оригіналі)\))?$/u;
const given = /^(?:ім['’ʼ\u{60}]?я|им(?:я|ъя)|given name|first name|imię|imie|імена?|и\.)$/u;
const middle = /^(?:по[- ]?батькові|отчество|отч\.?|middle name|patronymic|отчизна|по[- ]?батьку)$/u;
const full = /^(?:п[. ]*[іи][. ]*[боп]\.?|ф[іи][оа]|ф\. *и\. *о\.?|full name|повне ім['’ʼ]?я|покійник|прізвище[ ,]+ім['’ʼ]?я|фамилия[ ,]+имя)(?!\p{L})/u;
const role = /^(?:роль(?: особи)?|role|rola|род занятий\/роль|посада|звання|status(?: in record)?)$/u;
const relationship = /^(?:стосунок|стосунки|зв['’ʼ]?язок|родинні зв['’ʼ]?язки|родинний зв['’ʼ]?язок|отношение|родство|родство или свойство съ главою семьи|relationship|relations?|поріднення|ким приходиться|відношення до .+|стосунок до .+|відн\.? до .+)$/u;
const note = /^(?:атрибути|прим[. ]*|приміт(?:ка|ки|ок)(?:\b| |\d|$).*|помітки?|замітки?|нотатки?|кометар|примечани[ея].*|note(?:s| \d+)?|remarks?|ком[еэ]нтар(?:і|ий|і до запису)?|comments?|comments? \d+|додаткова інформація|інша інформація|додаткові відомості|uwagi|uwaga)$/iu;
const event = /^(?:тип акту|тип акта|event type|event|подія:? тип|тип події|тип события|событие|подія|вид акту|акт тип|розділ|раздел)$/u;
const dates = [
  /^(?:дата події|подія: дата|дата события|event date|дата шлюбу|дата одруження|дата смерті|дата смерти|дата хрещення|дата крещения|дата поховання)$/u,
  /^(?:дата зап\.?|дата запису|дата записи|дата реєстрації|дата заяви|дата|date|data|record date|дата акту|дата акта|дата документа)$/u,
  /^(?:народження|дата народження|дат нар\.?|дата нар\.?|дата рождения|birth date|хрещення|смерть|шлюб|хрещ\.?|дата крещ|почато|начато)$/u,
  /^(?:рік|год|year|рік запису|рік події|рік сповідки|рік життя|рік ревізії|годъ|рік реєстрації)$/u,
];
const participants = [
  ['батько батька', /(?:батько батька|дідусь по батькові)/u],
  ['мати батька', /(?:мати батька|бабуся по батькові)/u],
  ['батько матері', /(?:батько матері|дідусь по матері)/u],
  ['мати матері', /(?:мати матері|бабуся по матері)/u],
  ['наречений', /(?:наречен(?:ий|ого)|жениха?|bridegroom(?:'s)?|groom(?:'s)?|pan młody)/u],
  ['наречена', /(?:наречен(?:а|ої)|невест(?:а|ы)|bride(?:'s)?|panna młoda)/u],
  ['хрещений', /(?:хрещен(?:ий|ого)|восприемника?|кр[её]стный|godfather)/u],
  ['хрещена', /(?:хрещен(?:а|ої)|восприемниц(?:а|ы)|кр[её]стная|godmother)/u],
  ['дитина', /(?:дитин(?:а|и)|народжен(?:ий|ого|а|ої)|реб[её]нок|ребенка|child(?:'s)?|новонароджен(?:ого|ий))/u],
  ['батько', /(?:батьк(?:о|а)|отец|отца|father(?:'s)?)/u],
  ['мати', /(?:мат(?:и|ері)|мам(?:а|и)|мать|матери|mother(?:'s)?)/u],
  ['чоловік або дружина', /(?:подружжя|spouse(?:'s)?)/u],
  ['померла особа', /(?:померл(?:ий|ого|а|ої)|deceased(?:'s)?)/u],
  ['родич', /(?:related person(?:'s)?)/u],
  ['заявник', /(?:заявитель|заявителя|заявника?|декларант)/u],
];

function component(value) {
  if (surname.test(value)) return 'surname';
  if (given.test(value)) return 'given_name';
  if (middle.test(value)) return 'middle_name';
  if (full.test(value)) return 'combined';
  if (note.test(value)) return 'note';
  return null;
}

function participantColumn(name) {
  const shortForm = /^([бм]) *- *([^ ].*)$/u.exec(name);
  if (shortForm) return [shortForm[1] === 'б' ? 'батько' : 'мати', shortForm[2]];
  const witness = /^(?:witness|поручитель|свідок|свидетель) *(\d+)([ ,.:][\s\S]*)?$/u.exec(name);
  if (witness) return ['свідок ' + witness[1], (witness[2] ?? '').replace(/^[ ,.:]+/u, '')];
  for (const [nameOfRole, pattern] of participants) {
    const prefix = new RegExp('^' + pattern.source + '(?:[:., ]+(.*)|$)', 'u').exec(name);
    const suffix = new RegExp('^(.*?)[ ,:.]+' + pattern.source + '$', 'u').exec(name);
    if (prefix || suffix) return [nameOfRole, (prefix?.[1] ?? suffix?.[1] ?? '').trim()];
  }
  return null;
}

// These layouts use meaningful column positions or headings specific to the source.
const custom = {
  '4ceb3a2ded2e': { combined: 'піб/назва', nameOrder: 'surname-first', combinedMode: 'case-name' },
  '45aa971dba2d': { combined: 'наименование дела', combinedMode: 'case-title', preferredDate: 'начато' },
  '01580230e2bd': { combined: 'прізвища', combinedMode: 'surname-index' },
  '30a72fd81ec0': { combined: "ім'я", nameOrder: 'given-first', allowBirthDate: false, expand: false },
  '267bf4962f31': { combined: 'фио', nameOrder: 'surname-first', combinedMode: 'surname-index' },
  'ffec801d26b3': { surname: 'усі' },
  'ce8adfbe3ade': { combined: 'потоки', nameOrder: 'surname-first', ignoreDate: ['рік'] },
  '65747559c95c': { combined: 'подія', combinedMode: 'death-description', implicitRole: 'померла особа' },
  'f60455728975': { combined: 'текст', combinedMode: 'household-prose' },
  '900aa76704ef': { combined: "ім'я", nameOrder: 'given-first' },
  '18f81da0a626': { combined: 'імена', combinedMode: 'confession' },
  'dc889c29363b': { combined: "прізвище, ім'я, по батькові / склад родиин", combinedMode: 'written-name' },
  '3937d14766df': { combined: 'name', combinedMode: 'confession' },
  '920c9ee64cee': { combined: 'name', combinedMode: 'confession' },
  '3f9a10d6ab6b': { combined: 'фамилія, собственное имя и отчество' },
  '4e411f11b06b': { combined: 'фамилія, собственное имя и отчество' },
  'aaeb70707aba': { combined: 'мужеска полу душ', nameOrder: 'given-patronymic-surname' },
  'e40f6ab4b2bd': { combined: 'владелец', combinedMode: 'written-name', implicitRole: 'власник' },
  '310b794b6ec2': { combined: 'званіе, имя, отчество и фамилія умершаго.', combinedMode: 'death-description', implicitRole: 'померла особа', preferredDate: 'смертн.' },
  'c74350c9af57': { combined: "померлий (стан, ім'я, по батькові, прізвище)", combinedMode: 'death-description', implicitRole: 'померла особа' },
  '2199041c8d96': { combined: 'померлий', implicitRole: 'померла особа' },
  '4dc501488aa3': { combined: "ім'я підданого", nameOrder: 'given-first' },
  '2af8e40dd02c': { combined: "ім'я підданого", nameOrder: 'given-first' },
  'cf36952b78dd': { combined: "ім'я підданого", nameOrder: 'given-first' },
  '8c7c1326594c': { combined: 'священнослужителі', nameOrder: 'given-first', combinedMode: 'written-name', implicitRole: 'священнослужитель' },
  '069178546ed9': { combined: 'священнослужитель', nameOrder: 'given-patronymic-surname', implicitRole: 'священнослужитель' },
  'ba922c1c8734': { combined: 'священик', combinedMode: 'written-name', implicitRole: 'священнослужитель' },
  '014d040882b8': { surname: 'альфа' },
  'deaa15fc832d': { combined: 'померлий', combinedMode: 'death-description', implicitRole: 'померла особа' },
  '039a91b31599': { combined: 'померлий', combinedMode: 'death-description', implicitRole: 'померла особа' },
  '4e1083f2e9c4': { combined: 'запись', combinedMode: 'event-prose' },
  'c17c18519eee': { combined: 'описание', combinedMode: 'event-prose' },
  'a142e7e4dffb': { combined: 'фіо померлого/померлої', implicitRole: 'померла особа' },
  'f2cf7a8bbf86': { nameOrder: 'given-first' },
  'f300e566cc7d': { assignment: { 'прізвище': ['батько', 'surname'] } },
  '21f19d66b58d': { polishOccupation: 'zawód' },
  '7f9a4501af31': { assignmentByPosition: { 7: ['батько батька','given_name'], 8: ['мати батька','given_name'], 12: ['батько матері','given_name'], 13: ['мати матері','given_name'], 14: ['мати матері','surname'] } },
  '2d6ed88fdb08': { assignmentByPosition: { 5: ['наречений','given_name'], 6: ['наречений','surname'], 15: ['наречена','given_name'], 16: ['наречена','surname'] }, ignoreParticipantColumns: [9, 10, 11, 19, 20, 21] },
};

const numberedPeople = new Set(['00c3523ab11d', 'c2b05acc3ce3', '0725e89f9345', '52b42e4eeaea', '95d87a21b2be']);
const religionGrids = new Set(['36dd9c1ad858','64ff9634e6a6','e3ed7a93fe32','681b054df78c','e6dac38bb2fa']);
const christeningColumns = /^(?:імена|имена) (?:родившихся|народжених)\.?$/u;
// In these death registers the relationship column describes the declarant.
const deathDeclarantLayouts = new Set(['0997c22a7fdb', '1d397f76e6bc']);
const deceasedAttributes = new Set(['стать', 'звідки', 'соц. стан', 'вік', 'р.н.', 'причина']);

function assignField(object, key, reference) {
  (object[key] ??= []).push(reference);
}

function distinct(values) {
  return [...new Set(values)];
}

export function deriveMapping(id, header, tables) {
  const columns = columnReference(header);
  const names = header.map((value) => normalizedHeader(value));
  const settings = custom[id] ?? {};
  const hasDeathDeclarant = deathDeclarantLayouts.has(id);
  const main = {};
  const slots = new Map();
  const relationshipColumns = [];
  const eventColumns = [];
  const notes = [];
  const find = (name) => columns[names.indexOf(name)];
  const confessional = tables.every(({ metadata }) => /сповід|исповед/iu.test(metadata.title));
  const confessionName = confessional && names.every((name) => !surname.test(name)) &&
    (find('name') ?? columns[names.findIndex((name) => given.test(name))]);
  const birthTemplate = names.includes('дата зап.') && names.includes('дат нар.');
  const directVoter = names.includes('nazwisko') && tables.every(({ metadata }) => /виборц/iu.test(metadata.title));
  const explicitChild = names.some((name) => /^дитин[аи]:|народженого|ім['’ʼ]?я дитини/u.test(name));
  const mainHasSurname = names.some((name) => surname.test(name));
  const mainHasGiven = names.some((name) => given.test(name));

  function addSlot(label, field, reference) {
    if (!slots.has(label)) slots.set(label, { role: label, fields: {}, attributes: [] });
    if (field) assignField(slots.get(label).fields, field, reference);
    else slots.get(label).attributes.push(reference);
  }

  for (const [index, name] of names.entries()) {
    const reference = columns[index];
    if (numberedPeople.has(id)) {
      const participant = /^(особа|роль) (\d+)$/u.exec(name);
      if (participant) {
        const key = 'Особа ' + participant[2];
        addSlot(key, participant[1] === 'особа' ? 'combined' : 'role', reference);
        Object.assign(slots.get(key), { role: null, nameOrder: 'given-patronymic-surname' });
        continue;
      }
    }
    if (name && religionGrids.has(id) && !/^(?:ф оп спр|\d+|невизначеності)/u.test(name) ||
      id === 'b7c66d3dd07c' && /^\p{Script=Cyrillic}\d*$/u.test(name)) {
      const key = 'category ' + index;
      addSlot(key, 'surname', reference);
      Object.assign(slots.get(key), { role: null, fixedAttributes: {
        religion_as_written: id === 'b7c66d3dd07c' ? 'Католики' : header[index].replace(/\d+$/u, ''),
        source_column: header[index],
      } });
      continue;
    }
    if ((id === '8fd09b4d19bd' && [0, 3, 4, 8, 11, 12, 16, 17, 20, 24, 29, 32].includes(index)) ||
      (id === '406d15df058b' && [0, 1, 4, 5, 6, 7, 8, 9].includes(index))) {
      const key = 'locality ' + index;
      addSlot(key, 'surname', reference);
      Object.assign(slots.get(key), { role: null, fixedAttributes: { source_column: header[index] || String(index + 1) } });
      continue;
    }
    if (id === 'c9ec6ac557c9') {
      const partner = /^(.*) (він|вона)$/u.exec(name);
      if (partner) {
        const partnerRole = partner[2] === 'він' ? 'наречений' : 'наречена';
        addSlot(partnerRole, (partner[1] === 'прізвище після шлюбу') || (partner[1] === 'прізвище до шлюбу') ? 'surname' : component(partner[1]), reference);
        continue;
      }
    }
    if ((id === '43b10a2732f5' && /^наречен(?:ий|а) \(/u.test(name))
      || (id === '093ce150a7f4' && /(?:жениха|невѣсты) и которымъ бракомъ/u.test(name))) {
      const spouse = /наречена|невѣсты/u.test(name) ? 'наречена' : 'наречений';
      addSlot(spouse, 'combined', reference);
      slots.get(spouse).combinedMode = 'written-name';
      continue;
    }
    if (id === '6559e4a6734d' && /^(?:мужеской|женской) полъ\.$/u.test(name)) {
      addSlot(name, 'combined', reference);
      Object.assign(slots.get(name), { role: null, combinedMode: 'confession' });
      continue;
    }
    if (christeningColumns.test(name)) { addSlot('дитина', 'given_name', reference); continue; }
    if (id === 'd42913db0a89' && name.endsWith(' господаря')) {
      addSlot('господар', component(name.replace(/ господаря$/u, '')), reference);
      continue;
    }
    if (id === '426c585e9859' && /^(?:родич:|звязок$)/u.test(name)) {
      const nth = JSON.parse(reference)[1];
      const key = 'related ' + nth;
      addSlot(key, name === 'звязок' ? 'role' : component(name.replace(/^родич:\s*/u, '')), reference);
      slots.get(key).role = 'родич';
      continue;
    }
    const assignment = settings.assignmentByPosition?.[index] ?? settings.assignment?.[name];
    if (assignment) {
      addSlot(...assignment, reference);
      continue;
    }
    if (hasDeathDeclarant && (name === 'піб заявителя' || name === "родинний зв'язок")) {
      addSlot('заявник', name === 'піб заявителя' ? 'combined' : 'relationship', reference);
      continue;
    }
    if (confessionName === reference || settings.combined === name) { assignField(main,'combined',reference); continue; }
    if (settings.surname === name) { assignField(main,'surname',reference); continue; }
    if (role.test(name)) { assignField(main,'role',reference); continue; }
    if (relationship.test(name)) { relationshipColumns.push(reference); continue; }
    if (note.test(name)) { notes.push(reference); continue; }
    if (event.test(name) && !main.combined?.includes(reference)) eventColumns.push(reference);

    const field = component(name);
    if (field) {
      if (field === 'surname' && !mainHasGiven && name === 'прізвища') assignField(main,'combined',reference);
      else assignField(main, field, reference);
      continue;
    }
    if (name === 'name' && !mainHasSurname && settings.expand !== false) { assignField(main,'combined',reference); continue; }
    if (name === 'forename' || (name === 'name' && mainHasSurname)) { assignField(main,'given_name',reference); continue; }
    if (!name || settings.expand === false || settings.ignoreParticipantColumns?.includes(index)) continue;
    // Bare father/mother columns in the event indexes contain a given name rather than a patronymic.
    if (name === 'отец' && names.includes('тип события')) {
      addSlot('батько', 'given_name', reference);
      continue;
    }
    if (['батько', 'отець', 'отец', 'мати', 'мать'].includes(name)) continue;
    const participant = participantColumn(name);
    if (!participant) continue;
    const [participantRole, rawRest] = participant;
    const rest = rawRest.replace(/^\(([^()]+)\)$/u, '$1');
    if (/^(?:дівоча (?:фамілія|фамилия|прізвище)|maiden name)$/u.test(rest)) {
      addSlot(participantRole, 'surname', reference);
      continue;
    }
    // A name attributed to someone else's father is evidence about that father, not a patronymic.
    if (/^(?:father|батьк|матері|mother|отец)/u.test(rest)) { addSlot(participantRole, null, reference); continue; }
    const part = role.test(rest) ? 'role' : component(rest);
    if (part) addSlot(participantRole, part, reference);
    else if (!rest && (['наречений','наречена','заявник','дитина','померла особа'].includes(participantRole) || participantRole.startsWith('свідок '))) addSlot(participantRole, 'combined', reference);
    else addSlot(participantRole, null, reference);
  }

  const dateColumns = distinct([find(settings.preferredDate), ...dates.flatMap((pattern, index) => names.flatMap((name, position) => {
    if (settings.ignoreDate?.includes(name) || index === 2 && settings.allowBirthDate === false ||
      index === 2 && !birthTemplate && !explicitChild && tables.some(({ metadata }) => !/народж|хрещ|смерт|помер|метрич/u.test(metadata.title.toLowerCase()))) return [];
    return pattern.test(name) ? [columns[position]] : [];
  }))].filter(Boolean));
  const people = slots.values().filter(({ fields }) => fields.surname || fields.given_name || fields.middle_name || fields.combined).toArray();
  if (hasDeathDeclarant) {
    Object.assign(slots.get('заявник'), {
      combinedMode: 'declarant-name',
      nameOrderByTable: {
        'DAKheO-259-28-17-Kozachi-Laheri-death': 'given-patronymic-surname',
        'DAKheO-259-28-18-Kozachi-Laheri-death': 'given-patronymic-surname',
      },
    });
  }
  if (main.given_name || main.surname || main.middle_name || main.combined) {
    people.unshift({
      role: settings.implicitRole ?? (directVoter ? 'виборець' : (birthTemplate || people.some((person) => person.role === 'батько') && tables.every(({ metadata }) => /народж|хрещ/iu.test(metadata.title))) ? 'дитина' : null),
      fields: main,
      attributes: hasDeathDeclarant ? columns.filter((_, index) => deceasedAttributes.has(names[index])) : [],
      primary: true,
      combinedMode: settings.combinedMode ?? (confessionName ? 'confession' : main.combined && names.includes('name') ? 'free-name' : 'standard'),
      nameOrder: settings.nameOrder ?? 'surname-first',
    });
  }
  return { people, dateColumns, notes: distinct(notes), relationshipColumns, eventColumns, polishOccupation: find(settings.polishOccupation) ?? null };
}
