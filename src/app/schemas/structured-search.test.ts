import { describe, expect, it } from 'vitest';

import { readStructuredAttributes } from './structured-search';

describe('structured attributes', () => {
  it('preserves contributed column labels and text', () => {
    expect(readStructuredAttributes('{"Аркуш":"27зв","Примітка":"Два\nрядки"}'.replace('\n', String.raw`\n`)))
      .toStrictEqual([['Аркуш', '27зв'], ['Примітка', 'Два\nрядки']]);
  });

  it('ignores malformed attribute data', () => {
    expect(readStructuredAttributes('bad JSON')).toStrictEqual([]);
    expect(readStructuredAttributes('{"age":12}')).toStrictEqual([]);
  });
});
