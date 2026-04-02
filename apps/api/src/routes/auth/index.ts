import { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env, STRINGS } from '@educonnect/config';
import {
  RegisterSchoolSchema, LoginSchema, OtpLoginSchema, OtpVerifySchema,
  type RegisterSchoolInput, type LoginInput,
} from '@educonnect/types';
import { authenticate } from '../../middleware/authenticate';
import { sendOtp } from '../../services/sms.service';

/** POST /api/v1/auth/register — create school + first admin */
const registerHandler: FastifyPluginAsync = async (fastify) => {
  fastify.post('/register', async (request, reply) => {
    const body = RegisterSchoolSchema.parse(request.body);

    return fastify.prisma.$transaction(async (tx) => {
      // Check school code uniqueness
      const existing = await tx.school.findUnique({ where: { code: body.schoolCode } });
      if (existing) {
        return reply.status(409).send({
          success: false,
          error: { code: 'SCHOOL_CODE_EXISTS', message: 'A school with this code already exists.' },
        });
      }

      const school = await tx.school.create({
        data: {
          name: body.schoolName,
          code: body.schoolCode,
          address: body.address,
          city: body.city,
          state: body.state,
          pincode: body.pincode,
          phone: body.phone,
          email: body.email,
          boardAffiliation: body.boardAffiliation,
        },
      });

      const passwordHash = await bcrypt.hash(body.adminPassword, 12);
      const adminUser = await tx.user.create({
        data: {
          schoolId: school.id,
          email: body.email,
          phone: body.phone,
          passwordHash,
          role: 'ADMIN',
        },
      });

      await tx.systemConfig.create({ data: { schoolId: school.id } });

      return reply.status(201).send({
        success: true,
        data: {
          message: STRINGS.auth.registrationSuccess,
          schoolId: school.id,
          schoolCode: school.code,
          userId: adminUser.id,
        },
      });
    });
  });
};

/** POST /api/v1/auth/login — email+password login */
const loginHandler: FastifyPluginAsync = async (fastify) => {
  fastify.post('/login', async (request, reply) => {
    const body = LoginSchema.parse(request.body);

    const school = await fastify.prisma.school.findUnique({ where: { code: body.schoolCode } });
    if (!school) {
      return reply.status(401).send({ success: false, error: { code: 'INVALID_CREDENTIALS', message: STRINGS.auth.invalidCredentials } });
    }

    const user = await fastify.prisma.user.findFirst({
      where: { email: body.email, schoolId: school.id, deletedAt: null },
    });
    if (!user) {
      return reply.status(401).send({ success: false, error: { code: 'INVALID_CREDENTIALS', message: STRINGS.auth.invalidCredentials } });
    }
    if (!user.isActive) {
      return reply.status(403).send({ success: false, error: { code: 'ACCOUNT_INACTIVE', message: STRINGS.auth.accountInactive } });
    }

    const isValid = await bcrypt.compare(body.password, user.passwordHash);
    if (!isValid) {
      return reply.status(401).send({ success: false, error: { code: 'INVALID_CREDENTIALS', message: STRINGS.auth.invalidCredentials } });
    }

    const accessToken = fastify.jwt.sign(
      { userId: user.id, schoolId: user.schoolId, role: user.role },
      { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
    );
    const refreshToken = jwt.sign(
      { userId: user.id, schoolId: user.schoolId, role: user.role },
      env.JWT_REFRESH_SECRET,
      { expiresIn: env.JWT_REFRESH_EXPIRES_IN as any }
    );

    // Store refresh token hash in DB
    const refreshHash = await bcrypt.hash(refreshToken, 6);
    await fastify.prisma.user.update({ where: { id: user.id }, data: { refreshToken: refreshHash, lastLoginAt: new Date() } });

    reply.setCookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/v1/auth/refresh',
      maxAge: 7 * 24 * 60 * 60,
    });

    return reply.status(200).send({
      success: true,
      data: {
        accessToken,
        user: { id: user.id, email: user.email, phone: user.phone, role: user.role, schoolId: user.schoolId },
      },
    });
  });
};

/** POST /api/v1/auth/login/otp — send OTP to parent phone */
const otpRequestHandler: FastifyPluginAsync = async (fastify) => {
  fastify.post('/login/otp', async (request, reply) => {
    const body = OtpLoginSchema.parse(request.body);
    const school = await fastify.prisma.school.findUnique({ where: { code: body.schoolCode } });
    if (!school) {
      return reply.status(404).send({ success: false, error: { code: 'SCHOOL_NOT_FOUND', message: STRINGS.auth.schoolNotFound } });
    }
    const user = await fastify.prisma.user.findFirst({ where: { phone: body.phone, schoolId: school.id, deletedAt: null } });
    if (!user) {
      // Security: don't reveal whether user exists
      return reply.status(200).send({ success: true, data: { message: STRINGS.auth.otpSent } });
    }
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await bcrypt.hash(otp, 6);
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 min
    await fastify.prisma.user.update({ where: { id: user.id }, data: { otpHash, otpExpiry } });
    await sendOtp(body.phone, otp);
    return reply.status(200).send({ success: true, data: { message: STRINGS.auth.otpSent } });
  });
};

