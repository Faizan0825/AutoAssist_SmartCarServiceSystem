import mongoose, { Schema, Document, Model } from 'mongoose';

export const FILE_PURPOSES = ['AVATAR', 'CATEGORY', 'VEHICLE', 'REQUEST', 'JOB', 'CHAT', 'COMPLAINT', 'IDENTITY', 'PART'] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

export interface IStoredFile extends Document {
  ownerId: mongoose.Types.ObjectId;
  purpose: FilePurpose;
  contentType: string;
  size: number;
  data: Buffer;
  createdAt: Date;
}

const StoredFileSchema = new Schema<IStoredFile>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    purpose: { type: String, enum: FILE_PURPOSES, required: true },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: true }
);

export const StoredFileModel: Model<IStoredFile> =
  mongoose.models.StoredFile || mongoose.model<IStoredFile>('StoredFile', StoredFileSchema);
