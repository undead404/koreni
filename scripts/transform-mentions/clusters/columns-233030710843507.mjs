import { columns as participantColumns } from './columns-272019588990892.mjs';

export const columns = participantColumns.filter(
  (column) => column !== 'Аркуш',
);

export {
  createTableConverter,
  mapping,
  shouldInheritPage,
} from './columns-272019588990892.mjs';
