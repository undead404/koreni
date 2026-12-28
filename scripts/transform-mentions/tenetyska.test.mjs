// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  columns,
  createTableConverter,
} from './clusters/columns-26063139401084.mjs';

function convert(cells) {
  const header = columns.toReversed();
  return createTableConverter(header, 'tenetyska')(
    header.map((name) => cells[name] ?? ''),
    1,
  );
}

describe('Tenetyska parish events with reordered columns', () => {
  it('keeps the parents as evidence without inferring the child’s surname', () => {
    const parents = 'Іван Сень син Якова Сень і Єви Кузів';
    const result = convert({
      Подія: 'Народження',
      Рік: '1875',
      'Ім’я дитини': 'Іван',
      Батьки: parents,
    });
    expect(result.mentions).toHaveLength(1);
    expect(result.mentions[0]).toMatchObject({
      role: 'дитина',
      given_name: 'Іван',
      surname: null,
      date: '1875',
      attributes: { Батьки: parents },
    });
  });

  it('keeps both spouses distinct from their parents', () => {
    const groom = 'Дмитро Грех син Пантелеймона Греха і Анастазії Палениця';
    const bride = 'Юлія Гук донька Теодора Гука і Марії Оленич';
    const result = convert({
      Подія: 'Вінчання',
      Наречений: groom,
      Наречена: bride,
    });
    expect(result.mentions).toMatchObject([
      {
        role: 'наречений',
        given_name: 'Дмитро',
        surname: 'Грех',
        attributes: { Наречений: groom },
      },
      {
        role: 'наречена',
        given_name: 'Юлія',
        surname: 'Гук',
        attributes: { Наречена: bride },
      },
    ]);
  });

  it('keeps the deceased separate from the spouse', () => {
    const result = convert({
      Подія: 'Похорони',
      'Померла особа': 'Марія Шалавіга жінка Матвія Шалавіги',
    });
    expect(result.mentions).toMatchObject([
      { role: 'померла особа', given_name: 'Марія', surname: 'Шалавіга' },
    ]);
  });

  it('leaves unnamed births searchable without treating a status as a name', () => {
    const result = convert({
      Подія: 'Народження',
      'Ім’я дитини': 'мертвонароджене',
    });
    expect(result.mentions).toStrictEqual([]);
    expect(result.unresolved.attributes['Ім’я дитини']).toBe('мертвонароджене');
  });
});
