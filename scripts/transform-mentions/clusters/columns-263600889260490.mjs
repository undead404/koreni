import {
  columns as participantColumns,
} from './columns-272019588990892.mjs';

// Same participants and event dates, without folio or surname reading.
export const columns = participantColumns.filter(
  (column) => column !== 'Аркуш' && column !== 'Прочитання прізвища',
);


export {createTableConverter, mapping, shouldInheritPage} from './columns-272019588990892.mjs';