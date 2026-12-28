// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { columns as churchColumns } from './clusters/columns-76346459084085.mjs';
import { columns as undatedColumns } from './clusters/columns-159976111489266.mjs';
import { columns as readingColumns } from './clusters/columns-233030710843507.mjs';
import { columns as unpaginatedColumns } from './clusters/columns-263600889260490.mjs';
import { columns } from './clusters/columns-272019588990892.mjs';
import { loadTableConverter } from './transform.mjs';

const metadata = {
  id: 'visitors',
  archiveItems: ['ДАХеО-328-8-40', 'ДАХеО-328-8-41'],
};

describe('visitors in parish registers', () => {
  it('preserves uncertain readings and approximate case years without assigning an event date', async () => {
    const header = readingColumns.toReversed();
    const note =
      'Запасный рядовый Григорий Иосифов Сташенко и Никопольскаго мещанина Петра Мефодиева [Куцеволова жена]';
    const row = [
      'Куцевола',
      'Анастасия',
      '',
      'жена мещанина',
      'хрещена',
      'народження',
      '',
      '40',
      '≈1903',
      'неоднозначне',
      note,
    ].toReversed();
    const convert = await loadTableConverter({
      header,
      rows: [row],
      metadata: {
        id: metadata.id,
        archiveItems: ['ДАХеО-328-10-39', 'ДАХеО-328-10-40'],
      },
    });
    expect(convert(row, 5)).toStrictEqual({
      mentions: [
        {
          table_id: metadata.id,
          surname: 'Куцевола',
          given_name: 'Анастасия',
          middle_name: null,
          role: 'хрещена',
          relationship: null,
          date: null,
          archive_case: '40',
          page: null,
          note,
          attributes: {
            source_row: 5,
            'Стан/звання': 'жена мещанина',
            Подія: 'народження',
            Справа: '40',
            'Роки справи': '≈1903',
            'Прочитання прізвища': 'неоднозначне',
          },
        },
      ],
      unresolved: null,
    });
  });

  it('keeps inventory and church alongside the case without dating the event', async () => {
    const header = churchColumns.toReversed();
    const note = '… Анна Матвеева Кузьменко(?)';
    const row = [
      'Кузьменко',
      'Анна',
      'Матвеева',
      'мещанка',
      'наречена',
      'шлюб',
      '11',
      '1',
      '≈1905–1906',
      'Миколаївська ц. при дитячому притулку',
      'неоднозначне',
      note,
    ].toReversed();
    const convert = await loadTableConverter({
      header,
      rows: [row],
      metadata: {
        id: metadata.id,
        archiveItems: ['ДАХеО-328-11-1', 'ДАХеО-328-13-2'],
      },
    });
    expect(convert(row, 1)).toStrictEqual({
      mentions: [
        {
          table_id: metadata.id,
          surname: 'Кузьменко',
          given_name: 'Анна',
          middle_name: 'Матвеева',
          role: 'наречена',
          relationship: null,
          date: null,
          archive_case: '1',
          page: null,
          note,
          attributes: {
            source_row: 1,
            'Стан/звання': 'мещанка',
            Подія: 'шлюб',
            Опис: '11',
            Справа: '1',
            'Роки справи': '≈1905–1906',
            Церква: 'Миколаївська ц. при дитячому притулку',
            'Прочитання прізвища': 'неоднозначне',
          },
        },
      ],
      unresolved: null,
    });
  });

  it('keeps case years as attributes when the register has no event date or folio', async () => {
    const header = undatedColumns.toReversed();
    const note =
      'Екатеринославской губернии … местечка Никополя жительку поселянку вдову Авдотью Шутьковну';
    const row = [
      'Шутьковна',
      'Авдотья',
      '',
      'поселянка, вдова',
      'наречена',
      'шлюб',
      '1',
      '1821',
      'однозначне',
      note,
    ].toReversed();
    const convert = await loadTableConverter({
      header,
      rows: [row],
      metadata: {
        id: metadata.id,
        archiveItems: ['ДАХеО-169-1-1', 'ДАХеО-169-1-8'],
      },
    });
    expect(convert(row, 1)).toStrictEqual({
      mentions: [
        {
          table_id: metadata.id,
          surname: 'Шутьковна',
          given_name: 'Авдотья',
          middle_name: null,
          role: 'наречена',
          relationship: null,
          date: null,
          archive_case: '1',
          page: null,
          note,
          attributes: {
            source_row: 1,
            'Стан/звання': 'поселянка, вдова',
            Подія: 'шлюб',
            Справа: '1',
            'Роки справи': '1821',
            'Прочитання прізвища': 'однозначне',
          },
        },
      ],
      unresolved: null,
    });
  });

  it('uses the event year even when the case year differs and no folio is supplied', async () => {
    const header = unpaginatedColumns.toReversed();
    const note =
      'сын военнаго мазирова местечка Никополу Яка теринославский губернии Лета оумершаго';
    const row = [
      'Чуприна',
      'Тимофей',
      'Андреев',
      'сын военнаго матроса',
      'померлий',
      'смерть',
      '1905',
      '32',
      '1911',
      note,
    ].toReversed();
    const convert = await loadTableConverter({
      header,
      rows: [row],
      metadata: {
        id: metadata.id,
        archiveItems: ['ДАХеО-328-2-32', 'ДАХеО-328-2-36'],
      },
    });
    expect(convert(row, 12)).toStrictEqual({
      mentions: [
        {
          table_id: metadata.id,
          surname: 'Чуприна',
          given_name: 'Тимофей',
          middle_name: 'Андреев',
          role: 'померлий',
          relationship: null,
          date: '1905',
          archive_case: '32',
          page: null,
          note,
          attributes: {
            source_row: 12,
            'Стан/звання': 'сын военнаго матроса',
            Подія: 'смерть',
            Справа: '32',
            'Роки справи': '1911',
          },
        },
      ],
      unresolved: null,
    });
  });

  it('reads month and year in reordered columns and keeps the unverified text as a note', async () => {
    const header = columns.toReversed();
    const note =
      'вольный матрос Стефан Алексеев Кривой и за жена его Анастасия';
    const row = [
      'Кривой',
      'Стефан',
      'Алексеев',
      'вольный матрос',
      'батько',
      'народження',
      '02.1915',
      '40',
      'арк.4 зв.–5',
      '1912–1915',
      'однозначне',
      note,
    ].toReversed();
    const convert = await loadTableConverter({ header, rows: [row], metadata });
    expect(convert(row, 1)).toStrictEqual({
      mentions: [
        {
          table_id: metadata.id,
          surname: 'Кривой',
          given_name: 'Стефан',
          middle_name: 'Алексеев',
          role: 'батько',
          relationship: null,
          date: '1915-02',
          archive_case: '40',
          page: 'арк.4 зв.–5',
          note,
          attributes: {
            source_row: 1,
            'Стан/звання': 'вольный матрос',
            Подія: 'народження',
            'Дата події': '02.1915',
            Справа: '40',
            Аркуш: 'арк.4 зв.–5',
            'Роки справи': '1912–1915',
            'Прочитання прізвища': 'однозначне',
          },
        },
      ],
      unresolved: null,
    });
  });

  it('preserves descending folios and leaves missing dates and pages empty', async () => {
    const rows = [
      [
        'Баклан',
        'Иоанн',
        'Сергиев',
        'мещанин',
        'хрещений',
        'народження',
        '',
        '41',
        'арк.4 зв.–3',
        '1916–1917',
        'неоднозначне',
        '',
      ],
      [
        'Лещенко',
        '',
        'Власиев',
        '',
        'батько',
        'народження',
        '',
        '41',
        '',
        '1916–1917',
        '',
        '',
      ],
    ];
    const convert = await loadTableConverter({
      header: columns,
      rows,
      metadata,
    });
    expect(
      rows.map((row, index) => {
        const {
          page,
          date,
          role,
          given_name: given,
        } = convert(row, index + 1).mentions[0];
        return [page, date, role, given];
      }),
    ).toStrictEqual([
      ['арк.4 зв.–3', null, 'хрещений', 'Иоанн'],
      [null, null, 'батько', null],
    ]);
  });
});
