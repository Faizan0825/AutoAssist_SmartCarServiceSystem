import mongoose, { ClientSession } from 'mongoose';

/** Runs all steps or none of them, and repeats them when two people act on the same record at once. */
export function inTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  return mongoose.connection.withSession((session) => session.withTransaction(() => work(session)));
}
