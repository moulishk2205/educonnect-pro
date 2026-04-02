import admin from 'firebase-admin';
import { env } from '@educonnect/config';

let initialized = false;

function initFirebase() {
  if (initialized || !env.FIREBASE_PROJECT_ID) return;
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
  });
  initialized = true;
}

export interface FcmMessage {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

/**
 * Sends a push notification to a single FCM device token.
 */
export async function sendPushNotification(message: FcmMessage): Promise<void> {
  if (!env.FIREBASE_PROJECT_ID) {
    console.log(`[DEV] FCM push to ${message.token}: ${message.title} — ${message.body}`);
    return;
  }
  initFirebase();
  try {
    await admin.messaging().send({
      token: message.token,
      notification: { title: message.title, body: message.body },
      data: message.data ?? {},
      android: { priority: 'high', notification: { sound: 'default' } },
      apns: { payload: { aps: { sound: 'default', badge: 1 } } },
    });
  } catch (err) {
    console.error('[FCM] Failed to send push notification:', err);
  }
}

/**
 * Sends a push notification to multiple FCM device tokens (batch, up to 500).
 */
export async function sendMulticastPush(tokens: string[], title: string, body: string, data?: Record<string, string>): Promise<void> {
  if (!tokens.length) return;
  if (!env.FIREBASE_PROJECT_ID) {
    console.log(`[DEV] FCM multicast to ${tokens.length} devices: ${title}`);
    return;
  }
  initFirebase();
  const chunks: string[][] = [];
  for (let i = 0; i < tokens.length; i += 500) chunks.push(tokens.slice(i, i + 500));
  for (const chunk of chunks) {
    try {
      await admin.messaging().sendEachForMulticast({
        tokens: chunk,
        notification: { title, body },
        data: data ?? {},
        android: { priority: 'high' },
      });
    } catch (err) {
      console.error('[FCM] Multicast failed:', err);
    }
  }
}
