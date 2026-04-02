import { FastifyPluginAsync } from 'fastify';
import { authenticate, authorize } from '../../middleware/authenticate';
import { CreateHomeworkSchema, SubmitHomeworkSchema, PaginationSchema } from '@educonnect/types';
import { STRINGS } from '@educonnect/config';
import { sendMulticastPush } from '../../services/fcm.service';
import { getPresignedUploadUrl } from '../../services/s3.service';

/**
 * Homework routes — /api/v1/academic/homework
 */
const homeworkRoutes: FastifyPluginAsync = async (fastify) => {
  /**
   * POST /homework — Teacher uploads new homework assignment.
   * Returns S3 presigned URL for file attachment.
   */
  fastify.post('/homework', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'SUBJECT_TEACHER', 'ADMIN')],
  }, async (request, reply) => {
    const body = CreateHomeworkSchema.parse(request.body);
    const { schoolId, userId } = request.jwtUser;

    const teacher = await fastify.prisma.teacher.findFirst({ where: { userId, schoolId } });
    if (!teacher) return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Teacher account not found' } });

    const homework = await fastify.prisma.homework.create({
      data: {
        schoolId,
        sectionId: body.sectionId,
        subjectId: body.subjectId,
        teacherId: teacher.id,
        title: body.title,
        description: body.description,
        dueDate: new Date(body.dueDate),
        isMandatory: body.isMandatory,
        isScheduled: body.isScheduled,
        scheduledFor: body.scheduledFor ? new Date(body.scheduledFor) : undefined,
      },
      include: { subject: { select: { name: true } }, section: { select: { name: true, class: { select: { name: true } } } } },
    });

    // Generate presigned URL for file upload (if teacher wants to attach a file)
    const { uploadUrl, key } = await getPresignedUploadUrl(`homework/${homework.id}`, 'application/pdf');

    // Notify students in this section
    setImmediate(async () => {
      const students = await fastify.prisma.student.findMany({
        where: { sectionId: body.sectionId, schoolId, deletedAt: null },
        include: { parents: { include: { parent: { include: { user: true } } } } },
      });
      const tokens = students.flatMap((s) =>
        s.parents.flatMap((pl) => pl.parent.user.fcmToken ? [pl.parent.user.fcmToken] : [])
      );
      if (tokens.length) {
        await sendMulticastPush(tokens, 'New Homework', STRINGS.notifications.homeworkNew(homework.subject.name, new Date(homework.dueDate).toLocaleDateString('en-IN')), { type: 'HOMEWORK_NEW', homeworkId: homework.id });
      }
    });

    return reply.status(201).send({ success: true, data: { homework, uploadUrl, uploadKey: key } });
  });

  /**
   * GET /homework/class/:sectionId — All homework for a class section.
   */
  fastify.get('/homework/class/:sectionId', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'SUBJECT_TEACHER', 'ADMIN', 'PARENT', 'STUDENT')],
  }, async (request, reply) => {
    const { sectionId } = request.params as { sectionId: string };
    const { schoolId } = request.jwtUser;
    const { page, limit } = PaginationSchema.parse(request.query);
    const skip = (page - 1) * limit;

    const [items, total] = await fastify.prisma.$transaction([
      fastify.prisma.homework.findMany({
        where: { sectionId, schoolId },
        include: { subject: { select: { id: true, name: true, code: true } }, teacher: { select: { firstName: true, lastName: true } } },
        orderBy: { dueDate: 'asc' },
        skip, take: limit,
      }),
      fastify.prisma.homework.count({ where: { sectionId, schoolId } }),
    ]);

    return reply.send({ success: true, data: items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  });

  /**
   * GET /homework/student/:studentId — Homework with submission status for a student.
   */
  fastify.get('/homework/student/:studentId', {
    preHandler: [authenticate, authorize('PARENT', 'STUDENT', 'CLASS_TEACHER', 'ADMIN')],
  }, async (request, reply) => {
    const { studentId } = request.params as { studentId: string };
    const { schoolId } = request.jwtUser;

    const student = await fastify.prisma.student.findFirst({ where: { id: studentId, schoolId }, select: { sectionId: true } });
    if (!student || !student.sectionId) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Student not found' } });

    const homework = await fastify.prisma.homework.findMany({
      where: { sectionId: student.sectionId, schoolId },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { firstName: true, lastName: true } },
        submissions: { where: { studentId }, select: { id: true, status: true, submittedAt: true, grade: true, feedback: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    return reply.send({ success: true, data: homework });
  });

  /**
   * PATCH /homework/:id/submit — Student submits homework.
   */
  fastify.patch('/homework/:id/submit', {
    preHandler: [authenticate, authorize('STUDENT', 'PARENT')],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = SubmitHomeworkSchema.parse(request.body);
    const { schoolId, userId } = request.jwtUser;

    const student = await fastify.prisma.student.findFirst({ where: { userId, schoolId } });
    if (!student) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Student not found' } });

    const homework = await fastify.prisma.homework.findFirst({ where: { id, schoolId } });
    if (!homework) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: STRINGS.homework.notFound } });

    const existing = await fastify.prisma.homeworkSubmission.findUnique({ where: { homeworkId_studentId: { homeworkId: id, studentId: student.id } } });
    if (existing) return reply.status(409).send({ success: false, error: { code: 'ALREADY_SUBMITTED', message: STRINGS.homework.alreadySubmitted } });

    const isLate = new Date() > new Date(homework.dueDate);
    const { uploadUrl, key } = await getPresignedUploadUrl(`submissions/${id}/${student.id}`, 'application/pdf');

    const submission = await fastify.prisma.homeworkSubmission.create({
      data: {
        homeworkId: id,
        studentId: student.id,
        note: body.note,
        status: isLate ? 'LATE_SUBMITTED' : 'SUBMITTED',
        submittedAt: new Date(),
      },
    });

    return reply.status(201).send({ success: true, data: { submission, uploadUrl, uploadKey: key, message: STRINGS.homework.submittedSuccess } });
  });

  /**
   * DELETE /homework/:id — Teacher soft-deletes homework.
   */
  fastify.delete('/homework/:id', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'SUBJECT_TEACHER', 'ADMIN')],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { schoolId } = request.jwtUser;

    const homework = await fastify.prisma.homework.findFirst({ where: { id, schoolId } });
    if (!homework) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: STRINGS.homework.notFound } });

    await fastify.prisma.homework.update({ where: { id }, data: { deletedAt: new Date() } });
    return reply.send({ success: true, data: { message: STRINGS.homework.deletedSuccess } });
  });

  /**
   * POST /homework/upload-url — Get S3 presigned URL for homework file.
   */
  fastify.post('/homework/upload-url', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'SUBJECT_TEACHER', 'ADMIN')],
  }, async (request, reply) => {
    const { contentType, homeworkId } = request.body as { contentType: string; homeworkId: string };
    const { uploadUrl, key, publicUrl } = await getPresignedUploadUrl(`homework/${homeworkId}`, contentType);
    return reply.send({ success: true, data: { uploadUrl, key, publicUrl } });
  });
};

export default homeworkRoutes;
