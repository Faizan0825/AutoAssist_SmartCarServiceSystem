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
