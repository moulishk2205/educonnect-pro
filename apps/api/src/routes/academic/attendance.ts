import { FastifyPluginAsync } from 'fastify';
import { authenticate, authorize } from '../../middleware/authenticate';
import { BulkMarkAttendanceSchema, CorrectAttendanceSchema, AttendanceQuerySchema, PaginationSchema } from '@educonnect/types';
import { STRINGS } from '@educonnect/config';
import { sendMulticastPush } from '../../services/fcm.service';

/**
 * Attendance routes — /api/v1/academic/attendance
 */
const attendanceRoutes: FastifyPluginAsync = async (fastify) => {
  /**
   * POST /attendance — Bulk mark attendance for a class section.
   * Only CLASS_TEACHER or SUBJECT_TEACHER can mark attendance.
   * Triggers FCM to parents of absent/late students.
   */
  fastify.post('/attendance', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'SUBJECT_TEACHER', 'ADMIN')],
  }, async (request, reply) => {
    const body = BulkMarkAttendanceSchema.parse(request.body);
    const { schoolId } = request.jwtUser;

    // Verify section belongs to teacher's school
    const section = await fastify.prisma.section.findFirst({ where: { id: body.sectionId, schoolId } });
    if (!section) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Section not found' } });

    // Find teacher record
    const teacher = await fastify.prisma.teacher.findFirst({ where: { userId: request.jwtUser.userId, schoolId } });

    const attendanceDate = new Date(body.date);

    // Upsert each student's attendance record
    const upserts = body.records.map((record) =>
      fastify.prisma.attendance.upsert({
        where: { studentId_date: { studentId: record.studentId, date: attendanceDate } },
        update: { status: record.status as any, note: record.note, markedById: teacher?.id },
        create: { schoolId, studentId: record.studentId, sectionId: body.sectionId, date: attendanceDate, status: record.status as any, note: record.note, markedById: teacher?.id },
      })
    );
    await fastify.prisma.$transaction(upserts);

    // Notify parents of absent/late students in background
    const absentStudentIds = body.records.filter((r) => r.status === 'ABSENT' || r.status === 'LATE').map((r) => r.studentId);
    if (absentStudentIds.length) {
      setImmediate(async () => {
        const parentLinks = await fastify.prisma.parentStudentLink.findMany({
          where: { studentId: { in: absentStudentIds } },
          include: { parent: { include: { user: true } }, student: true },
        });
        const tokens = parentLinks.flatMap((link) => link.parent.user.fcmToken ? [link.parent.user.fcmToken] : []);
        if (tokens.length) {
          await sendMulticastPush(tokens, 'Attendance Alert', `Your child was marked absent/late today.`, { type: 'ATTENDANCE_ALERT' });
        }
      });
    }

    return reply.status(201).send({ success: true, data: { message: STRINGS.attendance.markedSuccess, count: body.records.length } });
  });

  /**
   * GET /attendance/class/:sectionId — View attendance for a class section.
   */
  fastify.get('/attendance/class/:sectionId', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'SUBJECT_TEACHER', 'ADMIN')],
  }, async (request, reply) => {
    const { sectionId } = request.params as { sectionId: string };
    const query = AttendanceQuerySchema.parse(request.query);
    const { schoolId } = request.jwtUser;

    const where: any = { sectionId, schoolId };
    if (query.startDate && query.endDate) {
      where.date = { gte: new Date(query.startDate), lte: new Date(query.endDate) };
    } else if (query.month && query.year) {
      const start = new Date(query.year, query.month - 1, 1);
      const end = new Date(query.year, query.month, 0);
      where.date = { gte: start, lte: end };
    }

    const records = await fastify.prisma.attendance.findMany({
      where,
      include: { student: { select: { id: true, firstName: true, lastName: true, admissionNo: true, rollNo: true } } },
      orderBy: [{ date: 'desc' }, { student: { rollNo: 'asc' } }],
    });
    return reply.send({ success: true, data: records });
  });

  /**
   * GET /attendance/student/:studentId — View a student's attendance.
   */
  fastify.get('/attendance/student/:studentId', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'SUBJECT_TEACHER', 'ADMIN', 'PARENT', 'STUDENT')],
  }, async (request, reply) => {
    const { studentId } = request.params as { studentId: string };
    const query = AttendanceQuerySchema.parse(request.query);
    const { schoolId } = request.jwtUser;

    const where: any = { studentId, schoolId };
    if (query.month && query.year) {
      where.date = { gte: new Date(query.year, query.month - 1, 1), lte: new Date(query.year, query.month, 0) };
    }

    const [records, total] = await fastify.prisma.$transaction([
      fastify.prisma.attendance.findMany({ where, orderBy: { date: 'desc' } }),
      fastify.prisma.attendance.count({ where }),
    ]);

    const present = records.filter((r) => r.status === 'PRESENT').length;
    const absent = records.filter((r) => r.status === 'ABSENT').length;
    const late = records.filter((r) => r.status === 'LATE').length;

    return reply.send({
      success: true,
      data: { records, summary: { total, present, absent, late, percentage: total ? Math.round((present / total) * 100) : 0 } },
    });
  });

  /**
   * PATCH /attendance/:id — Correct an attendance record (until 8 PM same day).
   */
  fastify.patch('/attendance/:id', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'ADMIN')],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = CorrectAttendanceSchema.parse(request.body);
    const { schoolId } = request.jwtUser;

    const record = await fastify.prisma.attendance.findFirst({ where: { id, schoolId } });
    if (!record) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: STRINGS.attendance.notFound } });

    const now = new Date();
    const cutoff = new Date(record.date);
    cutoff.setHours(20, 0, 0, 0);
    if (now > cutoff && request.jwtUser.role !== 'ADMIN') {
      return reply.status(400).send({ success: false, error: { code: 'WINDOW_CLOSED', message: STRINGS.attendance.correctionWindowClosed } });
    }

    const updated = await fastify.prisma.attendance.update({ where: { id }, data: { status: body.status as any, note: body.note } });
    return reply.send({ success: true, data: updated });
  });

  /**
   * GET /attendance/report — Summary attendance report.
   */
  fastify.get('/attendance/report', {
    preHandler: [authenticate, authorize('ADMIN', 'CLASS_TEACHER')],
  }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const query = request.query as { date?: string; sectionId?: string };

    const date = query.date ? new Date(query.date) : new Date();
    const where: any = { schoolId, date };
    if (query.sectionId) where.sectionId = query.sectionId;

    const [present, absent, late, total] = await fastify.prisma.$transaction([
      fastify.prisma.attendance.count({ where: { ...where, status: 'PRESENT' } }),
      fastify.prisma.attendance.count({ where: { ...where, status: 'ABSENT' } }),
      fastify.prisma.attendance.count({ where: { ...where, status: 'LATE' } }),
      fastify.prisma.attendance.count({ where }),
    ]);

    return reply.send({ success: true, data: { date, present, absent, late, total, percentage: total ? Math.round((present / total) * 100) : 0 } });
  });
};

export default attendanceRoutes;
