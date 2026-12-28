// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-157255514065735.mjs';
import { loadTableConverter } from './transform.mjs';

const metadata = { id: 'births', archiveItems: ['ЦДІАЛ-201-4а-2082'] };

describe('parish births with separate parent surnames', () => {
  it('joins the child name and keeps uncertain readings with the correct parent after reordering', async () => {
    const header = columns.toReversed();
    const row = [
      '8',
      '81',
      '27.08.1817н',
      '',
      '',
      'Малетич',
      'Марія',
      'Малетич',
      'Іван',
      '',
      'Трещеляк?',
      'Катерина',
      '(Тріщило?)',
      '',
      'ЦДІАЛ 201/4а/2082',
    ].toReversed();
    const convert = await loadTableConverter({ header, rows: [row], metadata });
    const shared = {
      table_id: metadata.id,
      date: '1817-08-27',
      middle_name: null,
      relationship: null,
      archive_case: 'ЦДІАЛ-201-4а-2082',
      page: null,
      note: null,
    };
    const attributes = {
      source_row: 8,
      '№': '8',
      '№хати': '81',
      'Дата (н)': '27.08.1817н',
      Архів: 'ЦДІАЛ 201/4а/2082',
    };
    expect(convert(row, 8)).toStrictEqual({
      mentions: [
        {
          ...shared,
          role: 'дитина',
          surname: 'Малетич',
          given_name: 'Марія',
          attributes,
        },
        {
          ...shared,
          role: 'батько',
          surname: 'Малетич',
          given_name: 'Іван',
          attributes,
        },
        {
          ...shared,
          role: 'мати',
          surname: 'Трещеляк?',
          given_name: 'Катерина',
          attributes: { ...attributes, 'Батьки мами': '(Тріщило?)' },
        },
      ],
      unresolved: null,
    });
  });

  it('leaves the mother’s surname empty when only her given name is recorded', async () => {
    const row = [
      '11',
      '85',
      '24.10.1817н',
      '',
      '',
      'Рущак',
      'Василь',
      'Рущак',
      'Іван',
      '',
      '',
      'Пелагія',
      '',
      '',
      'ЦДІАЛ 201/4а/2082',
    ];
    const convert = await loadTableConverter({
      header: columns,
      rows: [row],
      metadata,
    });
    const mother = convert(row, 11).mentions.find(
      (mention) => mention.role === 'мати',
    );
    expect(mother.given_name).toBe('Пелагія');
    expect(mother.surname).toBeNull();
  });

  it('retains the absence markers without creating a mother named нема', async () => {
    const row = [
      '4',
      '34',
      '28.04.1785н',
      '',
      '',
      'Євчак',
      'Єва/Євка',
      'Євчак',
      'Василь',
      '',
      'нема',
      'нема',
      '',
      'Ластовецький Ян',
      'ЦДІАЛ 201/4а/1087',
    ];
    const convert = await loadTableConverter({
      header: columns,
      rows: [row],
      metadata: { id: 'births', archiveItems: ['ЦДІАЛ-201-4а-1087'] },
    });
    const result = convert(row, 4);
    expect(
      result.mentions.map(({ role, given_name }) => [role, given_name]),
    ).toStrictEqual([
      ['дитина', 'Єва/Євка'],
      ['батько', 'Василь'],
    ]);
    expect(result.mentions[0].attributes['Прізвище мами']).toBe('нема');
    expect(result.mentions[0].attributes["Ім'я мами"]).toBe('нема');
    expect(result.unresolved).toBeNull();
  });

  it('retains the two explicit absence readings after reordering without inventing a mother', async () => {
    const header = columns.toReversed();
    const row = [
      '1',
      '_',
      '01.07.1785н',
      '',
      '',
      'Гаврилів',
      'Олекса',
      'Гаврилів',
      'Олекса',
      '',
      'без прізвища',
      'без імені',
      '',
      '',
      'ЦДІАЛ 201/4а/435',
    ].toReversed();
    const convert = await loadTableConverter({
      header,
      rows: [row],
      metadata: { id: 'borynia', archiveItems: ['ЦДІАЛ-201-4а-435'] },
    });
    const result = convert(row, 1);
    expect(
      result.mentions.map(({ role, surname, given_name }) => [
        role,
        surname,
        given_name,
      ]),
    ).toStrictEqual([
      ['дитина', 'Гаврилів', 'Олекса'],
      ['батько', 'Гаврилів', 'Олекса'],
    ]);
    expect(result.mentions[0].attributes['Прізвище мами']).toBe('без прізвища');
    expect(result.mentions[0].attributes["Ім'я мами"]).toBe('без імені');
    expect(result.unresolved).toBeNull();
  });
});
