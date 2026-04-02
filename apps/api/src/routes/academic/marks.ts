import { FastifyPluginAsync } from 'fastify';
import { authenticate, authorize } from '../../middleware/authenticate';
import { BulkCreateMarksSchema, CreateExamSchema, PaginationSchema } from '@educonnect/types';
import { STRINGS } from '@educonnect/config';
import * as XLSX from 'xlsx';

/**
 * Marks & Exams routes — /api/v1/academic/marks and /api/v1/academic/exams
 */
const marksRoutes: FastifyPluginAsync = async (fastify) => {
  /** POST /marks/bulk — Save marks for multiple students in an exam+subject */
  fastify.post('/marks/bulk', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'SUBJECT_TEACHER', 'ADMIN')],
  }, async (request, reply) => {
    const body = BulkCreateMarksSchema.parse(request.body);
    const { schoolId } = request.jwtUser;

    const exam = await fastify.prisma.exam.findFirst({ where: { id: body.examId, schoolId } });
    if (!exam) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Exam not found' } });

    const upserts = body.records.map((r) => {
      const pct = (r.marksObtained / r.maxMarks) * 100;
      const grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 60 ? 'C' : pct >= 50 ? 'D' : 'F';
      return fastify.prisma.mark.upsert({
        where: { examId_studentId_subjectId: { examId: body.examId, studentId: r.studentId, subjectId: body.subjectId } },
        update: { marksObtained: r.marksObtained, maxMarks: r.maxMarks, grade, remarks: r.remarks },
        create: { schoolId, examId: body.examId, studentId: r.studentId, subjectId: body.subjectId, marksObtained: r.marksObtained, maxMarks: r.maxMarks, grade, remarks: r.remarks },
      });
    });
    await fastify.prisma.$transaction(upserts);
    return reply.status(201).send({ success: true, data: { message: STRINGS.marks.savedSuccess, count: body.records.length } });
  });

  /** POST /marks/import — Import marks from Excel file */
  fastify.post('/marks/import', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'SUBJECT_TEACHER', 'ADMIN')],
  }, async (request, reply) => {
    const data = await (request as any).file();
    if (!data) return reply.status(400).send({ success: false, error: { code: 'NO_FILE', message: 'Excel file required' } });
    const buffer = await data.toBuffer();
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<{ studentId: string; examId: string; subjectId: string; marks: number; maxMarks: number }>(sheet);

    const { schoolId } = request.jwtUser;
    const errors: string[] = [];
    const upserts = rows.map((row, i) => {
      if (!row.studentId || !row.examId || !row.subjectId || row.marks === undefined) {
        errors.push(`Row ${i + 2}: Missing required columns`);
        return null;
      }
      const pct = (row.marks / (row.maxMarks || 100)) * 100;
      const grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 60 ? 'C' : pct >= 50 ? 'D' : 'F';
      return fastify.prisma.mark.upsert({
        where: { examId_studentId_subjectId: { examId: row.examId, studentId: row.studentId, subjectId: row.subjectId } },
        update: { marksObtained: row.marks, maxMarks: row.maxMarks || 100, grade },
        create: { schoolId, examId: row.examId, studentId: row.studentId, subjectId: row.subjectId, marksObtained: row.marks, maxMarks: row.maxMarks || 100, grade },
      });
    }).filter(Boolean) as ReturnType<typeof fastify.prisma.mark.upsert>[];

    if (errors.length) return reply.status(400).send({ success: false, error: { code: 'IMPORT_ERRORS', message: STRINGS.marks.importFailed, details: errors } });

    await fastify.prisma.$transaction(upserts);
    return reply.send({ success: true, data: { message: STRINGS.marks.importSuccess, count: upserts.length } });
  });

  /** GET /marks/exam/:examId — All marks for an exam */
  fastify.get('/marks/exam/:examId', {
    preHandler: [authenticate, authorize('CLASS_TEACHER', 'SUBJECT_TEACHER', 'ADMIN')],
  }, async (request, reply) => {
    const { examId } = request.params as { examId: string };
    const { schoolId } = request.jwtUser;
    const marks = await fastify.prisma.mark.findMany({
      where: { examId, schoolId },
      include: { student: { select: { id: true, firstName: true, lastName: true, rollNo: true, admissionNo: true } }, subject: { select: { id: true, name: true } } },
      orderBy: [{ subject: { name: 'asc' } }, { student: { rollNo: 'asc' } }],
    });
    return reply.send({ success: true, data: marks });
  });

  /** GET /marks/student/:studentId — All marks for a student */
  fastify.get('/marks/student/:studentId', {
    preHandler: [authenticate, authorize('PARENT', 'STUDENT', 'ADMIN', 'CLASS_TEACHER')],
  }, async (request, reply) => {
    const { studentId } = request.params as { studentId: string };
    const { schoolId } = request.jwtUser;
    const marks = await fastify.prisma.mark.findMany({
      where: { studentId, schoolId },
      include: { exam: { select: { id: true, name: true, startDate: true } }, subject: { select: { id: true, name: true, code: true } } },
      orderBy: [{ exam: { startDate: 'desc' } }],
    });
    return reply.send({ success: true, data: marks });
  });

  /** POST /exams — Create an exam */
  fastify.post('/exams', {
    preHandler: [authenticate, authorize('ADMIN')],
  }, async (request, reply) => {
    const body = CreateExamSchema.parse(request.body);
    const { schoolId } = request.jwtUser;
    const exam = await fastify.prisma.exam.create({ data: { schoolId, classId: body.classId, name: body.name, startDate: new Date(body.startDate), endDate: new Date(body.endDate), academicYear: body.academicYear } });
    return reply.status(201).send({ success: true, data: exam });
  });

  /** GET /exams — List all exams */
  fastify.get('/exams', { preHandler: [authenticate] }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const { classId } = request.query as { classId?: string };
    const exams = await fastify.prisma.exam.findMany({
      where: { schoolId, ...(classId ? { classId } : {}), deletedAt: null },
      orderBy: { startDate: 'desc' },
    });
    return reply.send({ success: true, data: exams });
  });
};

export default marksRoutes;
