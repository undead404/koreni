// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';

import { listTables, readSource } from './source.mjs';
import { loadCluster } from './transform.mjs';

const registers = new Map();
const sourceIds = [
  'DAKheO-259-28-12-death',
  'DAKheO-259-28-17-Kozachi-Laheri-death',
  'DAKheO-259-28-18-Kozachi-Laheri-death',
  'DAKheO-259-28-4-Kozachi-Laheri-death',
];

beforeAll(async () => {
  for (const table of listTables()) {
    if (!sourceIds.includes(table.metadata.id)) continue;
    const { cluster, header, rows } = readSource(table);
    const { createTableConverter } = await loadCluster(cluster);
    registers.set(table.metadata.id, { rows, convert: createTableConverter(header, table.metadata.id) });
  }
});

function mentionsAt(tableId, sourceRow) {
  const { rows, convert } = registers.get(tableId);
  return convert(rows[sourceRow - 1], sourceRow).mentions;
}

describe('death registers with a separately named declarant', () => {
  it.each([
    [sourceIds[0], 133, '1892-05-29', 'Федоров', 'Іван', 'Іларіонович'],
    [sourceIds[1], 49, '1905-03-13', 'Федоров', 'Євфрем', 'Якович'],
    [sourceIds[3], 1, '1849-01-08', 'Алексієв', 'Фазонт?', null],
  ])('assigns the relationship to the declarant from %s row %i', (id, row, date, surname, given, middle) => {
    const mentions = mentionsAt(id, row);
    expect(mentions).toHaveLength(2);
    const [deceased, declarant] = mentions;
    expect(deceased).toMatchObject({ date, role: null, relationship: null, table_id: id, attributes: { source_row: row } });
    expect(declarant).toMatchObject({
      date, role: 'заявник', relationship: 'батько', table_id: id,
      surname, given_name: given, middle_name: middle, attributes: { source_row: row },
    });
    for (const column of ['Вік', 'р.н.', 'Причина']) {
      expect(deceased.attributes).toHaveProperty([column]);
      expect(declarant.attributes).not.toHaveProperty([column]);
    }
    expect(deceased.attributes).not.toHaveProperty(['ПІБ заявителя']);
  });

  it('keeps missing patronymics empty and preserves an ambiguous declarant name as written', () => {
    const [deceased, declarant] = mentionsAt(sourceIds[1], 69);
    expect(deceased).toMatchObject({ surname: 'Козоріз', given_name: 'Афанасій', middle_name: null });
    expect(declarant).toMatchObject({ surname: 'Козорізова', given_name: 'Євфросинія', relationship: 'мати' });
    const [, ambiguous] = mentionsAt(sourceIds[2], 193);
    expect(ambiguous).toMatchObject({
      surname: null, given_name: null, middle_name: null, role: 'заявник', relationship: 'батько',
      attributes: { mapping_status: 'name-as-written', 'ПІБ заявителя': 'Василь Іванович Подбернаго / Подберня?' },
    });
  });

  it('preserves a status in the source details without creating a second mention', () => {
    expect(mentionsAt(sourceIds[0], 30)).toMatchObject([{
      role: null, relationship: null, attributes: { 'ПІБ заявителя': 'не заміжня' },
    }]);
  });
});
