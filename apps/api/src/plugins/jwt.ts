import fp from 'fastify-plugin';
import { FastifyPluginAsync } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import fastifyCookie from '@fastify/cookie';
import { env } from '@educonnect/config';
import type { JwtPayload } from '@educonnect/types';

declare module 'fastify' {
  interface FastifyRequest {
    jwtUser: JwtPayload;
  }
}

const jwtPlugin: FastifyPluginAsync = fp(async (fastify) => {
  await fastify.register(fastifyCookie);
  await fastify.register(fastifyJwt, {
    secret: env.JWT_ACCESS_SECRET,
    cookie: { cookieName: 'accessToken', signed: false },
  });

  fastify.decorateRequest('jwtUser', null);
});

export { jwtPlugin };
