import nodemailer from 'nodemailer';
import { ENV } from '../config/environment.js';
import { HttpError } from '../utils/httpError.js';
import { logger } from '../utils/logger.js';

const mailer = ENV.SMTP_URL ? nodemailer.createTransport(ENV.SMTP_URL) : null;
const smsReady = !!(ENV.TWILIO_ACCOUNT_SID && ENV.TWILIO_AUTH_TOKEN && ENV.TWILIO_FROM);
const isProduction = ENV.NODE_ENV === 'production';

export const delivery = {
  emailReady: !!mailer,
  smsReady,

  /** Fails before anything is stored when a production server has no provider. */
  assertAvailable(channel: 'EMAIL' | 'SMS') {
    if (isProduction && !(channel === 'EMAIL' ? mailer : smsReady)) {
      throw new HttpError(503, channel === 'EMAIL' ? 'Emails cannot be sent yet' : 'Text messages cannot be sent yet');
    }
  },

  async email(to: string, subject: string, text: string): Promise<void> {
    if (!mailer) {
      this.assertAvailable('EMAIL');
      logger.info(`[Email not configured] To ${to}: ${subject} | ${text}`);
      return;
    }
    await mailer.sendMail({ from: ENV.MAIL_FROM, to, subject, text });
  },

  async sms(to: string, text: string): Promise<void> {
    if (!smsReady) {
      this.assertAvailable('SMS');
      logger.info(`[SMS not configured] To ${to}: ${text}`);
      return;
    }
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${ENV.TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${ENV.TWILIO_ACCOUNT_SID}:${ENV.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        },
        body: new URLSearchParams({ To: to, From: ENV.TWILIO_FROM, Body: text }),
      }
    );
    if (!response.ok) {
      logger.error(`[SMS] Provider answered ${response.status}`);
      throw new HttpError(502, 'The text message could not be sent. Please try again.');
    }
  },
};
