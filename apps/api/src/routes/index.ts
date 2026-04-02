import { FastifyPluginAsync } from 'fastify';
import authRoutes from './auth';
import attendanceRoutes from './academic/attendance';
import homeworkRoutes from './academic/homework';
import marksRoutes from './academic/marks';
import communicationRoutes from './communication';
import transportRoutes from './transport';
import financeRoutes from './finance';
import adminRoutes from './admin';
import analyticsRoutes from './analytics';
import reportingRoutes from './reporting';
import { authenticate } from '../middleware/authenticate';

/**
 * Main route registry — mounts all service routes at /api/v1/*.
 * This file is the API contract reference for all agents.
 *
 * Route Map:
 *   /auth        — Auth service (register, login, OTP, refresh, logout, me)
 *   /academic    — Attendance, Homework, Marks, Exams, Timetable, Calendar, Leave
 *   /communication — Announcements, Messages, FCM tokens
 *   /transport   — Routes, Stops, Buses, Assignments, Trips, GPS, Fleet
 *   /finance     — Fee structure, Ledger, Razorpay payments, Reports
 *   /admin       — Students, Teachers, Classes, Subjects, School profile
 *   /analytics   — Dashboard KPIs, Engagement metrics
 *   /reporting   — Async report generation (BullMQ)
 */
export const registerRoutes: FastifyPluginAsync = async (fastify) => {
  // Auth (public + protected)
  await fastify.register(authRoutes, { prefix: '/auth' });

  // Academic service
  await fastify.register(async (f) => {
    await f.register(attendanceRoutes);
    await f.register(homeworkRoutes);
    await f.register(marksRoutes);

    // Timetable routes (inline — kept simple)
    f.get('/timetable/class/:classId', { preHandler: [authenticate] }, async (req, reply) => {
      const { classId } = req.params as { classId: string };
      const slots = await f.prisma.timetableSlot.findMany({ where: { classId, deletedAt: null }, include: { subject: true }, orderBy: [{ dayOfWeek: 'asc' }, { periodNo: 'asc' }] });
      return reply.send({ success: true, data: slots });
    });

    f.post('/timetable', { preHandler: [authenticate] }, async (req, reply) => {
      const body = req.body as any;
      const slot = await f.prisma.timetableSlot.create({ data: { schoolId: req.jwtUser.schoolId, classId: body.classId, subjectId: body.subjectId, dayOfWeek: body.dayOfWeek, periodNo: body.periodNo, startTime: body.startTime, endTime: body.endTime } });
      return reply.status(201).send({ success: true, data: slot });
    });

    // Calendar routes
    f.get('/calendar', { preHandler: [authenticate] }, async (req, reply) => {
      const events = await f.prisma.academicCalendarEvent.findMany({ where: { schoolId: req.jwtUser.schoolId, deletedAt: null }, orderBy: { date: 'asc' } });
      return reply.send({ success: true, data: events });
    });

    f.post('/calendar/event', { preHandler: [authenticate] }, async (req, reply) => {
      const body = req.body as any;
      const event = await f.prisma.academicCalendarEvent.create({ data: { schoolId: req.jwtUser.schoolId, ...body, date: new Date(body.date) } });
      return reply.status(201).send({ success: true, data: event });
    });

    f.delete('/calendar/event/:id', { preHandler: [authenticate] }, async (req, reply) => {
      await f.prisma.academicCalendarEvent.update({ where: { id: (req.params as any).id }, data: { deletedAt: new Date() } });
      return reply.send({ success: true, data: {} });
    });

    // Leave routes
    f.post('/leave', { preHandler: [authenticate] }, async (req, reply) => {
      const body = req.body as any;
      const leave = await f.prisma.leaveRequest.create({ data: { schoolId: req.jwtUser.schoolId, studentId: body.studentId, fromDate: new Date(body.fromDate), toDate: new Date(body.toDate), reason: body.reason } });
      return reply.status(201).send({ success: true, data: leave });
    });

    f.get('/leave/pending', { preHandler: [authenticate] }, async (req, reply) => {
      const requests = await f.prisma.leaveRequest.findMany({ where: { schoolId: req.jwtUser.schoolId, status: 'PENDING' }, include: { student: true } });
      return reply.send({ success: true, data: requests });
    });

    f.patch('/leave/:id/approve', { preHandler: [authenticate] }, async (req, reply) => {
      const r = await f.prisma.leaveRequest.update({ where: { id: (req.params as any).id }, data: { status: 'APPROVED', reviewedAt: new Date() } });
      return reply.send({ success: true, data: r });
    });

    f.patch('/leave/:id/reject', { preHandler: [authenticate] }, async (req, reply) => {
      const r = await f.prisma.leaveRequest.update({ where: { id: (req.params as any).id }, data: { status: 'REJECTED', reviewedAt: new Date(), reviewNote: (req.body as any).reviewNote } });
      return reply.send({ success: true, data: r });
    });

  }, { prefix: '/academic' });

  // Communication service
  await fastify.register(communicationRoutes, { prefix: '/communication' });

  // Transport service
  await fastify.register(transportRoutes, { prefix: '/transport' });

  // Finance service
  await fastify.register(financeRoutes, { prefix: '/finance' });

  // Admin service
  await fastify.register(adminRoutes, { prefix: '/admin' });

  // Analytics
  await fastify.register(analyticsRoutes, { prefix: '/analytics' });

  // Reporting
  await fastify.register(reportingRoutes, { prefix: '/reporting' });
};

export default registerRoutes;
