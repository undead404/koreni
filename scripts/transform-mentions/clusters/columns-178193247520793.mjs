import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = [
  'Дата вінчання',
  'Наречений',
  'Вік нареченого',
  'Наречена',
  'Вік нареченої',
];
const [date, groom, groomAge, bride, brideAge] = columnReference(columns);

const mapping = {
  people: [
    {
      role: 'наречений',
      fields: { combined: [groom] },
      attributes: [groomAge],
      nameOrder: 'given-patronymic-surname',
    },
    {
      role: 'наречена',
      fields: { combined: [bride] },
      attributes: [brideAge],
      nameOrder: 'given-patronymic-surname',
    },
  ],
  dateColumns: [date],
};

export function createTableConverter(header, tableId) {
  return createConverter(header, mapping, tableId);
}
