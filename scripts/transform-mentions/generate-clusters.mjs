import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { stdout } from 'node:process';

import { deriveMapping } from './derive-mapping.mjs';
import { clusterScriptName, clustersFolder, discoverClusters, listTables } from './source.mjs';

for (const [id, { tables }] of discoverClusters(listTables())) {
  const filename = path.join(clustersFolder, clusterScriptName(id));
  if (existsSync(filename)) continue;
  const [{ header }] = tables;
  const mapping = deriveMapping(id, header, tables);
  const script = 'import { createConverter } from "../convert-row.mjs";\n\n'
    + 'export const columns = ' + JSON.stringify(header, null, 2) + ';\n'
    + 'export const mapping = ' + JSON.stringify(mapping, null, 2) + ';\n\n'
    + 'export function createTableConverter(header, tableId) {\n'
    + '  return createConverter(header, mapping, tableId);\n'
    + '}\n';
  writeFileSync(filename, script, { flag: 'wx' });
  stdout.write('Created ' + filename + '\n');
}
