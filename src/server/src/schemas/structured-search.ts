import { z } from 'zod';

export const structuredSearchFields = {
  surname: ['surname'],
  given_name: ['given_name'],
  middle_name: ['middle_name'],
  role: ['role'],
  relationship: ['relationship'],
  note: ['note'],
  attributes: ['attribute_values'],
  table: ['table_title', 'table_id'],
  date: ['date'],
};

const translatedQuery = z.string().trim().min(1).max(200);
export const structuredSearchQuerySchema = z.strictObject({
  q: z.string().trim().max(200).default(''),
  translations: z.strictObject({ uk: translatedQuery, ru: translatedQuery, pl: translatedQuery }).partial().optional(),
  field: z.enum(['all', ...Object.keys(structuredSearchFields)]).default('all'),
  role: z.string().max(200).optional(),
  locale: z.enum(['uk', 'ru', 'pl']).optional(),
  table_id: z.string().max(200).optional(),
  from: z.number().int().min(1000).max(2099).optional(),
  to: z.number().int().min(1000).max(2099).optional(),
  geo: z.strictObject({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    radiusKm: z.number().int().min(1).max(500),
  }).optional(),
  page: z.number().int().min(1).max(500).default(1),
}).refine(({ from, to }) => from === undefined || to === undefined || from <= to);

export type StructuredSearchQuery = z.infer<typeof structuredSearchQuerySchema>;

const optionalText = z.string().nullish();
const structuredHitSchema = z.object({
  id: z.string(),
  table_id: z.string(),
  source_row: z.number(),
  record_kind: z.enum(['mention', 'name_as_written', 'source_row']),
  given_name: optionalText,
  middle_name: optionalText,
  surname: optionalText,
  role: optionalText,
  relationship: optionalText,
  date: optionalText,
  archive_case: optionalText,
  page: optionalText,
  note: optionalText,
  attribute_details: z.string(),
});

export const structuredMeiliFacetsSchema = z.object({ facetDistribution: z.record(z.string(), z.record(z.string(), z.number())).optional() });
export const structuredMeiliResultSchema = structuredMeiliFacetsSchema.extend({
  hits: z.array(structuredHitSchema),
  totalHits: z.number(),
  page: z.number(),
  totalPages: z.number(),
  processingTimeMs: z.number(),
});
export const structuredMeiliSchema = z.object({ results: z.tuple([structuredMeiliResultSchema]).rest(structuredMeiliFacetsSchema) });
export const structuredMeiliErrorSchema = z.object({ code: z.string().max(100).regex(/^[a-z][a-z0-9_]*$/u) });

export const structuredTablesSchema = z.object({
  hits: z.array(z.object({
    table_id: z.string(),
    title: z.string(),
    years: z.array(z.number()),
    archiveItems: z.array(z.string()),
    author: z.string(),
  })),
});
