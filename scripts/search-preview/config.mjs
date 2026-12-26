import { env } from 'node:process';
import { fileURLToPath, URL } from 'node:url';

export const statePath = env.KORENI_PREVIEW_STATE_DIR || fileURLToPath(new URL('../../build/koreni-search-preview/', import.meta.url));
export const meiliPort = Number(env.KORENI_PREVIEW_MEILI_PORT || 7700);
export const meiliOrigin = 'http://127.0.0.1:' + meiliPort;
export const mentionsIndex = 'koreni_structured_mentions';
export const tablesIndex = 'koreni_structured_tables';

export const mentionsSettings = {
  searchableAttributes: ['surname', 'given_name', 'middle_name', 'role', 'relationship', 'note', 'archive_case', 'page', 'attribute_values', 'table_title', 'table_id', 'date'],
  filterableAttributes: ['role', 'locale', 'table_id', 'year_start', 'year_end', 'table_key', 'sequence', '_geo'],
  sortableAttributes: ['_geo'],
  pagination: { maxTotalHits: 10_000 },
  faceting: { maxValuesPerFacet: 100, sortFacetValuesBy: { table_id: 'count', role: 'count' } },
  displayedAttributes: ['id', 'role', 'surname', 'given_name', 'middle_name', 'relationship', 'date', 'note', 'archive_case', 'page', 'attribute_details', 'source_row', 'record_kind', 'table_id', '_geo'],
};

export const tableSettings = {
  searchableAttributes: ['title', 'table_id'],
  filterableAttributes: ['table_id'],
  displayedAttributes: ['table_id', 'title', 'years', 'archiveItems', 'author'],
};
