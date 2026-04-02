import fp from 'fastify-plugin';
import { FastifyPluginAsync } from 'fastify';
import { PrismaClient } from '@prisma/client';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

const prismaPlugin: FastifyPluginAsync = fp(async (fastify) => {
  const prisma = new PrismaClient({
    log: [{ emit: 'event', level: 'query' }, 'error', 'warn'],
  });

  // Soft-delete middleware: filter out deleted records automatically
  prisma.$use(async (params, next) => {
    const modelsWithSoftDelete = [
      'School', 'User', 'Student', 'Parent', 'Teacher', 'Class', 'Section',
      'Subject', 'Homework', 'Attendance', 'Announcement', 'Fee', 'Message',
      'LeaveRequest', 'AcademicCalendarEvent', 'BusRoute', 'BusStop', 'Bus',
      'Driver', 'TimetableSlot',
    ];
    if (modelsWithSoftDelete.includes(params.model ?? '')) {
      if (params.action === 'findUnique' || params.action === 'findFirst') {
        params.action = 'findFirst';
        params.args.where = { ...params.args.where, deletedAt: null };
      }
      if (params.action === 'findMany') {
        params.args ??= {};
        params.args.where = { ...params.args.where, deletedAt: null };
      }
      if (params.action === 'delete') {
        params.action = 'update';
        params.args.data = { deletedAt: new Date() };
      }
      if (params.action === 'deleteMany') {
        params.action = 'updateMany';
        params.args ??= {};
        params.args.data = { deletedAt: new Date() };
      }
    }
    return next(params);
  });

  await prisma.$connect();
  fastify.decorate('prisma', prisma);
  fastify.addHook('onClose', async () => { await prisma.$disconnect(); });
  fastify.log.info('✔ Prisma connected');
});

export { prismaPlugin };
