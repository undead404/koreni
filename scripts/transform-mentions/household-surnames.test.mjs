// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns } from './clusters/columns-111905518715.mjs';
import { loadTableConverter } from './transform.mjs';

const metadata = { id: 'households', archiveItems: ['ДАЖО-118-14-199а'] };

describe('surname indexes by household', () => {
  it('splits the list after reordering without inferring household roles or separating annotations', async () => {
    const header = columns.toReversed();
    const row = ['Никончук, Давыдюк (Савин)', '97'];
    const convert = await loadTableConverter({ header, rows: [row], metadata });
    const shared = {
      table_id: metadata.id,
      role: null,
      given_name: null,
      middle_name: null,
      relationship: null,
      date: null,
      archive_case: 'ДАЖО-118-14-199а',
      page: null,
      note: null,
      attributes: {
        source_row: 97,
        'Номер двору': '97',
        Прізвище: 'Никончук, Давыдюк (Савин)',
      },
    };
    expect(convert(row, 97)).toStrictEqual({
      mentions: [
        { ...shared, surname: 'Никончук' },
        { ...shared, surname: 'Давыдюк (Савин)' },
      ],
      unresolved: null,
    });
  });

  it('preserves repeated surnames in source order', async () => {
    const row = ['111', 'Гончар, Кузьмич, Гончар'];
    const convert = await loadTableConverter({
      header: columns,
      rows: [row],
      metadata,
    });
    expect(
      convert(row, 111).mentions.map((mention) => mention.surname),
    ).toStrictEqual(['Гончар', 'Кузьмич', 'Гончар']);
  });
});
