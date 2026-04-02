import { FastifyPluginAsync } from 'fastify';
import { authenticate, authorize } from '../../middleware/authenticate';
import { CreateAnnouncementSchema, SendMessageSchema, RegisterFcmTokenSchema } from '@educonnect/types';
import { STRINGS } from '@educonnect/config';
import { sendMulticastPush } from '../../services/fcm.service';

/**
 * Communication routes — /api/v1/communication
 */
const communicationRoutes: FastifyPluginAsync = async (fastify) => {
  // ── Announcements ────────────────────────────────────────────────────

  /** POST /announcements — Create and publish an announcement */
  fastify.post('/announcements', {
    preHandler: [authenticate, authorize('ADMIN', 'CLASS_TEACHER', 'SUBJECT_TEACHER')],
  }, async (request, reply) => {
    const body = CreateAnnouncementSchema.parse(request.body);
    const { schoolId, userId } = request.jwtUser;

    const teacher = await fastify.prisma.teacher.findFirst({ where: { userId, schoolId } });
    if (!teacher && request.jwtUser.role !== 'ADMIN') return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Teacher account required' } });

    const authorId = teacher?.id ?? (await fastify.prisma.teacher.findFirst({ where: { schoolId } }))!.id;

    const announcement = await fastify.prisma.announcement.create({
      data: {
        schoolId,
        authorId,
        title: body.title,
        body: body.body,
        category: body.category as any,
        targetAll: body.targetAll,
        targetClassIds: body.targetClassIds ?? [],
        targetSectionIds: body.targetSectionIds ?? [],
        isEmergency: body.isEmergency,
        isScheduled: body.isScheduled,
        scheduledFor: body.scheduledFor ? new Date(body.scheduledFor) : undefined,
        publishedAt: body.isScheduled ? undefined : new Date(),
      },
    });

    // Send FCM push to all users in school
    if (!body.isScheduled) {
      setImmediate(async () => {
        const users = await fastify.prisma.user.findMany({ where: { schoolId, deletedAt: null, fcmToken: { not: null } }, select: { fcmToken: true } });
        const tokens = users.flatMap((u) => u.fcmToken ? [u.fcmToken] : []);
        if (tokens.length) {
          await sendMulticastPush(tokens, body.title, body.body.slice(0, 100), { type: 'ANNOUNCEMENT', announcementId: announcement.id });
        }
      });
    }

    return reply.status(201).send({ success: true, data: announcement });
  });

  /** GET /announcements — List announcements for the school */
  fastify.get('/announcements', { preHandler: [authenticate] }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const { page = '1', limit = '20' } = request.query as { page?: string; limit?: string };
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [items, total] = await fastify.prisma.$transaction([
      fastify.prisma.announcement.findMany({
        where: { schoolId, publishedAt: { not: null, lte: new Date() }, deletedAt: null },
        include: { author: { select: { firstName: true, lastName: true } }, _count: { select: { readReceipts: true } } },
        orderBy: { publishedAt: 'desc' },
        skip, take: parseInt(limit),
      }),
      fastify.prisma.announcement.count({ where: { schoolId, publishedAt: { not: null, lte: new Date() }, deletedAt: null } }),
    ]);
    return reply.send({ success: true, data: items, meta: { page: parseInt(page), limit: parseInt(limit), total, totalPages: Math.ceil(total / parseInt(limit)) } });
  });

  /** POST /announcements/:id/read — Mark announcement as read */
  fastify.post('/announcements/:id/read', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { userId } = request.jwtUser;
    await fastify.prisma.announcementReadReceipt.upsert({
      where: { announcementId_userId: { announcementId: id, userId } },
      update: { readAt: new Date() },
      create: { announcementId: id, userId },
    });
    return reply.send({ success: true, data: { message: STRINGS.announcements.readMarked } });
  });

  // ── Messages ─────────────────────────────────────────────────────────

  /** POST /messages — Send a message */
  fastify.post('/messages', { preHandler: [authenticate] }, async (request, reply) => {
    const body = SendMessageSchema.parse(request.body);
    const { schoolId, userId } = request.jwtUser;
    const message = await fastify.prisma.message.create({
      data: { schoolId, senderId: userId, receiverId: body.receiverId, body: body.body },
    });
    // Notify receiver
    setImmediate(async () => {
      const receiver = await fastify.prisma.user.findFirst({ where: { id: body.receiverId }, select: { fcmToken: true } });
      if (receiver?.fcmToken) {
        await sendMulticastPush([receiver.fcmToken], 'New Message', body.body.slice(0, 80), { type: 'MESSAGE', senderId: userId });
      }
    });
    return reply.status(201).send({ success: true, data: message });
  });

  /** GET /messages/thread/:userId — Conversation thread between two users */
  fastify.get('/messages/thread/:userId', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId: otherUserId } = request.params as { userId: string };
    const { userId, schoolId } = request.jwtUser;
    const { page = '1', limit = '50' } = request.query as { page?: string; limit?: string };
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const messages = await fastify.prisma.message.findMany({
      where: {
        schoolId,
        OR: [
          { senderId: userId, receiverId: otherUserId },
          { senderId: otherUserId, receiverId: userId },
        ],
        deletedAt: null,
      },
      orderBy: { createdAt: 'asc' },
      skip, take: parseInt(limit),
    });

    // Mark received messages as read
    await fastify.prisma.message.updateMany({
      where: { receiverId: userId, senderId: otherUserId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    return reply.send({ success: true, data: messages });
  });

  /** GET /messages/threads — Get all conversation threads for current user */
  fastify.get('/messages/threads', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, schoolId } = request.jwtUser;
    // Get latest message per conversation partner
    const sent = await fastify.prisma.message.groupBy({
      by: ['receiverId'],
      where: { senderId: userId, schoolId },
      _max: { createdAt: true },
    });
    const received = await fastify.prisma.message.groupBy({
      by: ['senderId'],
      where: { receiverId: userId, schoolId },
      _max: { createdAt: true },
    });
    const partnerIds = [...new Set([...sent.map((m) => m.receiverId), ...received.map((m) => m.senderId)])];
    const partners = await fastify.prisma.user.findMany({
      where: { id: { in: partnerIds } },
      include: {
        teacher: { select: { firstName: true, lastName: true, photoUrl: true } },
        parent: { select: { firstName: true, lastName: true, photoUrl: true } },
      },
    });
    return reply.send({ success: true, data: partners });
  });

  // ── FCM Token Registration ─────────────────────────────────────────

  /** POST /notifications/token — Register device FCM token */
  fastify.post('/notifications/token', { preHandler: [authenticate] }, async (request, reply) => {
    const body = RegisterFcmTokenSchema.parse(request.body);
    const { userId } = request.jwtUser;
    await fastify.prisma.user.update({ where: { id: userId }, data: { fcmToken: body.token } });
    return reply.send({ success: true, data: { message: STRINGS.notifications.tokenRegistered } });
  });
};

export default communicationRoutes;
