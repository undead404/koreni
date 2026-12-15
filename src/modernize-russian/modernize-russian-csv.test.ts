import { describe, expect, it } from 'vitest';

import { modernizeRussianCsv } from './modernize-russian-csv';

describe('modernizeRussianCsv', () => {
  it.each([
    'name,notes\nНародичі,з цього місця інший почерк\n',
    'name,notes\nІванъ,Чуднівський\n',
    'name,notes\nИван,современный русский текст\n',
    'name\nІван\n',
    'name\nІван\r\n',
    'Імѧ,Мѣсто',
    'Мѣсто,Ѳедоръ\n',
    '',
  ])('leaves unmarked data and headers unchanged: %j', (csv) => {
    expect(modernizeRussianCsv(csv)).toBe(csv);
  });

  it.each([
    ['свѣтъ', 'свет'],
    ['МѢСТО', 'МЕСТО'],
    ['ѳеодоръ', 'феодор'],
    ['ѲЕОДОРЪ', 'ФЕОДОР'],
    ['мѵро', 'миро'],
    ['МѴРО', 'МИРО'],
    ['помѣщеніе', 'помещение'],
    ['объѣздъ', 'объезд'],
  ])('normalizes marked words: %s', (source, expected) => {
    expect(modernizeRussianCsv(`name\n${source}`)).toBe(`name\n${expected}`);
  });

  it('protects Ukrainian text next to marked words, even within a quoted field', () => {
    expect(
      modernizeRussianCsv(
        'Мѣсто,нотатка\r\n"свѣтъ, Україна і Чуднівський","Іван\r\nѲедоръ"\r\n',
      ),
    ).toBe(
      'Мѣсто,нотатка\r\n"свет, Україна і Чуднівський","Іван\r\nФедор"\r\n',
    );
  });
});
