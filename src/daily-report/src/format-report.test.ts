import { describe, expect, it } from 'vitest';

import type { IndexationTable } from './schema/indexation-table.js';
import { formatReport } from './format-report.js';

const table: IndexationTable = {
  id: 'first',
  title: 'Книга <1>',
  authorName: 'А & Б',
  archiveItems: ['Архів'],
  yearsRange: [1897],
  size: 20,
  date: new Date('2026-01-01'),
  location: [50, 30],
  tableFilePath: 'data/records/first.csv',
  tableLocale: 'uk',
  sources: [],
};

describe('formatReport', () => {
  it('includes all entries in order when they fit and escapes HTML', () => {
    const message = formatReport([table, { ...table, title: 'Друга' }]);
    expect(message).toContain('Додано записів: 40 · Таблиць: 2');
    expect(message).toMatch(/Книга &lt;1&gt;.*А &amp; Б.*Друга/s);
    expect(message).not.toContain('…');
  });

  it('counts omitted rows and reserves space for the exact omitted count', () => {
    const tables = Array.from({ length: 48 }, (_, index) => ({
      ...table,
      id: String(index),
      size: index + 1,
      title: 'Назва'.repeat(30),
    }));
    const message = formatReport(tables);
    expect(message.length).toBeLessThanOrEqual(4096);
    expect(message).toContain('Додано записів: 1 176 · Таблиць: 48');
    const shown = message.split('Переглянути таблицю').length - 1;
    expect(shown).toBeGreaterThan(0);
    expect(message).toContain(`…і ще ${48 - shown} таблиц`);
    expect(message).not.toContain(`/${shown}/1/`);
  });

  it('shortens an oversized first entry without cutting an entity or link', () => {
    const message = formatReport([
      { ...table, title: '😀&'.repeat(2000) },
      table,
    ]);
    expect(message.length).toBeLessThanOrEqual(4096);
    expect(message).toMatch(
      /(?:😀|&amp;)…\n🔗 <a href="https:\/\/koreni.org.ua\/first\/1\/">Переглянути таблицю<\/a>\n\n…і ще 1 таблиця$/,
    );
  });
});
