import axios from 'axios';
import { env } from '@educonnect/config';

/**
 * Sends an OTP to an Indian mobile number via MSG91.
 * Falls back to console log in development if MSG91 key is not configured.
 */
export async function sendOtp(phone: string, otp: string): Promise<void> {
  if (!env.MSG91_AUTH_KEY) {
    // Development fallback
    console.log(`[DEV] OTP for ${phone}: ${otp}`);
    return;
  }
  try {
    await axios.post(
      'https://api.msg91.com/api/v5/otp',
      { template_id: env.MSG91_TEMPLATE_ID, mobile: `91${phone}`, otp },
      { headers: { authkey: env.MSG91_AUTH_KEY, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('[SMS] Failed to send OTP:', err);
    // Don't throw — OTP sending failure should not block auth flow
  }
}

/**
 * Sends a generic transactional SMS via MSG91.
 */
export async function sendSms(phone: string, message: string): Promise<void> {
  if (!env.MSG91_AUTH_KEY) {
    console.log(`[DEV] SMS to ${phone}: ${message}`);
    return;
  }
  try {
    await axios.post(
      'https://api.msg91.com/api/sendhttp.php',
      null,
      {
        params: {
          authkey: env.MSG91_AUTH_KEY,
          mobiles: `91${phone}`,
          message,
          sender: env.MSG91_SENDER_ID ?? 'EDCNCT',
          route: '4',
          country: '91',
        },
      }
    );
  } catch (err) {
    console.error('[SMS] Failed to send SMS:', err);
  }
}
