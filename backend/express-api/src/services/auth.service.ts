import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/environment.js';
import { SessionModel } from '../models/session.model.js';
import { IUser, UserModel } from '../models/user.model.js';
import { HttpError } from '../utils/httpError.js';
import { disconnectUser } from './notification.service.js';
import { checkCode, sendCode } from './otp.service.js';

const SESSION_DAYS = 30;
const SHORT_SESSION_HOURS = 12;
const PASSWORD_ROUNDS = 12;
// Compared when the account does not exist, so that both cases take equally long
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), PASSWORD_ROUNDS);

const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
const newToken = () => crypto.randomBytes(40).toString('hex');
export const hashPassword = (password: string) => bcrypt.hash(password, PASSWORD_ROUNDS);

const signAccessToken = (user: IUser, sessionId: unknown) =>
  jwt.sign({ id: user._id.toString(), email: user.email, role: user.role, sid: String(sessionId) }, ENV.JWT_SECRET, {
    expiresIn: '15m',
  });

async function startSession(user: IUser, remember = true) {
  if (user.accountStatus === 'SUSPENDED') {
    throw new HttpError(403, 'This account is suspended. Please contact support.');
  }
  const refreshToken = newToken();
  const hours = remember ? SESSION_DAYS * 24 : SHORT_SESSION_HOURS;
  const session = await SessionModel.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + hours * 3_600_000),
  });
  return { user: user.toJSON(), token: signAccessToken(user, session._id), refreshToken };
}

/** Signs the person out everywhere, or everywhere except on one device. */
export async function endSessions(userId: string, exceptSessionId?: string) {
  await SessionModel.deleteMany({ userId, ...(exceptSessionId ? { _id: { $ne: exceptSessionId } } : {}) });
  disconnectUser(userId);
}

export async function assertPhoneFree(phone: string, exceptUserId?: string) {
  const taken = await UserModel.exists({
    phone,
    accountStatus: { $ne: 'DELETED' },
    ...(exceptUserId ? { _id: { $ne: exceptUserId } } : {}),
  });
  if (taken) throw new HttpError(409, 'Another account already uses this mobile number');
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
}

const googleClient = new OAuth2Client();
export const google = {
  get enabled() {
    return ENV.GOOGLE_CLIENT_IDS.length > 0;
  },
  /** Replaced in the automated tests; Google's signature is checked everywhere else. */
  async verify(idToken: string): Promise<GoogleIdentity> {
    if (!ENV.GOOGLE_CLIENT_IDS.length) throw new HttpError(503, 'Google sign-in is not set up yet');
    try {
      const ticket = await googleClient.verifyIdToken({ idToken, audience: ENV.GOOGLE_CLIENT_IDS });
      const payload = ticket.getPayload()!;
      if (!payload.email || !payload.email_verified) throw new Error('unverified email');
      return { sub: payload.sub, email: payload.email.toLowerCase(), name: payload.name || '' };
    } catch {
      throw new HttpError(401, 'Google sign-in did not work. Please try again.');
    }
  },
};

type PublicRole = 'CUSTOMER' | 'MECHANIC';

function newAccount(data: { name: string; email: string; phone: string; role: PublicRole }) {
  return {
    ...data,
    acceptedTermsAt: new Date(),
    isApproved: data.role !== 'MECHANIC',
    isAvailable: data.role !== 'MECHANIC',
  };
}

export class AuthService {
  static async register(data: { name: string; email: string; password: string; phone: string; role: PublicRole }) {
    if (await UserModel.exists({ email: data.email })) {
      throw new HttpError(409, 'An account with this email already exists. Please sign in.');
    }
    await assertPhoneFree(data.phone);
    const { password, ...details } = data;
    const user = await UserModel.create({ ...newAccount(details), passwordHash: await hashPassword(password) });
    return startSession(user);
  }

