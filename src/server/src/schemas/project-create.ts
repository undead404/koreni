import { z } from 'zod';

export const projectCreatePayloadSchema = z.object({
  id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/i),
  isHandwritten: z.boolean(),
  location: z.tuple([
    z.number().min(-90).max(90),
    z.number().min(-180).max(180),
  ]),
  sources: z.array(z.string()),
  tableLocale: z.enum(['pl', 'ru', 'uk']),
  title: z.string().min(1),
  type: z.string().optional(),
  yearsRange: z.union([
    z.tuple([z.number(), z.number()]),
    z.tuple([z.number()]),
  ]),
});

export type ProjectCreatePayload = z.infer<typeof projectCreatePayloadSchema>;
