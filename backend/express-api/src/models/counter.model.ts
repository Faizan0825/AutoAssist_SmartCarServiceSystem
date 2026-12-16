import mongoose, { ClientSession, Schema, Model } from 'mongoose';

const CounterSchema = new Schema<{ _id: string; value: number }>({ _id: String, value: { type: Number, default: 0 } });
const CounterModel: Model<{ _id: string; value: number }> =
  mongoose.models.Counter || mongoose.model('Counter', CounterSchema);

/** Readable numbers such as AA-001042 for requests, invoices and support tickets. */
export async function nextNumber(prefix: 'AA' | 'INV' | 'TKT', session?: ClientSession): Promise<string> {
  const counter = await CounterModel.findByIdAndUpdate(
    prefix,
    { $inc: { value: 1 } },
    { upsert: true, new: true, session }
  );
  return `${prefix}-${String(1000 + counter!.value).padStart(6, '0')}`;
}

/** [count] numbers in a row with one database call, for loading many records at once. */
export async function reserveNumbers(prefix: 'AA' | 'INV', count: number): Promise<string[]> {
  if (count <= 0) return [];
  const counter = await CounterModel.findByIdAndUpdate(prefix, { $inc: { value: count } }, { upsert: true, new: true });
  const first = counter!.value - count + 1;
  return Array.from({ length: count }, (_, index) => `${prefix}-${String(1000 + first + index).padStart(6, '0')}`);
}
