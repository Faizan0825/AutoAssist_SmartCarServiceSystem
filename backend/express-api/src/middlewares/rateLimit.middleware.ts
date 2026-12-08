import { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { ENV } from '../config/environment.js';

const ip = (req: Request) => ipKeyGenerator(req.ip || '');

function limiter(minutes: number, limit: number, message: string, key: (req: Request) => string = ip) {
  return rateLimit({
    windowMs: minutes * 60_000,
    limit: ENV.NODE_ENV === 'test' ? limit * ENV.TEST_LIMIT_FACTOR : limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: key,
    message: { success: false, message },
  });
}

const byUser = (req: Request) => (req as any).user?.id || ip(req);

export const apiLimit = limiter(1, 300, 'Too many requests. Please wait a moment.');
/** Counts per account and address, so that one attacker can't lock out a whole network. */
export const loginLimit = limiter(
  15,
  10,
  'Too many attempts. Please wait 15 minutes and try again.',
  (req) => `${ip(req)}|${String(req.body?.email || '').toLowerCase()}`
);
/** Counts per account whatever address the attempts come from. */
export const accountLimit = limiter(
  60,
  30,
  'Too many attempts for this account. Please try again in an hour.',
  (req) => String(req.body?.email || '').toLowerCase()
);
export const registerLimit = limiter(60, 20, 'Too many new accounts from this connection. Please try again later.');
export const codeLimit = limiter(60, 10, 'Too many codes were requested. Please try again in an hour.', byUser);
export const uploadLimit = limiter(60, 100, 'Too many uploads. Please try again later.', byUser);
export const messageLimit = limiter(1, 40, 'You are sending messages too quickly.', byUser);
