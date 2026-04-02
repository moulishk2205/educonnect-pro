import fp from 'fastify-plugin';
import { FastifyPluginAsync } from 'fastify';
import Redis from 'ioredis';
import { env } from '@educonnect/config';

declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis;
  }
}

const redisPlugin: FastifyPluginAsync = fp(async (fastify) => {
  const redis = new Redis(env.REDIS_URL, {
    lazyConnect: false,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
  });

  redis.on('error', (err) => fastify.log.error({ err }, 'Redis error'));
  redis.on('connect', () => fastify.log.info('✔ Redis connected'));

  await redis.ping();
  fastify.decorate('redis', redis);
  fastify.addHook('onClose', async () => { redis.disconnect(); });
});

export { redisPlugin };
