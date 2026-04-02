import { FastifyPluginAsync } from 'fastify';
import { authenticate, authorize } from '../../middleware/authenticate';
import { CreateReportJobSchema } from '@educonnect/types';
import { STRINGS } from '@educonnect/config';
import { Queue } from 'bullmq';
import { env } from '@educonnect/config';

const reportQueue = new Queue('reports', { connection: { url: env.REDIS_URL } });

/**
 * Reporting routes — /api/v1/reporting
 */
const reportingRoutes: FastifyPluginAsync = async (fastify) => {
  /**
   * POST /reports/request — Queue a report generation job.
   */
  fastify.post('/reports/request', {
    preHandler: [authenticate, authorize('ADMIN', 'FINANCE_OFFICER')],
  }, async (request, reply) => {
    const body = CreateReportJobSchema.parse(request.body);
    const { schoolId, userId } = request.jwtUser;

    const job = await fastify.prisma.reportJob.create({
      data: { schoolId, requestedBy: userId, type: body.type as any, params: body.params, status: 'QUEUED' },
    });

    // Enqueue the BullMQ job
    await reportQueue.add('generate-report', { jobId: job.id, schoolId, type: body.type, params: body.params }, { jobId: job.id });

    return reply.status(202).send({ success: true, data: { message: STRINGS.reporting.jobQueued, jobId: job.id } });
  });

  /**
   * GET /reports/:jobId/status — Poll report generation status.
   */
  fastify.get('/reports/:jobId/status', {
    preHandler: [authenticate],
  }, async (request, reply) => {
    const { jobId } = request.params as { jobId: string };
    const { schoolId } = request.jwtUser;

    const job = await fastify.prisma.reportJob.findFirst({ where: { id: jobId, schoolId } });
    if (!job) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: STRINGS.reporting.jobNotFound } });

    return reply.send({ success: true, data: { status: job.status, fileUrl: job.fileUrl, error: job.error, completedAt: job.completedAt } });
  });

  /**
   * GET /reports — List all report jobs for the school.
   */
  fastify.get('/reports', {
    preHandler: [authenticate, authorize('ADMIN', 'FINANCE_OFFICER')],
  }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const jobs = await fastify.prisma.reportJob.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return reply.send({ success: true, data: jobs });
  });
};

export default reportingRoutes;
