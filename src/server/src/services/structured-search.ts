import environment from '../environment.js';
import {
  structuredMeiliSchema,
  structuredSearchFields,
  type StructuredSearchQuery,
  structuredTablesSchema,
} from '../schemata.js';

import { reportError } from './bugsnag.js';

const facets = ['role', 'locale', 'table_id'] as const;
const searchableFields = new Map(Object.entries(structuredSearchFields));

function filtersFor(query: StructuredSearchQuery, excluded?: (typeof facets)[number]) {
  const filter: string[] = [];
  for (const facet of facets) {
    const value = query[facet];
    if (facet !== excluded && value) filter.push(facet + ' = ' + JSON.stringify(value));
  }
  if (query.from !== undefined) filter.push(`year_end >= ${query.from}`);
  if (query.to !== undefined) filter.push(`year_start <= ${query.to}`);
  return filter;
}

export default async function structuredSearch(query: StructuredSearchQuery, transport = fetch) {
  const key = environment.STRUCTURED_SEARCH_READ_KEY;
  if (!key) return null;
  const origin = `http://127.0.0.1:${environment.STRUCTURED_SEARCH_PORT}`;

  async function request(path: string, body: unknown, authorization: string): Promise<unknown> {
    const response = await transport(origin + path, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authorization}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Structured search upstream HTTP ${response.status}`);
    return response.json();
  }

  try {
    const attributesToSearchOn = searchableFields.get(query.field);
    const common = {
      indexUid: 'koreni_structured_mentions',
      q: query.q,
      matchingStrategy: 'all',
      attributesToSearchOn,
    };
    const active = facets.filter((facet) => query[facet]);
    const { results } = structuredMeiliSchema.parse(await request('/multi-search', {
      queries: [
        { ...common, filter: filtersFor(query), facets, page: query.page, hitsPerPage: 20 },
        ...active.map((facet) => ({ ...common, filter: filtersFor(query, facet), facets: [facet], limit: 0 })),
      ],
    }, key));
    const [matches, ...alternatives] = results;
    const counts = { ...matches.facetDistribution };
    for (const [index, facet] of active.entries()) {
      counts[facet] = alternatives.at(index)?.facetDistribution?.[facet] ?? {};
    }
    const tableIds = [...new Set([...Object.keys(Object.hasOwn(counts, 'table_id') ? counts.table_id : {}), ...matches.hits.map((hit) => hit.table_id)])];
    const tableHits = tableIds.length > 0 ? structuredTablesSchema.parse(await request('/indexes/koreni_structured_tables/search', {
      filter: 'table_id IN ' + JSON.stringify(tableIds),
      limit: tableIds.length,
    }, key)).hits : [];
    return {
      hits: matches.hits,
      tables: Object.fromEntries(tableHits.map((table) => [table.table_id, table])),
      facets: counts,
      page: matches.page,
      pages: matches.totalPages,
      total: matches.totalHits,
      capped: matches.totalHits >= 10_000,
      elapsed: matches.processingTimeMs,
    };
  } catch (error) {
    reportError(error);
    return null;
  }
}
