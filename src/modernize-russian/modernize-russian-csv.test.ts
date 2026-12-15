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
    'Мѣсто,Ѳедоръ\nІванъ,записі\n',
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
  ])('normalizes a table marked by %s', (source, expected) => {
    expect(modernizeRussianCsv(`name\n${source}`)).toBe(`name\n${expected}`);
  });

  it('normalizes other rows and cells once a CSV body has a marker', () => {
    expect(
      modernizeRussianCsv(
        'Мѣсто,нотатка\r\nІванъ,священникъ\r\n"свѣтъ, міръ","Россія\r\nѲедоръ"\r\n',
      ),
    ).toBe(
      'Мѣсто,нотатка\r\nИван,священник\r\n"свет, мир","Россия\r\nФедор"\r\n',
    );
  });
});
