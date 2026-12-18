import { describe, expect, it } from 'vitest';

import { readStructuredAttributes } from './structured-search';

describe('structured attributes', () => {
  it('preserves contributed column labels and text', () => {
    const attributes = JSON.stringify({
      Аркуш: '27зв',
      Примітка: 'Текст\nу трьох\nрядках',
    });

    expect(readStructuredAttributes(attributes))
      .toStrictEqual([['Аркуш', '27зв'], ['Примітка', 'Текст\nу трьох\nрядках']]);
  });

  it('ignores malformed attribute data', () => {
    expect(readStructuredAttributes('bad JSON')).toStrictEqual([]);
    expect(readStructuredAttributes('{"age":12}')).toStrictEqual([]);
  });
});
