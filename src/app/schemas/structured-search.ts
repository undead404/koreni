import { z } from 'zod';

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
