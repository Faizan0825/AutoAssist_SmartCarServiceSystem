import { z } from 'zod';

/** Turns 0300 1234567, 92300…, +92-300-… into +923001234567, or returns null. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '').replace(/^00/, '');
  const match = /^(?:92|0)?(3\d{9})$/.exec(digits);
  return match ? `+92${match[1]}` : null;
}

export const phoneSchema = z.string().transform((value, ctx) => {
  const phone = normalizePhone(value);
  if (!phone) {
    ctx.addIssue({ code: 'custom', message: 'Enter a Pakistani mobile number, for example 0300 1234567' });
    return z.NEVER;
  }
  return phone;
});

/** Hides phone numbers and email addresses until a booking exists. */
export const maskContacts = (text: string): string =>
  text
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[hidden until booking]')
    .replace(/\+?\d(?:[\s().-]*\d){9,}/g, '[hidden until booking]');
