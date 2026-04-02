import { FastifyRequest, FastifyReply } from 'fastify';
import type { JwtPayload, Role } from '@educonnect/types';

/**
 * authenticate — verifies the Bearer JWT access token.
 * Sets request.jwtUser with the decoded payload.
 * Rejects with 401 if token is missing or invalid.
 */
export async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    const payload = await request.jwtVerify<JwtPayload>();
    request.jwtUser = payload;
  } catch {
    return reply.status(401).send({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required. Please log in.' },
    });
  }
}

/**
 * authorize — RBAC guard factory.
 * Returns a preHandler that only allows requests from users with one of the given roles.
 * Must be used after authenticate.
 *
 * @param roles - Allowed roles for the route
 */
export function authorize(...roles: Role[]) {
  return async function authorizeHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const user = request.jwtUser;
    if (!user || !roles.includes(user.role)) {
      return reply.status(403).send({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: `Access denied. Required role: [${roles.join(', ')}]`,
        },
      });
    }
  };
}

/**
 * requireSchool — ensures the JWT schoolId matches any schoolId param/body.
 * Prevents cross-tenant data access.
 * For SUPER_ADMIN, this check is bypassed.
 */
export async function requireSchool(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const user = request.jwtUser;
  if (!user) {
    return reply.status(401).send({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
    });
  }
  // Super admins can access any school
  if (user.role === 'SUPER_ADMIN') return;

  const params = request.params as Record<string, string>;
  const body = request.body as Record<string, string> | undefined;

  const requestedSchoolId = params?.schoolId ?? body?.schoolId;
  if (requestedSchoolId && requestedSchoolId !== user.schoolId) {
    return reply.status(403).send({
      success: false,
      error: { code: 'TENANT_VIOLATION', message: 'Cross-tenant access is not permitted.' },
    });
  }
}
