import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/environment.js';
import { hasPermission, Permission } from '../config/permissions.js';
import { getSettings } from '../models/platformSettings.model.js';
import { SessionModel } from '../models/session.model.js';
import { AdminRole, UserModel, UserRole } from '../models/user.model.js';
import { HttpError } from '../utils/httpError.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  adminRole?: AdminRole;
  sessionId: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

/** Checks the token and that its session and account still exist, so signing out and suspending work at once. */
export async function verifyAccessToken(token: string): Promise<AuthenticatedUser> {
  let claims: { id: string; sid: string };
  try {
    claims = jwt.verify(token, ENV.JWT_SECRET, { algorithms: ['HS256'] }) as typeof claims;
  } catch {
    throw new HttpError(401, 'Please sign in again');
  }
  if (!claims.sid) throw new HttpError(401, 'Please sign in again');

  const [session, user] = await Promise.all([
    SessionModel.exists({ _id: claims.sid, userId: claims.id, expiresAt: { $gt: new Date() } }),
    UserModel.findById(claims.id).select('email role adminRole accountStatus').lean(),
  ]);
  if (!session || !user || user.accountStatus === 'DELETED') throw new HttpError(401, 'Please sign in again');
  if (user.accountStatus === 'SUSPENDED') throw new HttpError(403, 'This account is suspended. Please contact support.');
  return {
    id: claims.id,
    email: user.email,
    role: user.role,
    adminRole: user.role === 'ADMIN' ? user.adminRole : undefined,
    sessionId: claims.sid,
  };
}

export function authenticate(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(new HttpError(401, 'Please sign in'));
  verifyAccessToken(header.slice(7))
    .then((user) => {
      req.user = user;
      next();
    })
    .catch(next);
}

export function authorize(roles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    next(req.user && roles.includes(req.user.role) ? undefined : new HttpError(403, 'You do not have access to this'));
  };
}

export const can = (user: AuthenticatedUser | undefined, permission: Permission): boolean =>
  user?.role === 'ADMIN' && hasPermission(user.adminRole, permission);

/** For staff only: the person's admin role must include this permission. */
export function requirePermission(permission: Permission) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    next(can(req.user, permission) ? undefined : new HttpError(403, 'Your role does not include this'));
  };
}

/**
 * The customer and mechanic routes also serve staff. They may only read or change things there when their role
 * allows it, so an analyst stays read-only and a verification officer does not see customers' requests.
 */
export function limitStaff(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  if (req.user?.role !== 'ADMIN') return next();
  const permission: Permission = req.method === 'GET' ? 'requests.read' : 'requests.manage';
  next(can(req.user, permission) ? undefined : new HttpError(403, 'Your role does not include this'));
}

/** During maintenance only staff can use the marketplace. */
export function refuseDuringMaintenance(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  if (req.user?.role === 'ADMIN' || req.method === 'GET') return next();
  getSettings()
    .then((settings) => next(settings.maintenanceMode ? new HttpError(503, settings.maintenanceMessage) : undefined))
    .catch(next);
}
