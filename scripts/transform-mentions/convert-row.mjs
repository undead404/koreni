import { columnReference } from './source.mjs';

const unknown = /^(?:[?—–.\u{2D}]+|н\/?д|н\/?в|невідомо|неизвестно|unknown|n\/?a|null)$/iu;
const confessionHeading = /^(?:(?:духовные|крестьяне|отставные солдаты|военные поселяне|дворяне|государственные крестьяне)(?: (?:и их домашние|с их домашними))?|(?:их )?домашние|итого(?: .+)?|дети их|дочери их|сыны их|всего(?: .+)?)\.?$/iu;
const nameWord = /^[\p{L}\p{M}][\p{L}\p{M}'’.\-?]*$/u;
const patronymic = /(?:ович|евич|їч|йович|ич|овна|евна|івна|ївна|ична|ович[ауе]|евич[ауе]|овн[ыуе]|евн[ыуе]|ев|ов|ева|ова|ин|ина|ів)$/iu;
const declarantPatronymic = /(?:ич|іч|їч|овна|евна|івна|ївна|ична)\??$/iu;
const unnamedDeclarant = /^(?:вдов[аеи]|вдов[еі]ць|вдова\s*\(не заміжня\)|не\s*заміжня|заміжня|(?:не)?одружен(?:а|ий)|дівиця|батько|мати|чоловік|дружина)[.!?]?$/iu;
const kinshipPrefix = /^(?:(?:первая|вторая|второбрачная|первобрачная) )?(?:жена|дочь|дщерь|сын|дочери|сыны|дети|брат|сестра|мать|племянник|племянница|внук|внучка|зять|невестка)(?:\s+(?:его|их|ея|её|ее|обоих|ихъ|ево|единокровный|родной))?(?=\s|$)/iu;
const officePrefix = /^(?:(?:приходск(?:ий|ой)|указн(?:ый|ой)|заштатный)\s+)?(?:священникъ?|псаломщикъ?|дьяч[ео]къ?|диаконъ?|дьяконъ?|пономар[ьъ]?|протоиерей|пресвитеръ?|дворникъ?|сотникъ?|овчаръ?|пасечникъ?|графъ?)(?=\s|$)/iu;
const roleAliases = new Map([
  ['батько','батько'], ['отец','батько'], ['father','батько'],
  ['мати','мати'], ['мама','мати'], ['мать','мати'], ['mother','мати'],
  ['дитина','дитина'], ['ребенок','дитина'], ['ребёнок','дитина'], ['дети','дитина'], ['child','дитина'],
  ['наречений','наречений'], ['жених','наречений'], ['groom','наречений'],
  ['наречена','наречена'], ['невеста','наречена'], ['bride','наречена'],
  ['дружина','дружина'], ['жена','дружина'], ['сын','син'], ['син','син'],
  ['дочь','дочка'], ['дочери','дочка'], ['дщерь','дочка'], ['дочка','дочка'],
  ['брат','брат'], ['сестра','сестра'], ['зять','зять'],
  ['священник','священник'], ['приходский священник','священник'],
]);
const polishFamily = /^przy (?:mężu|ojcu|rodzic\.?|rodz\.|synie|zięciu|bracie|matce|krewn\.|rodzinie|kuzyn\.|dziec\.|teściu|ojczym\.|córce|rodzin\.)$/iu;
const monthNames = new Map(Object.entries({
  jan:'01', feb:'02', mar:'03', apr:'04', may:'05', jun:'06', jul:'07', aug:'08', sep:'09', oct:'10', nov:'11', dec:'12',
  'січня':'01', 'лютого':'02', 'березня':'03', 'квітня':'04', 'травня':'05', 'червня':'06', 'липня':'07', 'серпня':'08', 'вересня':'09', 'жовтня':'10', 'листопада':'11', 'грудня':'12',
  'января':'01', 'февраля':'02', 'марта':'03', 'апреля':'04', 'мая':'05', 'июня':'06', 'июля':'07', 'августа':'08', 'сентября':'09', 'октября':'10', 'ноября':'11', 'декабря':'12',
}));

export function meaningful(value) {
  const text = value?.trim();
  return text && !unknown.test(text) ? text : null;
}

const partial = /^[xх?]{1,2}$/iu;

function dateFromParts(year, month, day) {
  if (!/^[12]\d{3}$/u.test(year)) return null;
  if (!month || partial.test(month) && (!day || partial.test(day))) return year;
  if (!/^\d{1,2}$/u.test(month) || Number(month) < 1 || Number(month) > 12) return null;
  const prefix = year + '-' + month.padStart(2, '0');
  if (!day || partial.test(day)) return prefix;
  if (!/^\d{1,2}$/u.test(day)) return null;
  const iso = prefix + '-' + day.padStart(2, '0');
  const parsed = new Date(iso);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === iso ? iso : null;
}

export function normalizeDate(value) {
  const text = meaningful(value);
  if (!text) return null;
  const numeric = /^(\d{4})(?:[./-]([\dхx?]{1,2})(?:[./-]([\dхx?]{1,2}))?)?$/iu.exec(text);
  if (numeric) return dateFromParts(numeric[1], numeric[2], numeric[3]);
  const european = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/u.exec(text);
  if (european) return dateFromParts(european[3], european[2], european[1]);
  const named = /^(\d{1,2})[ -](\p{L}+)[ -](\d{4})$/iu.exec(text);
  const month = named && monthNames.get(named[2].toLowerCase());
  if (month) return dateFromParts(named[3], month, named[1]);
  return null;
}

function normalizeRole(value) {
  if (!value) return null;
  const lower = value.toLowerCase();
  const kinship = kinshipPrefix.exec(lower)?.[0];
  return roleAliases.get(lower) ?? (kinship && roleAliases.get(kinship.split(/\s/u, 1)[0])) ?? value;
}

function isNameText(value) {
  return /\p{L}/u.test(value ?? '') && !/^(?:невідом[аоий]*|неизвестн[аоый]*|невідоме ім['’ʼ]?я|без імені|без имени|ім['’ʼ]?я відсутнє)$/iu.test(value);
}

function fromParts(words, order) {
  if (words.length === 1) {
    return order === 'surname-first' ? { surname: words[0] } : { given_name: words[0] };
  }
  if (order === 'surname-first') {
    return { surname: words[0], given_name: words[1], middle_name: words[2] };
  }
  if (order === 'given-patronymic-surname') {
    if (words.length === 2) {
      return patronymic.test(words[1]) ? { given_name: words[0], middle_name: words[1] } : { given_name: words[0], surname: words[1] };
    }
    return { given_name: words[0], middle_name: words[1], surname: words[2] };
  }
  return { given_name: words[0], surname: words.at(-1), middle_name: words.length === 3 ? words[1] : undefined };
}

function parseName(value, mode, order) {
  if (!isNameText(value)) return null;
  if (mode === 'free-name' || mode === 'written-name') return { unresolvedName: true };
  if (mode === 'declarant-name') {
    if (unnamedDeclarant.test(value)) return null;
    const words = value.split(/\s+/u);
    if (words.some((word) => !nameWord.test(word))) return { unresolvedName: true };
    if (order === 'surname-first' && words.length === 2) return fromParts(words, order);
    const patronymicIndex = order === 'surname-first' ? 2 : 1;
    const otherIndex = patronymicIndex === 1 ? 2 : 1;
    if (words.length === 3 && declarantPatronymic.test(words[patronymicIndex]) && !declarantPatronymic.test(words[otherIndex])) {
      return fromParts(words, order);
    }
    return { unresolvedName: true };
  }
  if (mode === 'case-title') {
    const prosecution = /(?:по обвинению|по делу о привлечении|в отношении)\s+([\p{L}'’-]+)\s+([\p{L}'’-]+)\s+([\p{L}'’-]+)/iu.exec(value);
    if (!prosecution || !/(?:ич[ау]|ич|овн[уы]|евн[уы]|овна|евна)$/iu.test(prosecution[3])) return null;
    return { ...fromParts(prosecution.slice(1), 'surname-first'), role: 'фігурант справи' };
  }
  const wordsInValue = value.split(/\s+/u);
  if (mode === 'case-name' && (wordsInValue.length !== 3 || wordsInValue.some((word) => !nameWord.test(word)))) {
    const initials = /^([\p{L}'’-]+)\s+(\p{L}\.)\s*(\p{L}\.)?$/u.exec(value);
    return initials ? { ...fromParts(initials.slice(1).filter(Boolean), 'surname-first'), role: 'фігурант справи' } : null;
  }
  if (mode === 'surname-index') {
    const initials = /^([\p{L}'’.-]+)\s+(\p{L}\.)\s*([\p{L}?]\.)?$/u.exec(value);
    if (initials) return fromParts(initials.slice(1).filter(Boolean), 'surname-first');
  } else if (mode === 'event-prose' || mode === 'death-description') {
    const child = /(?<!\p{L})(?:сын|дочь|дщерь)\s+([\p{L}'’-]+)(?=[.,;\s]|$)/iu.exec(value);
    // A titled death entry or a birth formula can name the subject after the relationship.
    if (child) {
      return { given_name: child[1], relationship: child[0].split(/\s/u, 1)[0],
        role: mode === 'death-description' ? 'померла особа' : 'дитина' };
    }
    if (mode === 'death-description') {
      const words = value.replace(/\.$/u, '').split(/\s+/u);
      if (/^(?:вдова|вдовец|женат|замужняя|девица)$/iu.test(words.at(-1))) words.pop();
      if (words?.length === 3 && words.every((word) => nameWord.test(word)) && patronymic.test(words[1])) {
        return { ...fromParts(words, 'given-patronymic-surname'), role: 'померла особа' };
      }
    }
    return { unresolvedName: true };
  }
  let relationship = null;
  let office = null;
  let name = value;
  if (mode === 'confession') {
    if (confessionHeading.test(name)) return null;
    relationship = kinshipPrefix.exec(name)?.[0] ?? null;
    office = officePrefix.exec(name)?.[0] ?? null;
    name = name.slice((relationship ?? office ?? '').length).trim();
    order = 'given-patronymic-surname';
  }
  const words = name.trim().split(/\s+/u);
  if (!name || words.length > 3 || words.some((word) => !nameWord.test(word))) return { unresolvedName: true, relationship };
  if (mode === 'case-name' && !patronymic.test(words[2] ?? '')) return null;
  if (mode === 'confession' && words.length === 3 && !patronymic.test(words[1])) return { unresolvedName: true, relationship };
  return {
    ...fromParts(words, order),
    relationship,
    role: normalizeRole(relationship ?? office) ?? (mode === 'case-name' ? 'фігурант справи' : null),
  };
}

function householdNames(value) {
  const lead = /^(во двор[еѣ]?|дворник|овчар|пасечник|сотник|стадник)\s+([\p{L}'’-]+)(?:\s+\[([^\]]+)\])?\s+([\p{L}'’-]+)(?:\s+(зять))?\s+(\d{1,3})(?=[\s,.]|$)/iu.exec(value);
  if (!lead) return [];
  const candidates = [{
    name: { given_name: lead[2], surname: lead[4] },
    role: lead[5] ?? (/^во двор/iu.test(lead[1]) ? 'голова двору' : lead[1]),
    relationship: lead[5] ?? null,
    extra: { age_as_written: lead[6], ...(lead[3] && { given_name_variant: lead[3] }) },
  }];
  const remainder = value.slice(lead[0].length);
  const tails = remainder.matchAll(
    /(?:^|,)\s*((?:(?:у него|с ним(?: же)?)\s+)?(?:сын|сыны|дети|брат его|братья|сосед|соседи|зять|наемн(?:ый работник|ые работники)))\s+(?=\p{L})/giu,
  ).toArray();
  for (const [index, tail] of tails.entries()) {
    const end = tails[index + 1]?.index ?? remainder.length;
    const group = remainder.slice(tail.index + tail[0].length, end);
    const people = group.split(',').flatMap((piece) => {
      const part = /^([\p{L}'’-]+)(?:\s+\[([^\]]+)\])?(?:\s+([\p{L}'’-]+))?\s+(\d{1,3}(?:\s+лет)?|полгод[ау]|году|полтора год[ау]|год)\.?$/iu.exec(piece.trim());
      if (!part) return [];
      return [{
        name: { given_name: part[1], surname: part[3] ?? null },
        role: normalizeRole(tail[1].replace(/^(?:у него|с ним(?: же)?)\s+/iu, '')),
        relationship: tail[1],
        extra: { age_as_written: part[4], ...(part[2] && { given_name_variant: part[2] }) },
      }];
    });
    candidates.push(...people);
  }
  return candidates;
}

function attributeLabels(header) {
  const used = new Set(['source_row', 'mapping_status', 'age_as_written', 'given_name_variant']);
  return header.map((text, index) => {
    const base = text.trim() || 'Column ' + (index + 1);
    let label = base;
    let suffix = 2;
    while (used.has(label)) label = base + ' [' + suffix++ + ']';
    used.add(label);
    return label;
  });
}

export function createConverter(header, mapping, tableId) {
  const references = new Map(columnReference(header).map((reference, index) => [reference, index]));
  const labels = attributeLabels(header);
  const indices = (keys = []) => keys.map((key) => {
    if (!references.has(key)) throw new Error('Mapping references an absent column ' + key);
    return references.get(key);
  });
  const noteColumns = indices(mapping.notes);
  const dateColumns = indices(mapping.dateColumns);
  const relationshipColumns = indices(mapping.relationshipColumns);
  const eventColumns = indices(mapping.eventColumns);
  const occupationColumn = indices(mapping.polishOccupation ? [mapping.polishOccupation] : [])[0];
  const people = mapping.people.map((person) => {
    const fields = Object.fromEntries(Object.entries(person.fields).map(([key, referencesForField]) => [key, indices(referencesForField)]));
    return { ...person, fields, owned: new Set([...Object.values(fields).flat(), ...indices(person.attributes)]) };
  });

  function oneRow(row, sourceRow) {
    if (row.every((cell) => !cell.trim())) return { mentions: [], unresolved: null };
    const find = (columns = []) => {
      const column = columns.find((index) => meaningful(row[index]));
      return { column, value: column === undefined ? null : meaningful(row[column]) };
    };
    const dates = dateColumns.map((column) => [column, normalizeDate(row[column])]);
    const [dateColumn, date] = dates.find(([, normalized]) => normalized) ?? [undefined, null];
    const eventType = find(eventColumns).value;
    const localRelationship = find(relationshipColumns);
    const occupation = meaningful(row[occupationColumn]);
    const polishRelationship = occupation && polishFamily.test(occupation) ? occupation : null;
    const candidates = [];

    for (const person of people) {
      const { fields } = person;
      const surname = find(fields.surname);
      const given = find(fields.given_name);
      const middle = find(fields.middle_name);
      const combined = find(fields.combined);
      if (person.combinedMode === 'household-prose') {
        const items = householdNames(combined.value ?? '');
        for (const item of items) {
          candidates.push({ person, ...item, consumed: new Set() });
        }
        continue;
      }
      let rawRole = find(fields.role);
      const found = [surname, given, middle];
      const nameOrder = person.nameOrderByTable?.[tableId] ?? person.nameOrder ?? 'surname-first';
      const parsed = combined.value ? parseName(combined.value, person.combinedMode ?? 'standard', nameOrder) : null;
      const name = {
        surname: isNameText(surname.value) ? surname.value : parsed?.surname ?? null,
        given_name: isNameText(given.value) ? given.value : parsed?.given_name ?? null,
        middle_name: isNameText(middle.value) ? middle.value : parsed?.middle_name ?? null,
      };
      // Some confession indexes place the original relationship in the surname column.
      if (name.surname && kinshipPrefix.test(name.surname)
        && kinshipPrefix.exec(name.surname)[0] === name.surname && name.given_name) {
        if (!rawRole.value) rawRole = surname;
        name.surname = null;
      }
      if (!Object.values(name).some(Boolean) && !parsed?.unresolvedName) continue;
      const assignedRelationship = find(fields.relationship);
      const relationship = assignedRelationship.value ?? (person.primary ?
        localRelationship.value ?? polishRelationship ?? parsed?.relationship ?? kinshipPrefix.exec(rawRole.value ?? '')?.[0] ?? null :
        parsed?.relationship ?? null);
      const fallbackRole = eventType && /^(?:смерть|поховання|захоронение|погребение|death|burial)$/iu.test(eventType) ? 'померла особа' : null;
      const personRole = normalizeRole(rawRole.value ?? parsed?.role ?? person.role ?? relationship ?? fallbackRole);
      const consumed = new Set(found.flatMap(({ column, value }, index) =>
        value && Object.values(name)[index] === value ? [column] : []));
      if (rawRole.column !== undefined && personRole === rawRole.value) consumed.add(rawRole.column);
      if (assignedRelationship.column !== undefined) consumed.add(assignedRelationship.column);
      candidates.push({ person, name, role: personRole, relationship, consumed, status: parsed?.unresolvedName && !Object.values(name).some(Boolean) ? 'name-as-written' : null });
    }

    const sharedNotes = noteColumns.filter((column) => meaningful(row[column]));
    const emit = (candidate) => {
      const consumed = new Set(candidate?.consumed);
      const relationship = candidate?.relationship ?? null;
      if (dateColumn !== undefined && row[dateColumn]?.trim() === date) consumed.add(dateColumn);
      if (relationship && relationship === localRelationship.value) consumed.add(localRelationship.column);
      if (relationship && relationship === polishRelationship) consumed.add(occupationColumn);
      const ownNotes = candidate?.person.fields.note ?? [];
      const notes = [...new Set([...sharedNotes, ...ownNotes])].toSorted((a, b) => a - b).filter((column) => meaningful(row[column]));
      for (const column of notes) consumed.add(column);
      const otherOwned = new Set(candidates.filter((item) => item !== candidate && item.person !== candidate.person)
        .flatMap((item) => [...item.person.owned]));
      const attributes = { source_row: sourceRow, ...candidate?.person.fixedAttributes, ...candidate?.extra };
      if (!candidate) attributes.mapping_status = 'unassigned-source-row';
      else if (candidate.status) attributes.mapping_status = candidate.status;
      for (const [column, entry] of row.entries()) {
        if (!entry.trim() || consumed.has(column) || otherOwned.has(column)) {
          continue;
        }

        let label = labels[column] ?? 'Extra column ' + (column + 1);
        while (Object.hasOwn(attributes, label)) label += ' [extra]';
        Object.defineProperty(attributes, label, { value: entry, enumerable: true });
      }
      return {
        date,
        table_id: tableId,
        role: candidate?.role ?? null,
        surname: candidate?.name.surname ?? null,
        given_name: candidate?.name.given_name ?? null,
        middle_name: candidate?.name.middle_name ?? null,
        relationship,
        attributes,
        note: notes.length > 0 ? notes.map((column) => row[column]).join('\n\n') : null,
      };
    };
    return candidates.length > 0 ? { mentions: candidates.map((candidate) => emit(candidate)), unresolved: null } : { mentions: [], unresolved: emit(null) };
  }
  return oneRow;
}
