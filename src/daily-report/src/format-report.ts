import type { IndexationTable } from './schema/indexation-table.js';

const messageLimit = 4096;
const numbers = new Intl.NumberFormat('uk-UA');

function escapeHtml(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function tableLink(id: string) {
  return `🔗 <a href="https://koreni.org.ua/${encodeURIComponent(id)}/1/">Переглянути таблицю</a>`;
}

function formatTable(table: IndexationTable) {
  const archives = table.archiveItems.slice(0, 3).join(', ');
  const hidden = table.archiveItems.length - 3;
  const archiveSummary = hidden > 0 ? `${archives} та ще ${hidden}` : archives;

  return [
    `🗂 <b>${escapeHtml(table.title)}</b>`,
    `📅 ${table.yearsRange.join('–')} | 📊 ${table.size} записів`,
    `🏛 ${escapeHtml(archiveSummary)}`,
    `👤 ${escapeHtml(table.authorName)}`,
    tableLink(table.id),
  ].join('\n');
}

function formatShortTable(table: IndexationTable, budget: number) {
  const link = tableLink(table.id);
  if (link.length > budget) {
    return '…';
  }

  let title = '';
  for (const character of table.title) {
    const escaped = escapeHtml(character);
    if (title.length + escaped.length + link.length + 2 > budget) {
      break;
    }
    title += escaped;
  }
  return `${title}…\n${link}`;
}

function omittedTables(count: number) {
  if (!count) {
    return '';
  }
  const plural = new Intl.PluralRules('uk-UA').select(count);
  const noun =
    plural === 'one' ? 'таблиця' : plural === 'few' ? 'таблиці' : 'таблиць';
  return `\n\n…і ще ${count} ${noun}`;
}

export function formatReport(tables: IndexationTable[]) {
  const rows = tables.reduce((total, table) => total + table.size, 0);
  const header = `<b>Додано записів: ${numbers.format(rows)} · Таблиць: ${tables.length}</b>`;
  let message = header;

  for (const [index, table] of tables.entries()) {
    const remaining = tables.length - index - 1;
    const footer = omittedTables(remaining);
    const budget = messageLimit - message.length - 2 - footer.length;
    const block = formatTable(table);
    if (block.length > budget) {
      if (index === 0) {
        return `${header}\n\n${formatShortTable(table, budget)}${footer}`;
      }
      return message + omittedTables(remaining + 1);
    }
    message += `\n\n${block}`;
  }
  return message;
}
