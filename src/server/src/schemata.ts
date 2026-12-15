import { z } from 'zod';

export const nonEmptyString = z.string().min(1);
export const submissionIdAvailabilityQuerySchema = z.object({
  id: z
    .string()
    .min(5)
    .max(128)
    .regex(/^[a-z0-9-]+$/i),
});
export type SubmissionIdAvailabilityQuery = z.infer<
  typeof submissionIdAvailabilityQuerySchema
>;
export const submissionIdAvailabilityResponseSchema =
  submissionIdAvailabilityQuerySchema.extend({
    available: z.boolean(),
  });
export type SubmissionIdAvailabilityResponse = z.infer<
  typeof submissionIdAvailabilityResponseSchema
>;
export const submissionReferenceSchema = z.object({
  ref: nonEmptyString,
  object: z.object({ sha: nonEmptyString }),
});
export const submissionRecordSchema = z.object({
  type: z.literal('file'),
  path: nonEmptyString,
});
export const githubReadinessReferenceSchema = z.object({
  ref: z.literal('refs/heads/main'),
  object: z.object({ type: z.literal('commit'), sha: nonEmptyString }),
});
export const importPayloadSchema = z.object({
  archiveItems: z.array(nonEmptyString).min(1),
  authorGithubUsername: z.string().optional(),
  authorName: nonEmptyString,
  authorEmail: z.email(),
  // id may contain letters, numbers and dashes
  id: nonEmptyString.regex(/^[a-z0-9-]+$/i),
  location: z.tuple([
    z.number().min(-90).max(90),
    z.number().min(-180).max(180),
  ]),
  sources: z.array(z.string()),
  table: z.object({
    columns: z.array(nonEmptyString).min(1),
    data: z.array(z.record(z.string(), z.any())).min(1),
  }),
  tableLocale: z.enum(['pl', 'ru', 'uk']),
  title: nonEmptyString,
  yearsRange: z.union([
    z.tuple([z.number(), z.number()]),
    z.tuple([z.number()]),
  ]),
});

export type ImportPayload = z.infer<typeof importPayloadSchema>;

export const githubWorkflowDispatchExceptionSchema = z.object({
  message: z.unknown().optional(),
  response: z.unknown().optional(),
  status: z.unknown().optional(),
});

export type GithubWorkflowDispatchException = z.infer<
  typeof githubWorkflowDispatchExceptionSchema
>;

export const githubWorkflowDispatchResponseSchema = z.object({
  data: z.unknown().optional(),
  headers: z.unknown().optional(),
  status: z.unknown().optional(),
});

export type GithubWorkflowDispatchResponse = z.infer<
  typeof githubWorkflowDispatchResponseSchema
>;

export const githubWorkflowDispatchResponseHeadersSchema = z.record(
  z.string(),
  z.unknown(),
);

export type GithubWorkflowDispatchResponseHeaders = z.infer<
  typeof githubWorkflowDispatchResponseHeadersSchema
>;

export const githubWorkflowDispatchHttpStatusSchema = z
  .number()
  .int()
  .min(100)
  .max(599);

export type GithubWorkflowDispatchHttpStatus = z.infer<
  typeof githubWorkflowDispatchHttpStatusSchema
>;

export const githubWorkflowDispatchResponseMessageSchema = z.object({
  message: z.string().trim().min(1),
});

export type GithubWorkflowDispatchResponseMessage = z.infer<
  typeof githubWorkflowDispatchResponseMessageSchema
>;

export const githubWorkflowDispatchRequestIdSchema = z.string().min(1).max(128);

export type GithubWorkflowDispatchRequestId = z.infer<
  typeof githubWorkflowDispatchRequestIdSchema
>;

export const projectCreatePayloadSchema = z.object({
  id: nonEmptyString.regex(/^[a-z0-9-]+$/i),
  isHandwritten: z.boolean(),
  location: z.tuple([
    z.number().min(-90).max(90),
    z.number().min(-180).max(180),
  ]),
  sources: z.array(z.string()),
  tableLocale: z.enum(['pl', 'ru', 'uk']),
  title: nonEmptyString,
  type: z.string().optional(),
  yearsRange: z.union([
    z.tuple([z.number(), z.number()]),
    z.tuple([z.number()]),
  ]),
});

export type ProjectCreatePayload = z.infer<typeof projectCreatePayloadSchema>;

export const turnstilePayloadSchema = z.object({
  turnstileToken: nonEmptyString.optional(),
});
export const turnstileResponseSchema = z.object({
  success: z.boolean(),
  challenge_ts: z.string().optional(),
  hostname: z.string().optional(),
  'error-codes': z.array(z.string()).optional(),
});

