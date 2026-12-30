// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-118594308016974.mjs';
import { loadTableConverter } from './transform.mjs';

describe('parish visitors with only the event year', () => {
  it('uses the year without adding a month or day, retaining the role and OCR note', async () => {
    const header = columns.toReversed();
    const note =
      'OCR: «Веледальца Колоний Изру…чистой Иосифа Олицкаго жена Сура»';
    const row = [
      'Олицкий',
      'Иосиф',
      '',
      'земледелец',
      'Излучистая (колония)',
      '',
      '',
      '',
      'батько',
      'народження',
      '1890',
      '1',
      note,
    ].toReversed();
    const metadata = { id: 'visitors', archiveItems: ['ДАДнО-193-3-216'] };
    const convert = await loadTableConverter({ header, rows: [row], metadata });
    expect(convert(row, 1)).toStrictEqual({
      mentions: [
        {
          table_id: metadata.id,
          surname: 'Олицкий',
          given_name: 'Иосиф',
          middle_name: null,
          role: 'батько',
          relationship: null,
          date: '1890',
          archive_case: 'ДАДнО-193-3-216',
          page: '1',
          note,
          attributes: {
            source_row: 1,
            'Стан/звання': 'земледелец',
            'Населений пункт': 'Излучистая (колония)',
            Подія: 'народження',
            Аркуш: '1',
          },
        },
      ],
      unresolved: null,
    });
  });
});
