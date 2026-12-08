import crypto from 'node:crypto';
import { usesTemporaryDatabase } from '../config/database.js';
import { ENV } from '../config/environment.js';
import { OtpModel, OtpPurpose } from '../models/otp.model.js';
import { HttpError } from '../utils/httpError.js';
import { logger } from '../utils/logger.js';
import { delivery } from './delivery.service.js';

export const CODE_MINUTES = 10;
export const RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;

const hashCode = (userId: string, purpose: OtpPurpose, target: string, code: string) =>
  crypto.createHmac('sha256', ENV.JWT_SECRET).update(`${userId}|${purpose}|${target}|${code}`).digest('hex');

const TEXT: Record<OtpPurpose, string> = {
  VERIFY_EMAIL: 'confirm your email address',
  VERIFY_PHONE: 'confirm your mobile number',
  RESET_PASSWORD: 'choose a new password',
};

/**
 * Sends a six-digit code. The code is returned only while the API runs on the temporary development database,
 * so the app can be tried without an email or SMS account.
 */
export async function sendCode(userId: string, purpose: OtpPurpose, target: string): Promise<{ devCode?: string }> {
  const channel = purpose === 'VERIFY_PHONE' ? 'SMS' : 'EMAIL';
  delivery.assertAvailable(channel);

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  const now = Date.now();
  try {
    // Matches only when the last code is old enough; otherwise the unique index refuses a second record
    await OtpModel.findOneAndUpdate(
      { userId, purpose, sentAt: { $lt: new Date(now - RESEND_SECONDS * 1000) } },
      {
        target,
        codeHash: hashCode(userId, purpose, target, code),
        attempts: 0,
        sentAt: new Date(now),
        expiresAt: new Date(now + CODE_MINUTES * 60_000),
      },
      { upsert: true }
    );
  } catch (error: any) {
    if (error.code === 11000) throw new HttpError(429, 'Please wait a minute before asking for another code');
    throw error;
  }

  const text = `${code} is your AutoAssist code to ${TEXT[purpose]}. It works for ${CODE_MINUTES} minutes. Do not share it.`;
  const sending = channel === 'SMS' ? delivery.sms(target, text) : delivery.email(target, 'Your AutoAssist code', text);
  if (purpose === 'RESET_PASSWORD') {
    // Not awaited: the answer must take equally long whether or not the account exists
    sending.catch((error) => logger.error(`[OTP] ${error.message}`));
  } else {
    await sending;
  }
  return usesTemporaryDatabase() ? { devCode: code } : {};
}

/** Accepts a code once; five wrong attempts make it useless. */
export async function checkCode(userId: string, purpose: OtpPurpose, target: string, code: string): Promise<void> {
  const otp = await OtpModel.findOneAndUpdate(
    { userId, purpose, target, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } }
  );
  if (!otp) throw new HttpError(400, 'This code has expired. Please ask for a new one.');
  const given = hashCode(userId, purpose, target, code.trim());
  if (!crypto.timingSafeEqual(Buffer.from(otp.codeHash), Buffer.from(given))) {
    throw new HttpError(400, 'This code is not correct');
  }
  const used = await OtpModel.deleteOne({ _id: otp._id, codeHash: otp.codeHash });
  if (!used.deletedCount) throw new HttpError(400, 'This code was already used');
}
