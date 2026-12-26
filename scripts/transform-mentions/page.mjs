import { normalizedHeader } from './source.mjs';

// Prefer a reference in the volume over a viewer-specific image identifier.
const references = [
  new Set(['folio', 'аркуш', 'арк', 'арк.', 'аркуш справи', '№ арк.', '№ листа у справі', 'лист', 'листы', 'л']),
  new Set(['page', 'сторінка', 'стор.', 'сторінки', 'сторінка в документі', 'номер сторінки', '№ сторінки',
    '№ сторінки архівної справи', '№ стор. в справі', '№ арк./стор. в справі', 'стр', 'ст.', 'ст', 'стр.']),
  new Set(['сторінка pdf', 'кадр', '№ скану', '№ скану (з ossolineum)', '№ плівки fs і номери кадрів',
    'скан (зображення)', 'скан', 'зображення', "ім'я файлу", 'файл', 'image', 'scan']),
];

const caseNames = new Set(['archive_case', 'архівна справа', 'код справи', 'справа', 'номер справи', 'номер дела']);
const links = new Set(['url', 'link', 'fs+link', 'dgs+link', 'посилання', 'посилання на оригінал', 'послання на зображення']);
const combined = /^аркуші, прим(?:ітка|\.?)$/u;
const embedded = /(?:^|[ ,;])(?:арк(?:уш)?\.?|стор\.?|скан|кадр)\s*(?:№\s*)?(\d.*)$/iu;

function directImage(value) {
  if (!value) return null;
  const address = /^familysearch\.org\/ark:\//iu.test(value) ? 'https://' + value : value;
  if (!/^https?:\/\/\S+$/iu.test(address)) return null;
  const scanPattern = /\/ark:\/|\/file-viewer\/.*#file-|\/file\/d\/|\/image-details\?|\/skan\/|[?#&](?:page|slide)=\d|\/search\/film\/\d+\?i=\d|\/picture\.php\?\/\d|\.(?:jpe?g|png|tiff?)(?:$|\?)/iu;
  return scanPattern.test(address) ? address : null;
}

function qualifyCase(code, fallback, prefix) {
  if (!code || code === prefix) return null;
  if (/^\d+$/u.test(code) && fallback?.split('-').length === 4) {
    return fallback.slice(0, fallback.lastIndexOf('-') + 1) + code;
  }
  if (prefix && /^\p{L}+$/u.test(prefix) && /^\d+-\d+-/u.test(code)) return prefix + '-' + code;
  if (prefix && /^ф\./iu.test(code)) return prefix + ' ' + code;
  return code;
}

// Resolve once per row so sampled rows can be replayed out of order.
export function sourceReferences(header, rows, metadata, { shouldInheritPage = true } = {}) {
  const names = header.map((label) => normalizedHeader(label));
  const indexOf = (...labels) => names.findIndex((name) => labels.includes(name));
  const caseIndex = names.findIndex((name) => caseNames.has(name));
  const isStandardCase = names[caseIndex] === 'archive_case';
  const source = indexOf('джерело');
  const archive = indexOf('архів');
  const fund = indexOf('фонд');
  const inventory = indexOf('опис', 'опись');
  const hasSeparateSeries = inventory >= 0;
  const mixed = names.findIndex((name) => combined.test(name));
  const standardPage = indexOf('page');
  const columns = references.flatMap((group) => names.flatMap((name, index) => group.has(name) ? [index] : []));
  const urls = names.flatMap((name, index) => links.has(name) ? [index] : []);
  const items = metadata.archiveItems ?? [];
  const fallback = items.length === 1 && !/^див\. джерела$/iu.test(items[0]) ? items[0] : null;
  const prefixes = new Set(items.map((item) => item.split('-', 1)[0]));
  const prefix = prefixes.size === 1 ? items[0].split('-', 1)[0] : null;
  const incompleteCase = fallback?.endsWith('-') ? fallback : null;
  let currentCase = incompleteCase ? null : fallback;
  let page = null;
  const parts = fallback?.split('-') ?? [];
  let archiveCode = parts[0];
  let collection = parts[1];
  let series = parts[2];

  function read(row) {
    const citation = row[source]?.trim();
    const raw = row[caseIndex]?.trim() || (citation && embedded.test(citation) ? citation : '');
    const location = isStandardCase ? null : embedded.exec(raw);
    const code = location ? raw.slice(0, location.index).trim().replace(/[,;]$/u, '') : raw;
    archiveCode = row[archive]?.trim() || archiveCode;
    collection = row[fund]?.trim() || collection;
    series = row[inventory]?.trim() || series;
    const hasSeparateParts = Boolean(collection && series && /^\d+(?:-\p{L}+)?$/u.test(code));
    const isPartialCase = Boolean(incompleteCase && !code.includes(' '));
    let next = qualifyCase(code, fallback, prefix);
    if (isStandardCase) {
      next = code;
    } else if (code && hasSeparateSeries && hasSeparateParts) {
      next = [archiveCode, collection, series, code].filter(Boolean).join('-');
    } else if (code && isPartialCase && !hasSeparateSeries) {
      next = incompleteCase + code;
    }
    if (!isStandardCase && next && !/\d/u.test(next)) next = null;
    if (next && next !== currentCase) {
      currentCase = next;
      page = null;
    }

    const folio = row[mixed]?.trim().match(/^\d+(?:\s*[-–,;]\s*\d+)*/u)?.[0];
    const supplied = row[standardPage]?.trim();
    const values = columns.map((index) => row[index]?.trim()).filter(Boolean);
    const explicit = values.find((value) => !/^https?:/iu.test(value) && /\d|\.(?:jpe?g|png|tiff?|pdf)$/iu.test(value));
    const linksInRow = [...values, ...urls.map((index) => row[index]?.trim())];
    const link = linksInRow.map((value) => directImage(value)).find(Boolean);
    const pageText = supplied && !/^https?:/iu.test(supplied) ? supplied : null;
    page = folio || pageText || explicit || location?.[1] || link || (shouldInheritPage ? page : null);
    return { archive_case: currentCase, page };
  }

  const citations = rows.map((row) => read(row));
  return (row, number) => citations[number - 1] ?? read(row);
}
