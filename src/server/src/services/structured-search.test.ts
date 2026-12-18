import { beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../logger.js';
import { structuredSearchQuerySchema } from '../schemata.js';

import { reportError } from './bugsnag.js';
import structuredSearch from './structured-search.js';

vi.mock('../environment.js', () => ({
  default: { STRUCTURED_SEARCH_PORT: 17_700, STRUCTURED_SEARCH_READ_KEY: 'test-search-key' },
}));
vi.mock('../logger.js', () => ({ logger: { error: vi.fn() } }));
vi.mock('./bugsnag.js', () => ({ reportError: vi.fn() }));

describe('structured search', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('keeps the other filters when retrieving counts for a selected role', async () => {
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({
        results: [
          { hits: [], totalHits: 1, page: 1, totalPages: 1, processingTimeMs: 1, facetDistribution: { role: { батько: 1 } } },
          { facetDistribution: { role: { батько: 1, мати: 2 } } },
          { facetDistribution: { locale: { uk: 1, pl: 3 } } },
        ],
      }));
    const result = await structuredSearch(structuredSearchQuerySchema.parse({
      q: 'Коваль', field: 'note', role: 'батько', locale: 'uk', from: 1850, to: 1870,
      geo: { lat: 48.75, lng: 28.08, radiusKm: 50 },
    }), { transport });
    expect(transport.mock.calls.at(0)?.[0]).toBe('http://127.0.0.1:17700/multi-search');
    const body = transport.mock.calls.at(0)?.[1]?.body;
    if (typeof body !== 'string') throw new Error('Expected request JSON');
    const sent: unknown = JSON.parse(body);
    expect(sent).toMatchObject({
      queries: [
        { attributesToSearchOn: ['note'], filter: ['role = "батько"', 'locale = "uk"', 'year_end >= 1850', 'year_start <= 1870', '_geoRadius(48.75, 28.08, 50000)'] },
        { filter: ['locale = "uk"', 'year_end >= 1850', 'year_start <= 1870', '_geoRadius(48.75, 28.08, 50000)'] },
        { filter: ['role = "батько"', 'year_end >= 1850', 'year_start <= 1870', '_geoRadius(48.75, 28.08, 50000)'] },
      ],
    });
    expect(result?.facets).toStrictEqual({ role: { батько: 1, мати: 2 }, locale: { uk: 1, pl: 3 } });
  });

  it('rejects out-of-contract fields', () => {
    expect(structuredSearchQuerySchema.safeParse({ from: 1900, to: 1800 }).success).toBe(false);
    expect(structuredSearchQuerySchema.safeParse({ filter: ['x = y'] }).success).toBe(false);
  });

  it.each([
    [{ lat: 91, lng: 30, radiusKm: 50 }, 'lat'],
    [{ lat: 50, lng: -181, radiusKm: 50 }, 'lng'],
    [{ lat: 50, lng: 30, radiusKm: 501 }, 'radiusKm'],
    [{ lat: 50, lng: 30, radiusKm: 0 }, 'radiusKm'],
    [{ lat: 50, lng: 30, radiusKm: 1.5 }, 'radiusKm'],
    [{ lat: '50', lng: 30, radiusKm: 50 }, 'lat'],
    [{ lat: 50, radiusKm: 50 }, 'lng'],
  ])('rejects invalid coordinates or radius (%j)', (geo, field) => {
    const parsed = structuredSearchQuerySchema.safeParse({ geo });
    expect(parsed.error?.issues.map((issue) => issue.path)).toStrictEqual([['geo', field]]);
  });

  it('allows a radius for search without text', async () => {
    const query = structuredSearchQuerySchema.parse({ geo: { lat: 0, lng: 0, radiusKm: 1 } });
    const transport = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      results: [{ hits: [], totalHits: 0, page: 1, totalPages: 0, processingTimeMs: 1 }],
    }));
    await structuredSearch(query, { transport });
    const body = transport.mock.calls[0]?.[1]?.body;
    if (typeof body !== 'string') throw new Error('Expected request JSON');
    expect(JSON.parse(body)).toMatchObject({
      queries: [{ q: '', filter: ['_geoRadius(0, 0, 1000)'], page: 1 }],
    });
  });

  it('logs a Meilisearch rejection with its request ID and machine error ID', async () => {
    const query = structuredSearchQuerySchema.parse({ q: 'private search term' });
    const transport = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      code: 'invalid_api_key', message: 'private search term and test-search-key',
    }, { status: 403 }));

    await expect(structuredSearch(query, { transport, requestId: 'auth-rejection' })).resolves.toBeNull();
    const fields = {
      requestId: 'auth-rejection', meiliPort: 17_700, operation: 'literal_search', upstreamPath: '/multi-search',
      facet: undefined, upstreamStatus: 403, upstreamErrorId: 'invalid_api_key', reason: 'upstream_http_error',
    };
    expect(logger.error).toHaveBeenCalledExactlyOnceWith('dependency.meilisearch.search_failed', fields);
    expect(reportError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      message: 'Structured search failed (upstream_http_error)',
    }), fields);
  });

  it.each([
    [new TypeError('fetch failed', { cause: Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' }) }), 'upstream_transport_error', 'ECONNREFUSED'],
    [new DOMException('deadline exceeded', 'TimeoutError'), 'upstream_timeout', undefined],
  ])('distinguishes search transport failures (%s)', async (error, reason, networkErrorId) => {
    const transport = vi.fn<typeof fetch>().mockRejectedValue(error);
    await expect(structuredSearch(structuredSearchQuerySchema.parse({}), { transport })).resolves.toBeNull();
    expect(logger.error).toHaveBeenCalledExactlyOnceWith('dependency.meilisearch.search_failed', expect.objectContaining({
      reason, operation: 'literal_search', upstreamPath: '/multi-search',
    }));
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.networkErrorId).toBe(networkErrorId);
    expect(reportError).toHaveBeenCalledOnce();
  });

  it('identifies an invalid table lookup response after a successful search', async () => {
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ results: [{
        hits: [], totalHits: 1, page: 1, totalPages: 1, processingTimeMs: 1, facetDistribution: { table_id: { source: 1 } },
      }] }))
      .mockResolvedValueOnce(Response.json({ hits: [{ table_id: 'source' }] }));

    await expect(structuredSearch(structuredSearchQuerySchema.parse({}), { transport })).resolves.toBeNull();
    expect(logger.error).toHaveBeenCalledExactlyOnceWith('dependency.meilisearch.search_failed', expect.objectContaining({
      reason: 'invalid_upstream_schema', operation: 'table_lookup',
      upstreamPath: '/indexes/koreni_structured_tables/search', upstreamStatus: 200, issueCount: 4,
    }));
  });

  it('combines language-scoped queries with the original and preserves disjunctive facets', async () => {
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({
        hits: [], totalHits: 24, page: 2, totalPages: 2, processingTimeMs: 1, facetDistribution: { table_id: { source: 24 } },
      }))
      .mockResolvedValueOnce(Response.json({ facetDistribution: { role: { батько: 24, мати: 10 } } }))
      .mockResolvedValueOnce(Response.json({ facetDistribution: { locale: { uk: 24, ru: 12 } } }))
      .mockResolvedValueOnce(Response.json({ hits: [] }));
    const result = await structuredSearch(structuredSearchQuerySchema.parse({
      q: 'Koval', translations: { pl: 'koval', uk: 'ковал', ru: 'ковал' }, field: 'surname',
      locale: 'uk', role: 'батько', from: 1900, page: 2,
      geo: { lat: 48.75, lng: 28.08, radiusKm: 500 },
    }), { transport });

    expect(result).toMatchObject({ total: 24, page: 2, pages: 2, facets: {
      table_id: { source: 24 }, role: { батько: 24, мати: 10 }, locale: { uk: 24, ru: 12 },
    } });
    const bodies = transport.mock.calls.map(([, options]) => {
      if (typeof options?.body !== 'string') throw new Error('Expected request JSON');
      const body: unknown = JSON.parse(options.body);
      return body;
    });
    const radiusFilter = '_geoRadius(48.75, 28.08, 500000)';
    expect(bodies.slice(0, 3)).toMatchObject([
      { federation: { page: 2, hitsPerPage: 20, mergeFacets: { maxValuesPerFacet: 100 } }, queries: [
        { q: 'Koval', attributesToSearchOn: ['surname'], filter: ['role = "батько"', 'locale = "uk"', 'year_end >= 1900', radiusFilter] },
        { q: 'ковал', filter: ['role = "батько"', 'locale = "uk"', 'year_end >= 1900', radiusFilter] },
      ] },
      { federation: { limit: 0, facetsByIndex: { koreni_structured_mentions: ['role'] } }, queries: [
        { q: 'Koval', filter: ['locale = "uk"', 'year_end >= 1900', radiusFilter] },
        { q: 'ковал', filter: ['locale = "uk"', 'year_end >= 1900', radiusFilter] },
      ] },
      { federation: { limit: 0, facetsByIndex: { koreni_structured_mentions: ['locale'] } }, queries: [
        { q: 'Koval', filter: ['role = "батько"', 'year_end >= 1900', radiusFilter] },
        { q: 'ковал', filter: ['role = "батько"', 'year_end >= 1900', radiusFilter, 'locale IN ["uk","ru"]'] },
      ] },
    ]);
  });
});
