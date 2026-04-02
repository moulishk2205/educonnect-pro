import Fastify from 'fastify';
import { env } from '@educonnect/config';
import { prismaPlugin } from './plugins/prisma';
import { redisPlugin } from './plugins/redis';
import { jwtPlugin } from './plugins/jwt';
import { corsPlugin } from './plugins/cors';
import { rateLimitPlugin } from './plugins/rateLimit';
import { registerRoutes } from './routes';

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      ...(env.NODE_ENV === 'development'
        ? { transport: { target: 'pino-pretty', options: { colorize: true } } }
        : {}),
    },
  });

  // ── Plugins ────────────────────────────────────────────────────────────
  await app.register(corsPlugin);
  await app.register(rateLimitPlugin);
  await app.register(prismaPlugin);
  await app.register(redisPlugin);
  await app.register(jwtPlugin);

  // ── Routes ──────────────────────────────────────────────────────────────
  await app.register(registerRoutes, { prefix: '/api/v1' });

  // ── Health Check ────────────────────────────────────────────────────────
  app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

  // ── Global Error Handler ────────────────────────────────────────────────
  app.setErrorHandler((error, _request, reply) => {
    app.log.error({ err: error, url: _request.url, method: _request.method }, 'Unhandled error');
    if (error.validation) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: error.validation },
      });
    }
    const statusCode = error.statusCode ?? 500;
    return reply.status(statusCode).send({
      success: false,
      error: {
        code: error.code ?? 'INTERNAL_ERROR',
        message: statusCode >= 500 ? 'An internal error occurred' : error.message,
      },
    });
  });

  // ── Not Found Handler ───────────────────────────────────────────────────
  app.setNotFoundHandler((_request, reply) => {
    reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  return app;
}