export type TurnstileResponse = z.infer<typeof turnstileResponseSchema>;

export const authSchema = z.object({
  credential: z.string(),
});

export const jwtSchema = z.object({
  exp: z.number(),
  iat: z.number(),
  isAdmin: z.boolean().optional().default(false),
  sub: z.string(),
  v: z.number(),
});

export type Jwt = z.infer<typeof jwtSchema>;

export const karmaLinkedUserSchema = z.object({
  contribution_email: z.email().nullable().optional(),
  email: z.email(),
  karma_linked_at: z.string(),
});

export const karmaLinkedUsersResponseSchema = z.object({
  users: z.array(karmaLinkedUserSchema),
});

export type KarmaLinkedUser = z.infer<typeof karmaLinkedUserSchema>;
export type KarmaLinkedUsersResponse = z.infer<
  typeof karmaLinkedUsersResponseSchema
>;

export const navigatorLinkRedeemPayloadSchema = z.object({
  code: z.string().min(1),
  login: z.email(),
  total: z.number().int().nonnegative().optional(),
});

export type NavigatorLinkRedeemPayload = z.infer<
  typeof navigatorLinkRedeemPayloadSchema
>;

export const navigatorLinkRedeemResponseSchema = z.object({
  ok: z.literal(true),
  awarded: z.number().int().nonnegative(),
});

export type NavigatorLinkRedeemResponse = z.infer<
  typeof navigatorLinkRedeemResponseSchema
>;

export const navigatorIngestPayloadSchema = z.object({
  accounts: z.array(
    z.object({
      login: z.email(),
      total: z.number().int().nonnegative(),
    }),
  ),
});

export type NavigatorIngestPayload = z.infer<
  typeof navigatorIngestPayloadSchema
>;

export const navigatorIngestResponseSchema = z.object({
  synced: z.number().int().nonnegative(),
  awarded: z.number().int().nonnegative(),
  unknown: z.array(z.string()),
});

export type NavigatorIngestResponse = z.infer<
  typeof navigatorIngestResponseSchema
>;

export const navigatorErrorResponseSchema = z.object({
  error: z.string(),
});

export type NavigatorErrorResponse = z.infer<
  typeof navigatorErrorResponseSchema
>;

export const navigatorLookupPayloadSchema = z.object({
  service: nonEmptyString,
  users: z.array(z.string()),
});

export type NavigatorLookupPayload = z.infer<
  typeof navigatorLookupPayloadSchema
>;

export const navigatorLookupResultItemSchema = z.object({
  user: z.string(),
  found: z.boolean(),
  serviceKarma: z.number().int().nonnegative(),
  totalKarma: z.number().int().nonnegative(),
});

export type NavigatorLookupResultItem = z.infer<
  typeof navigatorLookupResultItemSchema
>;

export const navigatorLookupResponseSchema = z.object({
  service: z.string(),
  name: z.string(),
  results: z.array(navigatorLookupResultItemSchema),
});

export type NavigatorLookupResponse = z.infer<
  typeof navigatorLookupResponseSchema
>;

export const karmaStatusResponseSchema = z.object({
  tables: z.number().int().nonnegative(),
  rows: z.number().int().nonnegative(),
  user: z.object({
    email: z.email(),
    karma_linked_at: z.string().nullable(),
  }),
});

export type KarmaStatusResponse = z.infer<typeof karmaStatusResponseSchema>;

export const karmaLookupResponseSchema = z.object({
  found: z.boolean(),
  serviceKarma: z.number().int().nonnegative(),
  totalKarma: z.number().int().nonnegative(),
});

export type KarmaLookupResponse = z.infer<typeof karmaLookupResponseSchema>;

export const emailVisibilitySchema = z.strictObject({
  show_email: z.boolean(),
});

export const emailVisibilityUpdateResponseSchema = z.strictObject({
  rebuild_status: z.enum(['queued', 'dispatch_failed']),
  show_email: z.boolean(),
});

export const emailVisibilityPolicyResponseSchema = z.strictObject({
  suppressed_emails: z.array(z.email()),
});

export type EmailVisibility = z.infer<typeof emailVisibilitySchema>;
export type EmailVisibilityUpdateResponse = z.infer<
  typeof emailVisibilityUpdateResponseSchema
>;
export type EmailVisibilityPolicyResponse = z.infer<
  typeof emailVisibilityPolicyResponseSchema
>;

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
