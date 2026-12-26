import { z } from 'zod';

export const structuredSearchCenterSchema = z.string()
  .regex(/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?,-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/iu)
  .transform((value) => value.split(',').map(Number))
  .pipe(z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]));

export const structuredSearchRadiusSchema = z.string()
  .regex(/^\d{1,3}$/u)
  .transform(Number)
  .pipe(z.number().int().min(1).max(500));

const text = z.string().nullish();
const structuredHitSchema = z.object({
  id: z.string(),
  table_id: z.string(),
  source_row: z.number(),
  record_kind: z.enum(['mention', 'name_as_written', 'source_row']),
  given_name: text,
  middle_name: text,
  surname: text,
  role: text,
  relationship: text,
  date: text,
  archive_case: text,
  page: text,
  note: text,
  attribute_details: z.string(),
});

const tableSchema = z.object({
  title: z.string(),
  years: z.array(z.number()),
  archiveItems: z.array(z.string()),
  author: z.string(),
});

export const structuredSearchResponseSchema = z.object({
  hits: z.array(structuredHitSchema),
  tables: z.record(z.string(), tableSchema),
  facets: z.record(z.string(), z.record(z.string(), z.number())),
  page: z.number(),
  pages: z.number(),
  total: z.number(),
  capped: z.boolean(),
  elapsed: z.number(),
});

export const structuredSearchErrorSchema = z.object({ error: z.string() });

export type StructuredSearchResponse = z.infer<typeof structuredSearchResponseSchema>;
export type StructuredHit = z.infer<typeof structuredHitSchema>;
export type StructuredTable = z.infer<typeof tableSchema>;

export function readStructuredAttributes(value: string) {
  try {
    const data: unknown = JSON.parse(value);
    const parsed = z.record(z.string(), z.string()).safeParse(data);
    return parsed.success ? Object.entries(parsed.data) : [];
  } catch {
    return [];
  }
}
