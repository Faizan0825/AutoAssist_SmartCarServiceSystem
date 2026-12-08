import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { ENV } from '../config/environment.js';
import { AuthenticatedUser } from '../middlewares/auth.middleware.js';
import { ActivityLogModel, IActivityLog } from '../models/activityLog.model.js';

type Entry = Pick<IActivityLog, 'action' | 'targetType'> & { targetId?: string; details?: string };

const sign = (entry: Entry & { actorId: unknown; actorRole: string; createdAt: Date }, previousHash: string) =>
  crypto
    .createHmac('sha256', ENV.AUDIT_SECRET)
    .update(
      JSON.stringify([
        previousHash, String(entry.actorId), entry.actorRole, entry.action, entry.targetType,
        entry.targetId ?? '', entry.details ?? '', entry.createdAt.toISOString(),
      ])
    )
    .digest('hex');

let queue: Promise<unknown> = Promise.resolve();

/** Adds an entry that also covers the entry before it, so a changed or removed entry can be noticed. */
export function audit(actor: Pick<AuthenticatedUser, 'id' | 'role' | 'adminRole'>, entry: Entry): Promise<void> {
  const write = queue.then(async () => {
    const last = await ActivityLogModel.findOne().sort({ createdAt: -1, _id: -1 }).select('hash createdAt').lean();
    const previousHash = last?.hash || '';
    const record = {
      ...entry,
      actorId: new mongoose.Types.ObjectId(actor.id),
      actorRole: actor.adminRole || actor.role,
      // Strictly later than the entry before, so the order is never in doubt
      createdAt: new Date(Math.max(Date.now(), last ? last.createdAt.getTime() + 1 : 0)),
    };
    await ActivityLogModel.create({ ...record, previousHash, hash: sign(record, previousHash) });
  });
  queue = write.catch(() => undefined);
  return write;
}

/** Entries written before the upgrade have no signature and are skipped. */
export async function verifyAuditLog(): Promise<{ intact: boolean; checked: number; firstProblemId?: string }> {
  let previousHash: string | undefined;
  let checked = 0;
  for await (const entry of ActivityLogModel.find().sort({ createdAt: 1, _id: 1 }).lean().cursor()) {
    if (!entry.hash) {
      if (previousHash !== undefined) return { intact: false, checked, firstProblemId: String(entry._id) };
      continue;
    }
    if (entry.previousHash !== (previousHash ?? '') || entry.hash !== sign(entry, entry.previousHash)) {
      return { intact: false, checked, firstProblemId: String(entry._id) };
    }
    previousHash = entry.hash;
    checked++;
  }
  return { intact: true, checked };
}
