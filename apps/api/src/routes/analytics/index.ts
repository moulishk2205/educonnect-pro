import { FastifyPluginAsync } from 'fastify';
import { authenticate, authorize } from '../../middleware/authenticate';

/**
 * Analytics routes — /api/v1/analytics
 */
const analyticsRoutes: FastifyPluginAsync = async (fastify) => {
  /**
   * GET /analytics/dashboard — Admin dashboard KPIs and charts.
   */
  fastify.get('/dashboard', {
    preHandler: [authenticate, authorize('ADMIN', 'SUPER_ADMIN')],
  }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

    const [
      totalStudents,
      totalTeachers,
      todayPresent,
      todayTotal,
      feesCollectedMonth,
      recentAnnouncements,
    ] = await fastify.prisma.$transaction([
      fastify.prisma.student.count({ where: { schoolId, deletedAt: null, isActive: true } }),
      fastify.prisma.teacher.count({ where: { schoolId, deletedAt: null, isActive: true } }),
      fastify.prisma.attendance.count({ where: { schoolId, date: today, status: 'PRESENT' } }),
      fastify.prisma.attendance.count({ where: { schoolId, date: today } }),
      fastify.prisma.feePayment.aggregate({ where: { schoolId, isVerified: true, paidAt: { gte: monthStart } }, _sum: { amount: true } }),
      fastify.prisma.announcement.findMany({ where: { schoolId, publishedAt: { gte: new Date(Date.now() - 7 * 24 * 3600 * 1000) } }, orderBy: { publishedAt: 'desc' }, take: 10 }),
    ]);

    // 30-day attendance trend
    const last30Days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() - (29 - i));
      return d;
    });
    const attendanceTrend = await Promise.all(
      last30Days.map(async (date) => {
        const [present, total] = await fastify.prisma.$transaction([
          fastify.prisma.attendance.count({ where: { schoolId, date, status: 'PRESENT' } }),
          fastify.prisma.attendance.count({ where: { schoolId, date } }),
        ]);
        return { date: date.toISOString().split('T')[0], present, total, pct: total ? Math.round((present / total) * 100) : 0 };
      })
    );

    // Class-wise attendance heatmap (today)
    const sections = await fastify.prisma.section.findMany({ where: { schoolId, deletedAt: null }, include: { class: true } });
    const heatmap = await Promise.all(sections.map(async (sec) => {
      const [p, t] = await fastify.prisma.$transaction([
        fastify.prisma.attendance.count({ where: { schoolId, sectionId: sec.id, date: today, status: 'PRESENT' } }),
        fastify.prisma.attendance.count({ where: { schoolId, sectionId: sec.id, date: today } }),
      ]);
      return { sectionId: sec.id, sectionName: `${sec.class.name} - ${sec.name}`, present: p, total: t, pct: t ? Math.round((p / t) * 100) : null };
    }));

    // Teachers online (presence via Redis — stub returning active count)
    const teachersOnline = await fastify.redis.scard(`school:${schoolId}:online_teachers`) ?? 0;

    return reply.send({
      success: true,
      data: {
        kpi: {
          todayAttendancePct: todayTotal ? Math.round((todayPresent / todayTotal) * 100) : 0,
          activeStudents: totalStudents,
          totalTeachers,
          teachersOnline,
          feesCollectedMonth: feesCollectedMonth._sum.amount ?? 0,
        },
        attendanceTrend,
        classHeatmap: heatmap,
        recentAnnouncements,
      },
    });
  });

  /**
   * GET /analytics/engagement — Parent + teacher engagement metrics.
   */
  fastify.get('/engagement', {
    preHandler: [authenticate, authorize('ADMIN')],
  }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const monthStart = new Date();
    monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);

    const totalAnnouncements = await fastify.prisma.announcement.count({ where: { schoolId, publishedAt: { gte: monthStart } } });
    const totalReadReceipts = await fastify.prisma.announcementReadReceipt.count({ where: { announcement: { schoolId, publishedAt: { gte: monthStart } } } });
    const totalParents = await fastify.prisma.parent.count({ where: { schoolId, deletedAt: null } });
    const totalHomework = await fastify.prisma.homework.count({ where: { schoolId } });
    const submittedHomework = await fastify.prisma.homeworkSubmission.count({ where: { homework: { schoolId } } });

    return reply.send({
      success: true,
      data: {
        announcementReadRate: totalAnnouncements ? Math.round((totalReadReceipts / (totalAnnouncements * totalParents)) * 100) : 0,
        homeworkSubmissionRate: totalHomework ? Math.round((submittedHomework / totalHomework) * 100) : 0,
        totalParents,
      },
    });
  });
};

export default analyticsRoutes;
