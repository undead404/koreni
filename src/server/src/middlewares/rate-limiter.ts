import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context, Next } from 'hono';
import { createMiddleware } from 'hono/factory';
import { RateLimiterMemory } from 'rate-limiter-flexible';

import { logger } from '../logger.js';

const rateLimiterIp = new RateLimiterMemory({
  points: 20,
  duration: 60 * 60,
});

const rateLimiterApiKey = new RateLimiterMemory({
  points: 2000,
  duration: 60 * 60,
});

const structuredSearchLimiter = new RateLimiterMemory({ points: 180, duration: 60 });
const localAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export const structuredSearchRateLimitMiddleware = createMiddleware(async (c, next) => {
  const remote = getConnInfo(c).remote.address ?? 'unknown';
  const forwarded = localAddresses.has(remote) ? c.req.header('x-real-ip') : undefined;
  try {
    await structuredSearchLimiter.consume(forwarded || remote);
  } catch {
    c.header('Retry-After', '60');
    return c.json({ error: 'Забагато запитів. Зачекайте хвилину й спробуйте знову.' }, 429);
  }
  await next();
});

export const rateLimitMiddleware = createMiddleware(
  async (c: Context, next: Next) => {
    try {
      const apiKey = c.req.header('x-api-key');
      const isApiAuthenticated = !!apiKey;

      if (isApiAuthenticated && apiKey) {
        // Use API key as identifier for API requests
        await rateLimiterApiKey.consume(apiKey);
      } else {
        // Use IP for web requests (stricter limit)
        const info = getConnInfo(c);
        const ip =
          (c.req.header('x-forwarded-for') as string) ||
          info.remote.address ||
          'unknown';
        await rateLimiterIp.consume(ip);
      }

      await next();
    } catch {
      logger.warn('security.rate_limit.exceeded', {
        method: c.req.method,
        path: c.req.path,
        hasApiKey: Boolean(c.req.header('x-api-key')),
      });
      return c.json(
        { error: 'Too many requests. Please try again later.' },
        429,
      );
    }
  },
);
