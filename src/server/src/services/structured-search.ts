import environment from '../environment.js';
import {
  structuredMeiliFacetsSchema,
  structuredMeiliResultSchema,
  structuredMeiliSchema,
  structuredSearchFields,
  type StructuredSearchQuery,
  structuredTablesSchema,
} from '../schemata.js';

import { reportError } from './bugsnag.js';

const facets = ['role', 'locale', 'table_id'] as const;
type SearchFacet = (typeof facets)[number];
const indexUid = 'koreni_structured_mentions';
const hitsPerPage = 20;
const searchableFields = new Map(Object.entries(structuredSearchFields));

function filtersFor(query: StructuredSearchQuery, excluded?: SearchFacet) {
  const filter: string[] = [];
  for (const facet of facets) {
    const value = query[facet];
    if (facet !== excluded && value) filter.push(facet + ' = ' + JSON.stringify(value));
  }
  if (query.from !== undefined) filter.push(`year_end >= ${query.from}`);
  if (query.to !== undefined) filter.push(`year_start <= ${query.to}`);
  return filter;
}

function translationsBySpelling({ q, translations }: StructuredSearchQuery) {
  const forms = new Map<string, string[]>();
  if (!q) return forms;
  const original = q.toLowerCase().normalize('NFC');
  const languageQueries = Object.entries(translations ?? {});
  for (const [locale, value] of languageQueries) {
    const text = value.toLowerCase().normalize('NFC');
    if (text === original) continue;
    const languages = forms.get(text) ?? [];
    languages.push(locale);
    forms.set(text, languages);
  }
  return forms;
}

export default async function structuredSearch(query: StructuredSearchQuery, transport = fetch) {
  const key = environment.STRUCTURED_SEARCH_READ_KEY;
  if (!key) return null;
  const origin = `http://127.0.0.1:${environment.STRUCTURED_SEARCH_PORT}`;

  async function request(path: string, body: unknown): Promise<unknown> {
    const response = await transport(origin + path, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Structured search upstream HTTP ${response.status}`);
    return response.json();
  }

  const common = { indexUid, q: query.q, matchingStrategy: 'all', attributesToSearchOn: searchableFields.get(query.field) };
  const active = facets.filter((facet) => query[facet]);
  const translations = translationsBySpelling(query);

  async function literalSearch() {
    const { results } = structuredMeiliSchema.parse(await request('/multi-search', {
      queries: [
        { ...common, filter: filtersFor(query), facets, page: query.page, hitsPerPage },
        ...active.map((facet) => ({ ...common, filter: filtersFor(query, facet), facets: [facet], limit: 0 })),
      ],
    }));
    return results;
  }

  function federate(pagination: { page: number; hitsPerPage: number } | { limit: number }, excluded?: SearchFacet) {
    const filter = filtersFor(query, excluded);
    const locale = excluded === 'locale' ? undefined : query.locale;
    const queries = [{ ...common, filter }];
    for (const [q, languages] of translations) {
      if (locale && !languages.includes(locale)) continue;
      const translatedFilter = locale ? filter : [...filter, 'locale IN ' + JSON.stringify(languages)];
      queries.push({ ...common, q, filter: translatedFilter });
    }
    return request('/multi-search', {
      queries,
      federation: {
        ...pagination,
        facetsByIndex: { [indexUid]: excluded ? [excluded] : facets },
        mergeFacets: { maxValuesPerFacet: 100 },
      },
    });
  }

  async function translatedHits() {
    return structuredMeiliResultSchema.parse(await federate({ page: query.page, hitsPerPage }));
  }

  function translatedSearch() {
    return Promise.all([
      translatedHits(),
      ...active.map(async (facet) => structuredMeiliFacetsSchema.parse(await federate({ limit: 0 }, facet))),
    ]);
  }

  try {
    const [matches, ...alternatives] = await (translations.size > 0 ? translatedSearch() : literalSearch());
    const counts = { ...matches.facetDistribution };
    for (const [index, facet] of active.entries()) {
      counts[facet] = alternatives.at(index)?.facetDistribution?.[facet] ?? {};
    }
    const tableIds = [...new Set([...Object.keys(Object.hasOwn(counts, 'table_id') ? counts.table_id : {}), ...matches.hits.map((hit) => hit.table_id)])];
    const tableHits = tableIds.length > 0 ? structuredTablesSchema.parse(await request('/indexes/koreni_structured_tables/search', {
      filter: 'table_id IN ' + JSON.stringify(tableIds),
      limit: tableIds.length,
    })).hits : [];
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
