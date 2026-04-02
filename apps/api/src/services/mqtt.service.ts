import mqtt from 'mqtt';
import { Logger } from 'pino';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { env } from '@educonnect/config';
import { GpsPacketSchema } from '@educonnect/types';
import { sendMulticastPush } from './fcm.service';
import { sendSms } from './sms.service';

let mqttClient: mqtt.MqttClient | null = null;

/** Haversine distance in meters */
function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Starts the MQTT GPS subscriber.
 * Subscribes to transport/gps/+ topics.
 * On each GPS packet:
 *   1. Validates packet schema
 *   2. Writes current location to Redis (TTL 120s)
 *   3. Logs to GpsLog table
 *   4. Checks geofences for upcoming stops → FCM at 500m, FCM+SMS at 100m
 */
export function startMqttSubscriber(log: Logger): void {
  const prisma = new PrismaClient();
  const redis = new Redis(env.REDIS_URL);

  let reconnectDelay = 1000;

  function connect() {
    mqttClient = mqtt.connect(env.MQTT_BROKER_URL, {
      username: env.MQTT_USERNAME,
      password: env.MQTT_PASSWORD,
      reconnectPeriod: 0, // Manual reconnect with backoff
    });

    mqttClient.on('connect', () => {
      log.info('✔ MQTT GPS subscriber connected');
      reconnectDelay = 1000;
      mqttClient!.subscribe('transport/gps/+', { qos: 1 });
    });

    mqttClient.on('error', (err) => {
      log.error({ err }, 'MQTT error');
    });

    mqttClient.on('close', () => {
      log.warn(`MQTT disconnected. Reconnecting in ${reconnectDelay}ms…`);
      setTimeout(connect, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 30000);
    });

    mqttClient.on('message', async (topic, message) => {
      try {
        const raw = JSON.parse(message.toString());
        const packet = GpsPacketSchema.safeParse(raw);
        if (!packet.success) {
          log.warn({ topic, raw }, 'Invalid GPS packet');
          return;
        }

        const { busId, lat, lng, speed, timestamp, tripId } = packet.data;

        // 1. Write to Redis (last known location, TTL 2 min)
        const locationData = JSON.stringify({ busId, lat, lng, speed, timestamp, tripId, updatedAt: new Date().toISOString() });
        await redis.set(`bus:location:${busId}`, locationData, 'EX', 120);

        // 2. Log to DB (async, don't await)
        prisma.gpsLog.create({ data: { busId, tripId, lat, lng, speed, timestamp: new Date(timestamp) } }).catch(() => {});

        // 3. Geofence check for upcoming stops
        const trip = await prisma.trip.findFirst({
          where: { id: tripId, status: 'ACTIVE' },
          include: {
            route: {
              include: {
                stops: {
                  include: {
                    studentAssignments: {
                      include: {
                        student: {
                          include: {
                            parents: {
                              include: {
                                parent: { include: { user: true } },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                  orderBy: { order: 'asc' },
                },
              },
            },
          },
        });
        if (!trip) return;

        for (const stop of trip.route.stops) {
          const dist = haversineMeters(lat, lng, stop.lat, stop.lng);

          if (dist <= 100) {
            // FCM + SMS alert: Bus at stop
            const tokens = stop.studentAssignments.flatMap((sa) => sa.student.parents.flatMap((pl) => pl.parent.user.fcmToken ? [pl.parent.user.fcmToken] : []));
            const phones = stop.studentAssignments.flatMap((sa) => sa.student.parents.flatMap((pl) => pl.parent.phone ? [pl.parent.phone] : []));
            if (tokens.length) await sendMulticastPush(tokens, '🚌 Bus At Your Stop', `Bus is now at ${stop.name}. Board immediately!`, { type: 'BUS_AT_STOP', stopId: stop.id });
            for (const phone of phones) await sendSms(phone, `EduConnect: Bus is at ${stop.name} now. Please board.`);
          } else if (dist <= 500) {
            // FCM only: Bus approaching
            const eta = Math.round(dist / (speed || 20) / 60 * 1000 / 1000) || 2;
            const tokens = stop.studentAssignments.flatMap((sa) => sa.student.parents.flatMap((pl) => pl.parent.user.fcmToken ? [pl.parent.user.fcmToken] : []));
            if (tokens.length) await sendMulticastPush(tokens, '🚌 Bus Approaching', `Bus approaching ${stop.name} — ETA ~${eta} min`, { type: 'BUS_APPROACHING', stopId: stop.id, eta: String(eta) });
          }
        }
      } catch (err) {
        log.error({ err, topic }, 'GPS message processing error');
      }
    });
  }

  connect();
}
