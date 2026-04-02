import { FastifyPluginAsync } from 'fastify';
import { authenticate, authorize } from '../../middleware/authenticate';
import { CreateStudentSchema, UpdateStudentSchema, CreateTeacherSchema, CreateClassSchema, CreateSectionSchema, CreateSubjectSchema, AssignTeacherSchema, UpdateSchoolSchema, PaginationSchema } from '@educonnect/types';
import { STRINGS } from '@educonnect/config';
import bcrypt from 'bcryptjs';
import * as XLSX from 'xlsx';
import { getPresignedUploadUrl } from '../../services/s3.service';

/**
 * Admin routes — /api/v1/admin
 */
const adminRoutes: FastifyPluginAsync = async (fastify) => {
  // ── Students ──────────────────────────────────────────────────────

  fastify.get('/students', { preHandler: [authenticate, authorize('ADMIN', 'CLASS_TEACHER')] }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const { page, limit } = PaginationSchema.parse(request.query);
    const { classId, sectionId, search } = request.query as { classId?: string; sectionId?: string; search?: string };
    const skip = (page - 1) * limit;
    const where: any = { schoolId, deletedAt: null };
    if (sectionId) where.sectionId = sectionId;
    else if (classId) where.section = { classId };
    if (search) where.OR = [{ firstName: { contains: search, mode: 'insensitive' } }, { lastName: { contains: search, mode: 'insensitive' } }, { admissionNo: { contains: search, mode: 'insensitive' } }];

    const [students, total] = await fastify.prisma.$transaction([
      fastify.prisma.student.findMany({ where, include: { section: { include: { class: true } } }, orderBy: { rollNo: 'asc' }, skip, take: limit }),
      fastify.prisma.student.count({ where }),
    ]);
    return reply.send({ success: true, data: students, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  });

  fastify.post('/students', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const body = CreateStudentSchema.parse(request.body);
    const { schoolId } = request.jwtUser;
    const student = await fastify.prisma.student.create({ data: { schoolId, admissionNo: body.admissionNo, rollNo: body.rollNo, firstName: body.firstName, lastName: body.lastName, dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : undefined, gender: body.gender, bloodGroup: body.bloodGroup, address: body.address, sectionId: body.sectionId } });
    return reply.status(201).send({ success: true, data: { message: STRINGS.admin.studentCreated, student } });
  });

  fastify.put('/students/:id', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { schoolId } = request.jwtUser;
    const body = UpdateStudentSchema.parse(request.body);
    const student = await fastify.prisma.student.findFirst({ where: { id, schoolId } });
    if (!student) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: STRINGS.generic.notFound } });
    const updated = await fastify.prisma.student.update({ where: { id }, data: { ...body, dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : undefined } });
    return reply.send({ success: true, data: updated });
  });

  fastify.delete('/students/:id', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { schoolId } = request.jwtUser;
    const student = await fastify.prisma.student.findFirst({ where: { id, schoolId } });
    if (!student) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: STRINGS.generic.notFound } });
    await fastify.prisma.student.update({ where: { id }, data: { deletedAt: new Date() } });
    return reply.send({ success: true, data: { message: STRINGS.admin.studentDeleted } });
  });

  /** POST /students/import — Bulk CSV/Excel import */
  fastify.post('/students/import', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const data = await (request as any).file();
    if (!data) return reply.status(400).send({ success: false, error: { code: 'NO_FILE', message: 'File required' } });
    const buffer = await data.toBuffer();
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<any>(sheet);
    const { schoolId } = request.jwtUser;
    const errors: string[] = [];
    const creates: any[] = [];
    for (const [i, row] of rows.entries()) {
      if (!row.admissionNo || !row.firstName || !row.lastName) { errors.push(`Row ${i + 2}: admissionNo, firstName, lastName are required`); continue; }
      creates.push({ schoolId, admissionNo: String(row.admissionNo), firstName: row.firstName, lastName: row.lastName, rollNo: row.rollNo ? String(row.rollNo) : undefined });
    }
    if (errors.length) return reply.status(400).send({ success: false, error: { code: 'IMPORT_ERRORS', message: 'Some rows have errors', details: errors } });
    await fastify.prisma.student.createMany({ data: creates, skipDuplicates: true });
    return reply.send({ success: true, data: { message: STRINGS.admin.studentsImported(creates.length), count: creates.length } });
  });

  /** POST /students/promote — Bulk promote students to next class */
  fastify.post('/students/promote', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const { fromSectionId, toSectionId } = request.body as { fromSectionId: string; toSectionId: string };
    const { schoolId } = request.jwtUser;
    const result = await fastify.prisma.student.updateMany({ where: { sectionId: fromSectionId, schoolId }, data: { sectionId: toSectionId } });
    return reply.send({ success: true, data: { message: STRINGS.admin.studentsPromoted(result.count), count: result.count } });
  });

  // ── Teachers ──────────────────────────────────────────────────────

  fastify.get('/teachers', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const teachers = await fastify.prisma.teacher.findMany({ where: { schoolId, deletedAt: null }, include: { classAssignments: { include: { section: { include: { class: true } } } }, subjectAssignments: { include: { subject: true } } } });
    return reply.send({ success: true, data: teachers });
  });

  fastify.post('/teachers', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const body = CreateTeacherSchema.parse(request.body);
    const { schoolId } = request.jwtUser;
    const passwordHash = await bcrypt.hash(body.password, 12);
    const user = await fastify.prisma.user.create({ data: { schoolId, email: body.email, phone: body.phone, passwordHash, role: body.role } });
    const teacher = await fastify.prisma.teacher.create({ data: { schoolId, userId: user.id, employeeId: body.employeeId, firstName: body.firstName, lastName: body.lastName, qualification: body.qualification, specialization: body.specialization, dateOfJoining: body.dateOfJoining ? new Date(body.dateOfJoining) : undefined } });
    return reply.status(201).send({ success: true, data: { message: STRINGS.admin.teacherCreated, teacher } });
  });

  fastify.put('/teachers/:id', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as any;
    const teacher = await fastify.prisma.teacher.update({ where: { id }, data: { firstName: body.firstName, lastName: body.lastName, qualification: body.qualification, specialization: body.specialization } });
    return reply.send({ success: true, data: teacher });
  });

  fastify.delete('/teachers/:id', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    await fastify.prisma.teacher.update({ where: { id: (request.params as { id: string }).id }, data: { deletedAt: new Date() } });
    return reply.send({ success: true, data: { message: STRINGS.admin.teacherDeleted } });
  });

  // ── Classes & Sections ─────────────────────────────────────────────

  fastify.get('/classes', { preHandler: [authenticate] }, async (request, reply) => {
    const classes = await fastify.prisma.class.findMany({ where: { schoolId: request.jwtUser.schoolId, deletedAt: null }, include: { sections: true }, orderBy: { numericLevel: 'asc' } });
    return reply.send({ success: true, data: classes });
  });

  fastify.post('/classes', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const body = CreateClassSchema.parse(request.body);
    const cls = await fastify.prisma.class.create({ data: { schoolId: request.jwtUser.schoolId, ...body } });
    return reply.status(201).send({ success: true, data: cls });
  });

  fastify.post('/classes/:id/sections', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = CreateSectionSchema.parse(request.body);
    const section = await fastify.prisma.section.create({ data: { schoolId: request.jwtUser.schoolId, classId: id, ...body } });
    return reply.status(201).send({ success: true, data: section });
  });

  fastify.post('/classes/:id/assign-teacher', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = AssignTeacherSchema.parse(request.body);
    const { schoolId } = request.jwtUser;
    const assignment = await fastify.prisma.classTeacherAssignment.upsert({
      where: { sectionId: body.sectionId },
      update: { teacherId: body.teacherId, academicYear: body.academicYear },
      create: { schoolId, teacherId: body.teacherId, sectionId: body.sectionId, academicYear: body.academicYear },
    });
    return reply.status(201).send({ success: true, data: { message: STRINGS.admin.assignmentSaved, assignment } });
  });

  // ── Subjects ──────────────────────────────────────────────────────

  fastify.get('/subjects', { preHandler: [authenticate] }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const { classId } = request.query as { classId?: string };
    const subjects = await fastify.prisma.subject.findMany({ where: { schoolId, ...(classId ? { classId } : {}), deletedAt: null }, include: { teacherAssignments: { include: { teacher: true } } } });
    return reply.send({ success: true, data: subjects });
  });

  fastify.post('/subjects', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const body = CreateSubjectSchema.parse(request.body);
    const subject = await fastify.prisma.subject.create({ data: { schoolId: request.jwtUser.schoolId, ...body } });
    return reply.status(201).send({ success: true, data: subject });
  });

  fastify.post('/subjects/:id/assign-teacher', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = AssignTeacherSchema.parse(request.body);
    const { schoolId } = request.jwtUser;
    const assignment = await fastify.prisma.subjectTeacherAssignment.upsert({
      where: { teacherId_subjectId_sectionId_academicYear: { teacherId: body.teacherId, subjectId: id, sectionId: body.sectionId, academicYear: body.academicYear } },
      update: {},
      create: { schoolId, teacherId: body.teacherId, subjectId: id, sectionId: body.sectionId, academicYear: body.academicYear },
    });
    return reply.status(201).send({ success: true, data: { message: STRINGS.admin.assignmentSaved, assignment } });
  });

  // ── School Profile ────────────────────────────────────────────────

  fastify.get('/school', { preHandler: [authenticate] }, async (request, reply) => {
    const school = await fastify.prisma.school.findFirst({ where: { id: request.jwtUser.schoolId } });
    return reply.send({ success: true, data: school });
  });

  fastify.put('/school', { preHandler: [authenticate, authorize('ADMIN', 'SUPER_ADMIN')] }, async (request, reply) => {
    const body = UpdateSchoolSchema.parse(request.body);
    // Handle logo upload URL if logo-related field is present
    let logoUploadUrl: string | undefined;
    if ((request.body as any).uploadLogo) {
      const { uploadUrl } = await getPresignedUploadUrl(`logos/${request.jwtUser.schoolId}`, 'image/jpeg');
      logoUploadUrl = uploadUrl;
    }
    const school = await fastify.prisma.school.update({ where: { id: request.jwtUser.schoolId }, data: { ...body, academicYearStart: body.academicYearStart ? new Date(body.academicYearStart) : undefined, academicYearEnd: body.academicYearEnd ? new Date(body.academicYearEnd) : undefined } });
    return reply.send({ success: true, data: { school, ...(logoUploadUrl ? { logoUploadUrl } : {}) } });
  });
};

export default adminRoutes;
