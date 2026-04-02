import fp from 'fastify-plugin';
import { FastifyPluginAsync } from 'fastify';
import fastifyCors from '@fastify/cors';
import { env } from '@educonnect/config';

const corsPlugin: FastifyPluginAsync = fp(async (fastify) => {
  await fastify.register(fastifyCors, {
    origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
});

export { corsPlugin };