/** POST /api/v1/auth/login/otp/verify — verify OTP and issue tokens */
const otpVerifyHandler: FastifyPluginAsync = async (fastify) => {
  fastify.post('/login/otp/verify', async (request, reply) => {
    const body = OtpVerifySchema.parse(request.body);
    const school = await fastify.prisma.school.findUnique({ where: { code: body.schoolCode } });
    if (!school) return reply.status(404).send({ success: false, error: { code: 'SCHOOL_NOT_FOUND', message: STRINGS.auth.schoolNotFound } });

    const user = await fastify.prisma.user.findFirst({ where: { phone: body.phone, schoolId: school.id, deletedAt: null } });
    if (!user || !user.otpHash || !user.otpExpiry) {
      return reply.status(401).send({ success: false, error: { code: 'OTP_INVALID', message: STRINGS.auth.otpInvalid } });
    }
    if (user.otpExpiry < new Date()) {
      return reply.status(401).send({ success: false, error: { code: 'OTP_EXPIRED', message: STRINGS.auth.otpInvalid } });
    }
    const isValid = await bcrypt.compare(body.otp, user.otpHash);
    if (!isValid) {
      return reply.status(401).send({ success: false, error: { code: 'OTP_INVALID', message: STRINGS.auth.otpInvalid } });
    }

    // Clear OTP after successful verify
    await fastify.prisma.user.update({ where: { id: user.id }, data: { otpHash: null, otpExpiry: null, lastLoginAt: new Date() } });

    const accessToken = fastify.jwt.sign({ userId: user.id, schoolId: user.schoolId, role: user.role }, { expiresIn: env.JWT_ACCESS_EXPIRES_IN });
    const refreshToken = jwt.sign({ userId: user.id, schoolId: user.schoolId, role: user.role }, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_EXPIRES_IN as any });
    const refreshHash = await bcrypt.hash(refreshToken, 6);
    await fastify.prisma.user.update({ where: { id: user.id }, data: { refreshToken: refreshHash } });

    reply.setCookie('refreshToken', refreshToken, { httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: 'strict', path: '/api/v1/auth/refresh', maxAge: 7 * 24 * 60 * 60 });
    return reply.status(200).send({ success: true, data: { accessToken, user: { id: user.id, phone: user.phone, role: user.role, schoolId: user.schoolId } } });
  });
};

/** POST /api/v1/auth/refresh — rotate access token */
const refreshHandler: FastifyPluginAsync = async (fastify) => {
  fastify.post('/refresh', async (request, reply) => {
    const refreshToken = request.cookies?.refreshToken;
    if (!refreshToken) return reply.status(401).send({ success: false, error: { code: 'UNAUTHORIZED', message: STRINGS.auth.tokenExpired } });

    let payload: { userId: string; schoolId: string; role: string };
    try {
      payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as { userId: string; schoolId: string; role: string };
    } catch {
      return reply.status(401).send({ success: false, error: { code: 'TOKEN_INVALID', message: STRINGS.auth.tokenInvalid } });
    }

    const user = await fastify.prisma.user.findFirst({ where: { id: payload.userId, deletedAt: null } });
    if (!user?.refreshToken) return reply.status(401).send({ success: false, error: { code: 'TOKEN_REVOKED', message: STRINGS.auth.tokenInvalid } });

    const newAccessToken = fastify.jwt.sign({ userId: user.id, schoolId: user.schoolId, role: user.role }, { expiresIn: env.JWT_ACCESS_EXPIRES_IN });
    return reply.status(200).send({ success: true, data: { accessToken: newAccessToken } });
  });
};

/** POST /api/v1/auth/logout */
const logoutHandler: FastifyPluginAsync = async (fastify) => {
  fastify.post('/logout', { preHandler: [authenticate] }, async (request, reply) => {
    await fastify.prisma.user.update({ where: { id: request.jwtUser.userId }, data: { refreshToken: null } });
    reply.clearCookie('refreshToken', { path: '/api/v1/auth/refresh' });
    return reply.status(200).send({ success: true, data: { message: STRINGS.auth.logoutSuccess } });
  });
};

/** GET /api/v1/auth/me */
const meHandler: FastifyPluginAsync = async (fastify) => {
  fastify.get('/me', { preHandler: [authenticate] }, async (request, reply) => {
    const user = await fastify.prisma.user.findFirst({
      where: { id: request.jwtUser.userId },
      include: { teacher: true, parent: { include: { students: { include: { student: true } } } }, studentUser: true },
    });
    if (!user) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'User not found' } });
    const { passwordHash: _ph, refreshToken: _rt, otpHash: _oh, ...safeUser } = user as typeof user & { passwordHash: string; refreshToken: string | null; otpHash: string | null };
    return reply.status(200).send({ success: true, data: safeUser });
  });
};

/**
 * Auth routes plugin — registers all /auth/* routes.
 * Mounted at /api/v1/auth in routes/index.ts.
 */
const authRoutes: FastifyPluginAsync = async (fastify) => {
  await fastify.register(registerHandler);
  await fastify.register(loginHandler);
  await fastify.register(otpRequestHandler);
  await fastify.register(otpVerifyHandler);
  await fastify.register(refreshHandler);
  await fastify.register(logoutHandler);
  await fastify.register(meHandler);
};

export default authRoutes;
