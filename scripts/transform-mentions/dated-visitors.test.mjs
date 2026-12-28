// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-232801421258673.mjs';
import { loadTableConverter } from './transform.mjs';

describe('parish visitors with a separate event year', () => {
  it('uses the recorded year and retains the uncertain month after reordering', async () => {
    const header = columns.toReversed();
    const row = [
      'Клещ',
      'Терентий',
      'Гаврилович',
      '?',
      '',
      '…шинская?',
      'Каневский',
      'Киевская',
      'батько?',
      'народження',
      'лютий?',
      '1910',
      '1 зв.',
      'мати Елисавета Симеоновна',
    ].toReversed();
    const metadata = { id: 'visitors', archiveItems: ['ДАДнО-193-3-685'] };
    const convert = await loadTableConverter({ header, rows: [row], metadata });
    expect(convert(row, 3)).toStrictEqual({
      mentions: [
        {
          table_id: metadata.id,
          surname: 'Клещ',
          given_name: 'Терентий',
          middle_name: 'Гаврилович',
          role: 'батько?',
          relationship: null,
          date: '1910',
          archive_case: 'ДАДнО-193-3-685',
          page: '1 зв.',
          note: 'мати Елисавета Симеоновна',
          attributes: {
            source_row: 3,
            'Стан/звання': '?',
            Волость: '…шинская?',
            Повіт: 'Каневский',
            Губернія: 'Киевская',
            Подія: 'народження',
            Дата: 'лютий?',
            Аркуш: '1 зв.',
          },
        },
      ],
      unresolved: null,
    });
  });
});
