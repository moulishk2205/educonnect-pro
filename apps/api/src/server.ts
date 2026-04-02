import { buildApp } from './app';
import { env } from '@educonnect/config';
import type { Logger } from 'pino';
import { startMqttSubscriber } from './services/mqtt.service';
import { startReportWorker } from './workers/report.worker';
import { startOverdueAlertsJob } from './workers/overdue.worker';

async function main() {
  const app = await buildApp();

  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  console.info(`🚀 EduConnect API running on port ${env.PORT}`);

  // ── Background Workers ────────────────────────────────────────────────
  const log = app.log as unknown as Logger;
  startMqttSubscriber(log);
  startReportWorker(log);
  startOverdueAlertsJob(log);

  // ── Graceful Shutdown ─────────────────────────────────────────────────
  const shutdown = async (signal: string) => {
    console.info(`Received ${signal}. Shutting down gracefully…`);
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
