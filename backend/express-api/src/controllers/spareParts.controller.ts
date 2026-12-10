import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { SparePartModel } from '../models/sparePart.model.js';
import { OPEN_ORDER_STATUSES, ORDER_STATUSES, OrderStatus, PartOrderModel } from '../models/partOrder.model.js';
import { assertOwnFiles } from '../services/file.service.js';
import { NotificationService } from '../services/notification.service.js';
import { objectId } from '../services/profile.service.js';
import { HttpError } from '../utils/httpError.js';
import { phoneSchema } from '../utils/phone.js';
import { inTransaction } from '../utils/transaction.js';

/** "Toyota, Honda" and ["Toyota", "Honda"] mean the same. */
const names = z.preprocess(
  (value) => (typeof value === 'string' ? value.split(',') : value),
  z.array(z.string().trim().max(60)).max(30).transform((list) => list.filter(Boolean))
);

const listing = {
  title: z.string().trim().min(3, 'Please give the part a name').max(120),
  description: z.string().trim().min(5, 'Please describe the part').max(2000),
  category: z.string().trim().min(1).max(60),
  condition: z.enum(['NEW', 'USED', 'REFURBISHED']),
  price: z.coerce.number().int('Enter a whole number of rupees').min(1, 'Enter a price greater than zero').max(10_000_000),
  partNumber: z.string().trim().max(60).optional(),
  photoIds: z.array(objectId).max(5, 'You can add up to five photos'),
};
export const createPartSchema = z.object({
  ...listing,
  compatibleMakes: names.default([]),
  compatibleModels: names.default([]),
  photoIds: listing.photoIds.default([]),
});
export const updatePartSchema = z
  .object({ ...listing, compatibleMakes: names, compatibleModels: names, isAvailable: z.boolean() })
  .partial();
export const purchaseSchema = z.object({
  deliveryAddress: z.string('Please enter the delivery address').trim().min(5, 'Please enter the delivery address').max(250),
  buyerPhone: phoneSchema,
  // Digital payments need merchant accounts that do not exist yet
  paymentMethod: z.literal('CASH_ON_DELIVERY', 'Only cash on delivery is available').default('CASH_ON_DELIVERY'),
});
export const orderStatusSchema = z.object({ status: z.enum(ORDER_STATUSES) });

/** Who may move an order from one state to the next. */
const NEXT: Record<'SELLER' | 'BUYER', Partial<Record<OrderStatus, OrderStatus[]>>> = {
  SELLER: { REQUESTED: ['CONFIRMED', 'DECLINED'], CONFIRMED: ['SHIPPED', 'DELIVERED', 'CANCELLED'], SHIPPED: ['DELIVERED', 'CANCELLED'] },
  BUYER: { REQUESTED: ['CANCELLED'], CONFIRMED: ['CANCELLED'] },
};

const escaped = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
const has = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

const openOrderFor = (partId: mongoose.Types.ObjectId) =>
  PartOrderModel.exists({ partId, status: { $in: OPEN_ORDER_STATUSES.filter((s) => s !== 'REQUESTED') } });

/** Phone numbers are shared only once the seller has accepted. */
function present(order: any, userId: string) {
  const json = order.toJSON() as any;
  if (!['REQUESTED', 'DECLINED'].includes(json.status)) return json;
  const isBuyer = String(json.buyerId?._id ?? json.buyerId) === userId;
  if (isBuyer) delete json.sellerId?.phone;
  else {
    delete json.buyerPhone;
    delete json.buyerId?.phone;
  }
  return json;
}

const notify = (userId: unknown, title: string, body: string, orderId: unknown) =>
  NotificationService.sendToUser({ userId: String(userId), title, body, type: 'GENERAL', data: { orderId: String(orderId) } });

export class SparePartsController {
  static async listParts(req: Request, res: Response) {
    const { search, category, condition, make, model, minPrice, maxPrice, sort } = req.query;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const price = { ...(Number(minPrice) > 0 && { $gte: Number(minPrice) }), ...(Number(maxPrice) > 0 && { $lte: Number(maxPrice) }) };
    const filter: any = {
      isAvailable: true,
      ...(has(category) && { category }),
      ...(has(condition) && { condition }),
      // Which cars the part fits
      ...(has(make) && { compatibleMakes: escaped(make.trim()) }),
      ...(has(model) && { compatibleModels: escaped(model.trim()) }),
      ...(Object.keys(price).length && { price }),
      ...(has(search) && { $text: { $search: search } }),
    };
    const order: Record<string, 1 | -1> = sort === 'price_asc' ? { price: 1 } : sort === 'price_desc' ? { price: -1 } : { createdAt: -1 };
    const [parts, total] = await Promise.all([
      SparePartModel.find(filter).populate('sellerId', 'name').sort(order).skip((page - 1) * limit).limit(limit),
      SparePartModel.countDocuments(filter),
    ]);
    return ApiResponse.success(res, 'Spare parts', { parts, total, page });
  }