  static async login(data: { email: string; password: string; remember?: boolean }) {
    const user = await UserModel.findOne({ email: data.email, accountStatus: { $ne: 'DELETED' } });
    const matches = await bcrypt.compare(data.password, user?.passwordHash || DUMMY_HASH);
    if (!user || !user.passwordHash || !matches) throw new HttpError(401, 'The email or password is not correct');
    return startSession(user, data.remember);
  }

  /** Signs in, links an existing account or, for a new person, first asks for the missing details. */
  static async googleSignIn(data: { idToken: string; role?: PublicRole; phone?: string; acceptedTerms?: boolean }) {
    const identity = await google.verify(data.idToken);
    let user = await UserModel.findOne({ googleId: identity.sub });

    if (!user) {
      user = await UserModel.findOne({ email: identity.email });
      if (user?.role === 'ADMIN') throw new HttpError(403, 'Staff accounts sign in with a password');
      if (user) {
        if (!user.emailVerified) {
          // Somebody may have registered this address without owning it, so their access ends here
          user.passwordHash = undefined;
          user.phoneVerified = false;
          await endSessions(user._id.toString());
        }
        user.googleId = identity.sub;
        user.emailVerified = true;
        await user.save();
      }
    }

    if (!user) {
      if (!data.role || !data.phone || !data.acceptedTerms) {
        return { needsProfile: true as const, name: identity.name, email: identity.email };
      }
      await assertPhoneFree(data.phone);
      user = await UserModel.create({
        ...newAccount({
          name: identity.name || identity.email.split('@')[0],
          email: identity.email,
          phone: data.phone,
          role: data.role,
        }),
        googleId: identity.sub,
        emailVerified: true,
      });
    }
    if (user.accountStatus === 'DELETED') throw new HttpError(403, 'This account was deleted');
    return startSession(user);
  }

  static async refresh(refreshToken: string) {
    const next = newToken();
    const session = await SessionModel.findOneAndUpdate(
      { tokenHash: hashToken(refreshToken), expiresAt: { $gt: new Date() } },
      { tokenHash: hashToken(next) },
      { new: true }
    );
    const user = session && (await UserModel.findById(session.userId));
    if (!session || !user || user.accountStatus !== 'ACTIVE') throw new HttpError(401, 'Please sign in again');
    return { token: signAccessToken(user, session._id), refreshToken: next, user: user.toJSON() };
  }

  static async logout(userId: string, sessionId: string) {
    await SessionModel.deleteOne({ _id: sessionId, userId });
    await UserModel.updateOne({ _id: userId }, { $unset: { fcmToken: 1 } });
  }

  static async forgotPassword(email: string) {
    const user = await UserModel.findOne({ email, accountStatus: 'ACTIVE' });
    if (!user) return {};
    try {
      return await sendCode(user._id.toString(), 'RESET_PASSWORD', user.email);
    } catch (error) {
      // "Please wait" would reveal that the account exists
      if (error instanceof HttpError && error.statusCode === 429) return {};
      throw error;
    }
  }

  static async resetPassword(email: string, code: string, newPassword: string) {
    const user = await UserModel.findOne({ email, accountStatus: 'ACTIVE' });
    if (!user) throw new HttpError(400, 'This code has expired. Please ask for a new one.');
    await checkCode(user._id.toString(), 'RESET_PASSWORD', user.email, code);
    user.passwordHash = await hashPassword(newPassword);
    user.emailVerified = true; // the code arrived at this address
    await user.save();
    await endSessions(user._id.toString());
  }

  /** People who came through Google can set their first password without an old one. */
  static async changePassword(userId: string, sessionId: string, newPassword: string, currentPassword?: string) {
    const user = (await UserModel.findById(userId))!;
    if (user.passwordHash && !(await bcrypt.compare(currentPassword || '', user.passwordHash))) {
      throw new HttpError(400, 'Your current password is not correct');
    }
    user.passwordHash = await hashPassword(newPassword);
    await user.save();
    await endSessions(userId, sessionId);
  }
}
