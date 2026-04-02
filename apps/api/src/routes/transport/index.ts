import { FastifyPluginAsync } from 'fastify';
import { authenticate, authorize } from '../../middleware/authenticate';
import {
  CreateRouteSchema, CreateStopSchema, CreateBusSchema,
  StudentBusAssignmentSchema, StartTripSchema, GpsPacketSchema,
} from '@educonnect/types';
import { STRINGS } from '@educonnect/config';
import { sendMulticastPush } from '../../services/fcm.service';
import { sendSms } from '../../services/sms.service';

/** Haversine distance in meters between two GPS coordinates */
function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Transport routes — /api/v1/transport
 */
const transportRoutes: FastifyPluginAsync = async (fastify) => {
  // ── Routes CRUD ──────────────────────────────────────────────────────

  fastify.get('/routes', { preHandler: [authenticate] }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const routes = await fastify.prisma.busRoute.findMany({ where: { schoolId }, include: { stops: { orderBy: { order: 'asc' } }, buses: true } });
    return reply.send({ success: true, data: routes });
  });

  fastify.post('/routes', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    const body = CreateRouteSchema.parse(request.body);
    const route = await fastify.prisma.busRoute.create({ data: { schoolId: request.jwtUser.schoolId, ...body } });
    return reply.status(201).send({ success: true, data: route });
  });

  fastify.put('/routes/:id', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = CreateRouteSchema.partial().parse(request.body);
    const route = await fastify.prisma.busRoute.update({ where: { id }, data: body });
    return reply.send({ success: true, data: route });
  });

  fastify.delete('/routes/:id', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    await fastify.prisma.busRoute.update({ where: { id: (request.params as { id: string }).id }, data: { deletedAt: new Date() } });
    return reply.send({ success: true, data: { message: STRINGS.transport.routeDeleted } });
  });

  // ── Stops CRUD ───────────────────────────────────────────────────────

  fastify.post('/routes/:routeId/stops', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    const { routeId } = request.params as { routeId: string };
    const body = CreateStopSchema.parse(request.body);
    const stop = await fastify.prisma.busStop.create({ data: { routeId, ...body } });
    return reply.status(201).send({ success: true, data: stop });
  });

  fastify.put('/stops/:id', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    const stop = await fastify.prisma.busStop.update({ where: { id: (request.params as { id: string }).id }, data: CreateStopSchema.partial().parse(request.body) });
    return reply.send({ success: true, data: stop });
  });

  fastify.delete('/stops/:id', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    await fastify.prisma.busStop.update({ where: { id: (request.params as { id: string }).id }, data: { deletedAt: new Date() } });
    return reply.send({ success: true, data: { message: STRINGS.transport.stopDeleted } });
  });

  // ── Bus CRUD ─────────────────────────────────────────────────────────

  fastify.get('/buses', { preHandler: [authenticate] }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const buses = await fastify.prisma.bus.findMany({ where: { schoolId }, include: { driver: true, route: true } });
    return reply.send({ success: true, data: buses });
  });

  fastify.post('/buses', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    const body = CreateBusSchema.parse(request.body);
    const bus = await fastify.prisma.bus.create({ data: { schoolId: request.jwtUser.schoolId, ...body } });
    return reply.status(201).send({ success: true, data: bus });
  });

  fastify.put('/buses/:id', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    const bus = await fastify.prisma.bus.update({ where: { id: (request.params as { id: string }).id }, data: CreateBusSchema.partial().parse(request.body) });
    return reply.send({ success: true, data: bus });
  });

  // ── Student Bus Assignment ─────────────────────────────────────────

  fastify.post('/assignments', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    const body = StudentBusAssignmentSchema.parse(request.body);
    const assignment = await fastify.prisma.studentBusAssignment.upsert({
      where: { studentId: body.studentId },
      update: { busId: body.busId, stopId: body.stopId },
      create: body,
    });
    return reply.status(201).send({ success: true, data: { message: STRINGS.transport.assignmentCreated, assignment } });
  });

  fastify.delete('/assignments/:studentId', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    await fastify.prisma.studentBusAssignment.delete({ where: { studentId: (request.params as { studentId: string }).studentId } });
    return reply.send({ success: true, data: { message: STRINGS.transport.assignmentDeleted } });
  });

  // ── Driver Trip Actions ───────────────────────────────────────────

  /** POST /trips/start — Driver starts a trip */
  fastify.post('/trips/start', { preHandler: [authenticate, authorize('DRIVER')] }, async (request, reply) => {
    const body = StartTripSchema.parse(request.body);
    const driver = await fastify.prisma.driver.findFirst({ where: { schoolId: request.jwtUser.schoolId, busId: body.busId } });
    if (!driver) return reply.status(404).send({ success: false, error: { code: 'DRIVER_NOT_FOUND', message: 'Driver not found for this bus' } });
    const trip = await fastify.prisma.trip.create({ data: { busId: body.busId, routeId: body.routeId, driverId: driver.id, tripType: body.tripType, status: 'ACTIVE', startedAt: new Date() } });
    return reply.status(201).send({ success: true, data: { message: STRINGS.transport.tripStarted, tripId: trip.id } });
  });

  /** POST /trips/end — Driver ends a trip */
  fastify.post('/trips/end', { preHandler: [authenticate, authorize('DRIVER')] }, async (request, reply) => {
    const { tripId } = request.body as { tripId: string };
    const trip = await fastify.prisma.trip.update({ where: { id: tripId }, data: { status: 'COMPLETED', endedAt: new Date() } });
    return reply.send({ success: true, data: { message: STRINGS.transport.tripEnded, trip } });
  });

  /** POST /trips/board — Mark a student as boarded */
  fastify.post('/trips/board', { preHandler: [authenticate, authorize('DRIVER')] }, async (request, reply) => {
    const { tripId, studentId, stopId } = request.body as { tripId: string; studentId: string; stopId: string };
    const existing = await fastify.prisma.boardingLog.findFirst({ where: { tripId, studentId } });
    const log = existing
      ? await fastify.prisma.boardingLog.update({ where: { id: existing.id }, data: { isBoarded: true, boardedAt: new Date() } })
      : await fastify.prisma.boardingLog.create({ data: { tripId, studentId, stopId, isBoarded: true, boardedAt: new Date() } });
    return reply.send({ success: true, data: { message: STRINGS.transport.studentBoarded, log } });
  });

  /** POST /trips/sos — Driver sends SOS */
  fastify.post('/trips/sos', { preHandler: [authenticate, authorize('DRIVER')] }, async (request, reply) => {
    const { tripId, lat, lng } = request.body as { tripId: string; lat: number; lng: number };
    const { schoolId } = request.jwtUser;
    await fastify.prisma.trip.update({ where: { id: tripId }, data: { sosAt: new Date(), sosLocation: `${lat},${lng}` } });

    // Alert admin and transport manager
    const admins = await fastify.prisma.user.findMany({
      where: { schoolId, role: { in: ['ADMIN', 'TRANSPORT_MANAGER'] }, fcmToken: { not: null } },
      select: { fcmToken: true },
    });
    const tokens = admins.flatMap((a) => a.fcmToken ? [a.fcmToken] : []);
    if (tokens.length) await sendMulticastPush(tokens, '🚨 SOS Alert', STRINGS.notifications.sosAlert('Bus', `${lat},${lng}`), { type: 'SOS', tripId, lat: String(lat), lng: String(lng) });

    return reply.send({ success: true, data: { message: STRINGS.transport.sosTriggered } });
  });

  // ── Live Tracking ─────────────────────────────────────────────────

  /** GET /buses/:busId/location — Current bus location from Redis cache */
  fastify.get('/buses/:busId/location', { preHandler: [authenticate] }, async (request, reply) => {
    const { busId } = request.params as { busId: string };
    const cached = await fastify.redis.get(`bus:location:${busId}`);
    if (!cached) return reply.status(404).send({ success: false, error: { code: 'NO_LOCATION', message: 'No GPS data available for this bus' } });
    return reply.send({ success: true, data: JSON.parse(cached) });
  });

  /** GET /fleet/live — All active buses with current locations */
  fastify.get('/fleet/live', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const buses = await fastify.prisma.bus.findMany({ where: { schoolId }, select: { id: true, registrationNo: true, model: true } });
    const fleet = await Promise.all(buses.map(async (bus) => {
      const cached = await fastify.redis.get(`bus:location:${bus.id}`);
      return { ...bus, location: cached ? JSON.parse(cached) : null };
    }));
    return reply.send({ success: true, data: fleet });
  });

  /** GET /trips/:tripId/log — Full GPS log for a trip */
  fastify.get('/trips/:tripId/log', { preHandler: [authenticate, authorize('ADMIN', 'TRANSPORT_MANAGER')] }, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };
    const logs = await fastify.prisma.gpsLog.findMany({ where: { tripId }, orderBy: { timestamp: 'asc' } });
    return reply.send({ success: true, data: logs });
  });
};

export default transportRoutes;
