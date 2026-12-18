import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';

import {
  handleGetAuthEmailVisibility,
  handlePutAuthEmailVisibility,
} from './handlers/handle-auth-email-visibility.js';
import handleEmailVisibilityPolicy from './handlers/handle-email-visibility-policy.js';
import handleKarmaLink from './handlers/handle-karma-link.js';
import handleKarmaLinkedUsers from './handlers/handle-karma-linked-users.js';
import handleKarmaLookup from './handlers/handle-karma-lookup.js';
import handleKarmaStatus from './handlers/handle-karma-status.js';
import handleSubmissionIdAvailability from './handlers/handle-submission-id-availability.js';
import handleSubmit from './handlers/handle-submit.js';
import handleTranscribeGoogleAuth from './handlers/handle-transcribe-auth-google.js';
import handleTranscribeAuthMe from './handlers/handle-transcribe-auth-me.js';
import handleTranscribeAuthDelete from './handlers/handle-transcribe-auth-session-delete.js';
import handleTranscribeProjectCreate from './handlers/handle-transcribe-project-create.js';
import handleTranscribeProjectList from './handlers/handle-transcribe-project-list.js';
import { apiAuthMiddleware } from './middlewares/api-auth.js';
import { rateLimitMiddleware, structuredSearchRateLimitMiddleware } from './middlewares/rate-limiter.js';
import { requestLoggingMiddleware } from './middlewares/request-logging.js';
import { transcribeAuthMiddleware } from './middlewares/transcribe-auth.js';
import { bugsnagMiddleware, reportError } from './services/bugsnag.js';
import { checkGithubReadiness } from './services/github-readiness.js';
import { getKarmaStatsMetadata } from './services/karma-source.js';
import structuredSearch from './services/structured-search.js';
import environment from './environment.js';
import { logger } from './logger.js';
import { structuredSearchQuerySchema } from './schemata.js';
import type { ContextVariables } from './types.js';

export function createApp() {
  const app = new Hono<{ Variables: ContextVariables }>();

  app.use('*', requestLoggingMiddleware);

  // Security headers - should be first
  app.use(secureHeaders({ crossOriginOpenerPolicy: false }));
  app.use(async (c, next) => {
    c.header('Cross-Origin-Opener-Policy', 'same-origin');
    await next();
  });
  if (bugsnagMiddleware) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    app.use(bugsnagMiddleware.requestHandler);
  }

  // CORS configuration
  app.use(cors({ credentials: true, origin: environment.NEXT_PUBLIC_SITE }));

  // Body parsing (limit 60kb)
  app.use(
    bodyLimit({
      maxSize: 10 * 1024 * 1024, // 2 MiB strict limit
      onError: (c) => c.json({ error: 'Overflow' }, 413),
    }),
  );

  app.post('/api/mentions-lab-7k4p/search', structuredSearchRateLimitMiddleware, bodyLimit({ maxSize: 4096 }), async (c) => {
    c.header('Cache-Control', 'no-store');
    c.header('X-Robots-Tag', 'noindex, nofollow');
    if (!c.req.header('Content-Type')?.startsWith('application/json')) {
      return c.json({ error: 'Потрібен запит JSON.' }, 415);
    }
    let input: unknown;
    try {
      input = await c.req.json();
    } catch {
      return c.json({ error: 'Перевірте параметри пошуку.' }, 400);
    }
    const query = structuredSearchQuerySchema.safeParse(input);
    if (!query.success) return c.json({ error: 'Перевірте параметри пошуку.' }, 400);
    const result = await structuredSearch(query.data, { requestId: c.get('requestId') });
    if (!result) return c.json({ error: 'Пошук згадок тимчасово недоступний.' }, 503);
    return c.json(result);
  });

  app.use('/api/*', rateLimitMiddleware);

  app.post('/api/submit', apiAuthMiddleware, handleSubmit);
  app.get('/api/submissions/id-availability', handleSubmissionIdAvailability);

  app.get('/api/ready', async (c) => {
    const isReady = await checkGithubReadiness();
    c.header('Cache-Control', 'no-store');
    return c.json(
      {
        status: isReady ? 'ok' : 'unavailable',
        checks: { github: isReady ? 'ok' : 'unavailable' },
      },
      isReady ? 200 : 503,
    );
  });

  app.get('/api/health', async (c) => {
    if (!environment.BUILD_REVISION) {
      return c.json({
        build_revision: null,
        generated_at: null,
        index_revision: null,
        index_version: null,
        status: 'ok',
      });
    }

    try {
      const statsMetadata = await getKarmaStatsMetadata();
      return c.json({
        build_revision: environment.BUILD_REVISION,
        generated_at: statsMetadata.generatedAt,
        index_revision: statsMetadata.revision,
        index_version: statsMetadata.version,
        status: 'ok',
      });
    } catch (error) {
      reportError(error, {
        requestId: c.get('requestId'),
        method: c.req.method,
        path: c.req.path,
      });
      return c.json({
        build_revision: environment.BUILD_REVISION,
        generated_at: null,
        index_revision: null,
        index_version: null,
        status: 'ok',
      });
    }
  });

  app.get('/api/karma/linked-users', handleKarmaLinkedUsers);
  app.get('/api/karma/lookup', transcribeAuthMiddleware, handleKarmaLookup);
  app.get('/api/karma/status', transcribeAuthMiddleware, handleKarmaStatus);
  app.post('/api/karma/link', transcribeAuthMiddleware, handleKarmaLink);

  app.post('/api/auth/google', handleTranscribeGoogleAuth);
  app.get('/api/auth/me', transcribeAuthMiddleware, handleTranscribeAuthMe);
  app.get(
    '/api/auth/email-visibility',
    transcribeAuthMiddleware,
    handleGetAuthEmailVisibility,
  );
  app.put(
    '/api/auth/email-visibility',
    transcribeAuthMiddleware,
    handlePutAuthEmailVisibility,
  );
  app.get('/api/internal/email-visibility-policy', handleEmailVisibilityPolicy);
  app.delete(
    '/api/auth/session/current',
    transcribeAuthMiddleware,
    handleTranscribeAuthDelete,
  );

  app.get(
    '/api/transcribe/projects',
    transcribeAuthMiddleware,
    handleTranscribeProjectList,
  );

  app.post(
    '/api/transcribe/projects',
    transcribeAuthMiddleware,
    handleTranscribeProjectCreate,
  );

  // 404 Handler for undefined routes
  app.notFound((c) => {
    return c.json({ error: 'Not Found' }, 404);
  });

  // Global Error Handler
  app.onError((error, c) => {
    logger.error('request.unhandled_error', { error });
    reportError(error, {
      requestId: c.get('requestId'),
      method: c.req.method,
      path: c.req.path,
    });
    if (bugsnagMiddleware) {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return
      return bugsnagMiddleware.errorHandler(error, c);
    }
    return c.json({ error: 'Internal Server Error' }, 500);
  });

  return app;
}