  static async getPartById(req: Request, res: Response) {
    const part = await SparePartModel.findByIdAndUpdate(req.params.id, { $inc: { viewCount: 1 } }).populate('sellerId', 'name');
    if (!part) throw new HttpError(404, 'Part not found');
    return ApiResponse.success(res, 'Spare part', part);
  }

  /** Other listings of the same part, cheapest first: the same part number, or the same kind of part for the same car. */
  static async comparePart(req: Request, res: Response) {
    const part = await SparePartModel.findById(req.params.id);
    if (!part) throw new HttpError(404, 'Part not found');
    const same = part.partNumber
      ? { partNumber: escaped(part.partNumber) }
      : part.compatibleMakes.length
        ? { category: part.category, compatibleMakes: { $in: part.compatibleMakes.map(escaped) } }
        : null;
    const parts = same
      ? await SparePartModel.find({ ...same, _id: { $ne: part._id }, isAvailable: true })
          .populate('sellerId', 'name')
          .sort({ price: 1 })
          .limit(10)
      : [];
    return ApiResponse.success(res, 'Similar listings', { parts, matchedBy: part.partNumber ? 'PART_NUMBER' : 'CATEGORY_AND_CAR' });
  }

  static async createListing(req: AuthenticatedRequest, res: Response) {
    const { photoIds, ...data } = req.body as z.infer<typeof createPartSchema>;
    await assertOwnFiles(photoIds, req.user!.id, 'PART');
    const part = await SparePartModel.create({ ...data, photos: photoIds, sellerId: req.user!.id });
    return ApiResponse.success(res, 'Part listing created', part, 201);
  }

  static async updateListing(req: AuthenticatedRequest, res: Response) {
    const part = await SparePartModel.findById(req.params.id);
    if (!part) throw new HttpError(404, 'Part not found');
    if (part.sellerId.toString() !== req.user!.id && req.user!.role !== 'ADMIN') throw new HttpError(403, 'Access denied');
    const { photoIds, ...updates } = req.body as z.infer<typeof updatePartSchema>;
    if (updates.isAvailable && (await openOrderFor(part._id))) {
      throw new HttpError(409, 'This part is reserved for an accepted order');
    }
    if (photoIds) await assertOwnFiles(photoIds, part.sellerId.toString(), 'PART');
    part.set({ ...updates, ...(photoIds && { photos: photoIds }) });
    await part.save();
    return ApiResponse.success(res, 'Part listing updated', part);
  }

  static async deleteListing(req: AuthenticatedRequest, res: Response) {
    const part = await SparePartModel.findById(req.params.id);
    if (!part) throw new HttpError(404, 'Part not found');
    if (part.sellerId.toString() !== req.user!.id && req.user!.role !== 'ADMIN') throw new HttpError(403, 'Access denied');
    if (await openOrderFor(part._id)) throw new HttpError(409, 'Finish or cancel the accepted order first');
    await PartOrderModel.updateMany({ partId: part._id, status: 'REQUESTED' }, { status: 'DECLINED' });
    await part.deleteOne();
    return ApiResponse.success(res, 'Part listing deleted');
  }

  /** Asks the seller for the part. Nothing is reserved until the seller accepts. */
  static async purchasePart(req: AuthenticatedRequest, res: Response) {
    const input = req.body as z.infer<typeof purchaseSchema>;
    const part = await SparePartModel.findById(req.params.id);
    if (!part) throw new HttpError(404, 'Part not found');
    if (part.sellerId.toString() === req.user!.id) throw new HttpError(400, 'You cannot purchase your own listing');
    if (!part.isAvailable) throw new HttpError(409, 'This part is no longer available');
    const order = await PartOrderModel.create({
      ...input,
      partId: part._id,
      buyerId: req.user!.id,
      sellerId: part.sellerId,
      price: part.price,
      status: 'REQUESTED',
    }).catch((error) => {
      if (error?.code === 11000) throw new HttpError(409, 'You have already asked for this part');
      throw error;
    });
    await notify(part.sellerId, 'Somebody wants your part', `${part.title} for Rs. ${part.price}. Accept or decline the request.`, order._id);
    return ApiResponse.success(res, 'Your request was sent to the seller', order, 201);
  }

