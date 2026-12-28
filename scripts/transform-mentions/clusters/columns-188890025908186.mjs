import { columns as registerColumns } from './columns-145729888199749.mjs';

// The scan column is optional in these parish registers. All fields bind by heading.
export const columns = registerColumns.filter((column) => column !== 'Скан (зображення)');
export { createTableConverter, mapping } from './columns-145729888199749.mjs';
