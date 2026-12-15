import transliterateIntoPolish from '../helpers/transliterate-into-polish';
import transliterateIntoRussian from '../helpers/transliterate-into-russian';
import transliterateIntoUkrainian from '../helpers/transliterate-into-ukrainian';

const endings = [
  { pl: 'ski', uk: 'ський', ru: 'ский' },
  { pl: 'ska', uk: 'ська', ru: 'ская' },
  { pl: 'cki', uk: 'цький', ru: 'цкий' },
  { pl: 'cka', uk: 'цька', ru: 'цкая' },
  { pl: 'zki', uk: 'зький', ru: 'зкий' },
  { pl: 'zka', uk: 'зька', ru: 'зкая' },
];

function intoPolish(query: string) {
  const adapted = query.replaceAll(/\p{Script=Cyrillic}+/gu, (word) => {
    const ending = endings.find(({ uk, ru }) => word.endsWith(uk) || word.endsWith(ru));
    if (!ending) return word;
    const suffix = word.endsWith(ending.uk) ? ending.uk : ending.ru;
    return word.slice(0, -suffix.length) + ending.pl;
  });
  return transliterateIntoPolish(adapted);
}

function intoCyrillic(query: string, locale: 'uk' | 'ru') {
  const transliterate = locale === 'uk' ? transliterateIntoUkrainian : transliterateIntoRussian;
  return query.replaceAll(/[\p{Script=Latin}\p{Script=Cyrillic}][\p{L}\p{M}]*/gu, (word) => {
    if (!/\p{Script=Latin}/u.test(word)) return transliterate(word);
    const folded = word.normalize('NFD').replaceAll(/\p{M}/gu, '').replaceAll('ł', 'l');
    const ending = endings.find(({ pl }) => folded.length > pl.length && folded.endsWith(pl));
    return ending ? transliterate(folded.slice(0, -ending.pl.length)) + ending[locale] : transliterate(folded);
  });
}

export function translateQuery(query: string) {
  const original = query.toLowerCase().normalize('NFC');
  const translations = {
    pl: intoPolish(original),
    ru: intoCyrillic(original, 'ru'),
    uk: intoCyrillic(original, 'uk'),
  };
  const different = Object.entries(translations).filter(([, text]) => text.trim() && text !== original && text.length <= 200);
  return different.length > 0 ? Object.fromEntries(different) : undefined;
}