  static async getMyOrders(req: AuthenticatedRequest, res: Response) {
    const userId = req.user!.id;
    const orders = await PartOrderModel.find({ $or: [{ buyerId: userId }, { sellerId: userId }] })
      .populate('partId', 'title category condition price partNumber photos')
      .populate('buyerId', 'name phone')
      .populate('sellerId', 'name phone')
      .sort({ createdAt: -1 });
    return ApiResponse.success(res, 'Spare part orders', orders.map((order) => present(order, userId)));
  }

  static async getMyListings(req: AuthenticatedRequest, res: Response) {
    const parts = await SparePartModel.find({ sellerId: new mongoose.Types.ObjectId(req.user!.id) }).sort({ createdAt: -1 });
    return ApiResponse.success(res, 'My spare part listings', parts);
  }

  static async getAllOrders(_req: AuthenticatedRequest, res: Response) {
    const orders = await PartOrderModel.find()
      .populate('partId', 'title category condition price')
      .populate('buyerId', 'name phone')
      .populate('sellerId', 'name phone')
      .sort({ createdAt: -1 });
    return ApiResponse.success(res, 'All spare part orders', orders);
  }

  static async getOrderById(req: AuthenticatedRequest, res: Response) {
    const order = await PartOrderModel.findById(req.params.orderId)
      .populate('partId', 'title category condition price partNumber description photos')
      .populate('buyerId', 'name phone')
      .populate('sellerId', 'name phone');
    const idOf = (value: any) => String(value?._id ?? value);
    const user = req.user!;
    if (!order || (user.role !== 'ADMIN' && idOf(order.buyerId) !== user.id && idOf(order.sellerId) !== user.id)) {
      throw new HttpError(404, 'Order not found');
    }
    return ApiResponse.success(res, 'Order details', user.role === 'ADMIN' ? order : present(order, user.id));
  }

  static async updateOrderStatus(req: AuthenticatedRequest, res: Response) {
    const { status } = req.body as z.infer<typeof orderStatusSchema>;
    const userId = req.user!.id;
    const order = await PartOrderModel.findById(req.params.orderId);
    const isBuyer = order?.buyerId.toString() === userId;
    const isSeller = order?.sellerId.toString() === userId || req.user!.role === 'ADMIN';
    if (!order || (!isBuyer && !isSeller)) throw new HttpError(404, 'Order not found');
    if (!NEXT[isSeller ? 'SELLER' : 'BUYER'][order.status]?.includes(status)) {
      throw new HttpError(409, 'The order cannot be changed that way');
    }

    const { updated, declined } = await inTransaction(async (session) => {
      const updated = await PartOrderModel.findOneAndUpdate({ _id: order._id, status: order.status }, { status }, { new: true, session });
      if (!updated) throw new HttpError(409, 'The order was changed at the same time. Please refresh it.');
      let declined: { buyerId: unknown; _id: unknown }[] = [];
      if (status === 'CONFIRMED') {
        // Reserves the part in one step, so it cannot be promised to two buyers
        const reserved = await SparePartModel.findOneAndUpdate({ _id: order.partId, isAvailable: true }, { isAvailable: false }, { session });
        if (!reserved) throw new HttpError(409, 'This part is no longer available');
        declined = await PartOrderModel.find({ partId: order.partId, status: 'REQUESTED' }).session(session).lean();
        await PartOrderModel.updateMany({ partId: order.partId, status: 'REQUESTED' }, { status: 'DECLINED' }, { session });
      } else if (status === 'CANCELLED' && order.status !== 'REQUESTED') {
        await SparePartModel.updateOne({ _id: order.partId }, { isAvailable: true }, { session });
      }
      return { updated, declined };
    });

    await notify(isBuyer ? order.sellerId : order.buyerId, 'Spare part order', `The order is now ${status.toLowerCase()}.`, order._id);
    await Promise.all(declined.map((other) => notify(other.buyerId, 'Spare part order', 'The part went to another buyer.', other._id)));
    return ApiResponse.success(res, 'Order updated', present(updated, userId));
  }
}
