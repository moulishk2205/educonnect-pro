import { PrismaClient } from '@prisma/client';
import { Logger } from 'pino';
import { sendMulticastPush } from '../services/fcm.service';

const prisma = new PrismaClient();

/**
 * BullMQ overdue fee alerts worker.
 * Runs daily at 8 AM to notify parents with overdue fees.
 * Uses setInterval as a simple scheduler (production: use node-cron or BullMQ repeat job).
 */
export function startOverdueAlertsJob(log: Logger): void {
  const runJob = async () => {
    try {
      log.info('Running overdue fee alerts job…');
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Mark all past-due PENDING fees as OVERDUE
      await prisma.fee.updateMany({
        where: { status: 'PENDING', dueDate: { lt: today } },
        data: { status: 'OVERDUE' },
      });

      // Get all overdue fees
      const overdueFees = await prisma.fee.findMany({
        where: { status: 'OVERDUE' },
        include: {
          student: {
            include: {
              parents: {
                include: {
                  parent: { include: { user: { select: { fcmToken: true } } } },
                },
              },
            },
          },
        },
      });

      const tokenSet = new Set<string>();
      for (const fee of overdueFees) {
        for (const link of fee.student.parents) {
          const token = link.parent.user.fcmToken;
          if (token) tokenSet.add(token);
        }
      }

      const tokens = [...tokenSet];
      if (tokens.length) {
        await sendMulticastPush(tokens, '⚠️ Fee Overdue', 'One or more fees are overdue. Please pay immediately to avoid penalties.', { type: 'FEE_OVERDUE' });
        log.info({ count: tokens.length }, 'Overdue fee alerts sent');
      }
    } catch (err) {
      log.error({ err }, 'Overdue alerts job failed');
    }
  };

  // Schedule daily at 8 AM
  const now = new Date();
  const next8am = new Date(now);
  next8am.setHours(8, 0, 0, 0);
  if (next8am <= now) next8am.setDate(next8am.getDate() + 1);
  const msUntil8am = next8am.getTime() - now.getTime();

  setTimeout(() => {
    runJob();
    setInterval(runJob, 24 * 60 * 60 * 1000);
  }, msUntil8am);

  log.info(`✔ Overdue alerts job scheduled (next run: ${next8am.toLocaleString('en-IN')})`);
}
