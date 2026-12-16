import type { ZodType } from 'zod';

import environment from '../environment.js';
import { type LogFields, logger } from '../logger.js';
import {
  structuredMeiliErrorSchema,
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
const networkErrorIds = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET']);

interface SearchOptions {
  requestId?: string;
  transport?: typeof fetch;
}

class MeiliSearchFailure extends Error {
  constructor(readonly reason: string, readonly details: LogFields) {
    super(`Structured search failed (${reason})`);
  }
}

function transportFailure(error: unknown, details: LogFields) {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return new MeiliSearchFailure('upstream_timeout', details);
  }
  const source: unknown = error instanceof Error ? error.cause ?? error : error;
  const id = source && typeof source === 'object' && 'code' in source ? source.code : undefined;
  const networkErrorId = typeof id === 'string' && networkErrorIds.has(id) ? id : undefined;
  const reason = error instanceof SyntaxError ? 'invalid_upstream_json' : 'upstream_transport_error';
  return new MeiliSearchFailure(reason, { ...details, networkErrorId });
}

function filtersFor(query: StructuredSearchQuery, excluded?: SearchFacet) {
  const filter: string[] = [];
  for (const facet of facets) {
    const value = query[facet];
    if (facet !== excluded && value) filter.push(facet + ' = ' + JSON.stringify(value));
  }
  if (query.from !== undefined) filter.push(`year_end >= ${query.from}`);
  if (query.to !== undefined) filter.push(`year_start <= ${query.to}`);
  if (query.geo) {
    const { lat, lng, radiusKm } = query.geo;
    filter.push(`_geoRadius(${lat}, ${lng}, ${radiusKm * 1000})`);
  }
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

export default async function structuredSearch(query: StructuredSearchQuery, { requestId, transport = fetch }: SearchOptions = {}) {
  const key = environment.STRUCTURED_SEARCH_READ_KEY;
  const meiliPort = environment.STRUCTURED_SEARCH_PORT;
  const logContext = { requestId, meiliPort };
  if (!key) {
    logger.warn('dependency.meilisearch.search_failed', { ...logContext, reason: 'missing_read_key' });
    return null;
  }
  const origin = `http://127.0.0.1:${meiliPort}`;

  async function request<Output>(operation: string, path: string, body: unknown, schema: ZodType<Output>, facet?: SearchFacet) {
    const details = { operation, upstreamPath: path, facet };
    let response: Response;
    try {
      response = await transport(origin + path, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });
    } catch (error) {
      throw transportFailure(error, details);
    }

    const upstream = { ...details, upstreamStatus: response.status };
    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      if (response.ok) throw transportFailure(error, upstream);
    }
    if (!response.ok) {
      const parsed = structuredMeiliErrorSchema.safeParse(payload);
      throw new MeiliSearchFailure('upstream_http_error', { ...upstream, upstreamErrorId: parsed.data?.code });
    }
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new MeiliSearchFailure('invalid_upstream_schema', { ...upstream, issueCount: parsed.error.issues.length });
    }
    return parsed.data;
  }

  const common = { indexUid, q: query.q, matchingStrategy: 'all', attributesToSearchOn: searchableFields.get(query.field) };
  const active = facets.filter((facet) => query[facet]);
  const translations = translationsBySpelling(query);

  async function literalSearch() {
    const { results } = await request('literal_search', '/multi-search', {
      queries: [
        { ...common, filter: filtersFor(query), facets, page: query.page, hitsPerPage },
        ...active.map((facet) => ({ ...common, filter: filtersFor(query, facet), facets: [facet], limit: 0 })),
      ],
    }, structuredMeiliSchema);
    return results;
  }

  function federationQuery(pagination: { page: number; hitsPerPage: number } | { limit: number }, excluded?: SearchFacet) {
    const filter = filtersFor(query, excluded);
    const locale = excluded === 'locale' ? undefined : query.locale;
    const queries = [{ ...common, filter }];
    for (const [q, languages] of translations) {
      if (locale && !languages.includes(locale)) continue;
      const translatedFilter = locale ? filter : [...filter, 'locale IN ' + JSON.stringify(languages)];
      queries.push({ ...common, q, filter: translatedFilter });
    }
    return {
      queries,
      federation: {
        ...pagination,
        facetsByIndex: { [indexUid]: excluded ? [excluded] : facets },
        mergeFacets: { maxValuesPerFacet: 100 },
      },
    };
  }

  function translatedSearch() {
    return Promise.all([
      request('federated_search', '/multi-search', federationQuery({ page: query.page, hitsPerPage }), structuredMeiliResultSchema),
      ...active.map((facet) => request('federated_facets', '/multi-search', federationQuery({ limit: 0 }, facet), structuredMeiliFacetsSchema, facet)),
    ]);
  }

  try {
    const [matches, ...alternatives] = await (translations.size > 0 ? translatedSearch() : literalSearch());
    const counts = { ...matches.facetDistribution };
    for (const [index, facet] of active.entries()) {
      counts[facet] = alternatives.at(index)?.facetDistribution?.[facet] ?? {};
    }
    const tableIds = [...new Set([...Object.keys(Object.hasOwn(counts, 'table_id') ? counts.table_id : {}), ...matches.hits.map((hit) => hit.table_id)])];
    const tableResult = tableIds.length > 0 ? await request('table_lookup', '/indexes/koreni_structured_tables/search', {
      filter: 'table_id IN ' + JSON.stringify(tableIds),
      limit: tableIds.length,
    }, structuredTablesSchema) : undefined;
    return {
      hits: matches.hits,
      tables: Object.fromEntries((tableResult?.hits ?? []).map((table) => [table.table_id, table])),
      facets: counts,
      page: matches.page,
      pages: matches.totalPages,
      total: matches.totalHits,
      capped: matches.totalHits >= 10_000,
      elapsed: matches.processingTimeMs,
    };
  } catch (error) {
    const failure = error instanceof MeiliSearchFailure ? error : new MeiliSearchFailure('unexpected_error', {});
    const fields = { ...logContext, ...failure.details, reason: failure.reason };
    logger.error('dependency.meilisearch.search_failed', fields);
    reportError(failure, fields);
    return null;
  }
}
