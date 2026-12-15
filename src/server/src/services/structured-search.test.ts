import { describe, expect, it, vi } from 'vitest';

import { structuredSearchQuerySchema } from '../schemata.js';

import structuredSearch from './structured-search.js';

vi.mock('../environment.js', () => ({
  default: { STRUCTURED_SEARCH_PORT: 17_700, STRUCTURED_SEARCH_READ_KEY: 'test-search-key' },
}));
vi.mock('./bugsnag.js', () => ({ reportError: vi.fn() }));

describe('structured search', () => {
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
    }), transport);
    expect(transport.mock.calls.at(0)?.[0]).toBe('http://127.0.0.1:17700/multi-search');
    const body = transport.mock.calls.at(0)?.[1]?.body;
    if (typeof body !== 'string') throw new Error('Expected request JSON');
    const sent: unknown = JSON.parse(body);
    expect(sent).toMatchObject({
      queries: [
        { attributesToSearchOn: ['note'], filter: ['role = "батько"', 'locale = "uk"', 'year_end >= 1850', 'year_start <= 1870'] },
        { filter: ['locale = "uk"', 'year_end >= 1850', 'year_start <= 1870'] },
        { filter: ['role = "батько"', 'year_end >= 1850', 'year_start <= 1870'] },
      ],
    });
    expect(result?.facets).toStrictEqual({ role: { батько: 1, мати: 2 }, locale: { uk: 1, pl: 3 } });
  });

  it('rejects out-of-contract fields and handles an unavailable upstream', async () => {
    expect(structuredSearchQuerySchema.safeParse({ from: 1900, to: 1800 }).success).toBe(false);
    expect(structuredSearchQuerySchema.safeParse({ filter: ['x = y'] }).success).toBe(false);
    const transport = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}, { status: 503 }));
    await expect(structuredSearch(structuredSearchQuerySchema.parse({}), transport)).resolves.toBeNull();
  });
});
