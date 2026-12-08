import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { SparePartModel } from '../models/sparePart.model.js';
import { PartOrderModel } from '../models/partOrder.model.js';
import { NotificationService } from '../services/notification.service.js';

export class SparePartsController {
  static async listParts(req: Request, res: Response) {
    try {
      const { search, category, condition, minPrice, maxPrice, page = '1', limit = '20', sort } = req.query as Record<string, string>;
      const filter: any = { isAvailable: true };

      if (category) filter.category = category;
      if (condition) filter.condition = condition;
      if (minPrice || maxPrice) {
        filter.price = {};
        if (minPrice) filter.price.$gte = parseFloat(minPrice);
        if (maxPrice) filter.price.$lte = parseFloat(maxPrice);
      }
      if (search) {
        filter.$text = { $search: search };
      }

      let sortObj: any = { createdAt: -1 };
      if (sort === 'price_asc') sortObj = { price: 1 };
      else if (sort === 'price_desc') sortObj = { price: -1 };

      const skip = (parseInt(page) - 1) * parseInt(limit);
      const parts = await SparePartModel.find(filter)
        .populate('sellerId', 'name')
        .sort(sortObj)
        .skip(skip)
        .limit(parseInt(limit));

      const total = await SparePartModel.countDocuments(filter);
      return ApiResponse.success(res, 'Spare parts', { parts, total, page: parseInt(page) });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async getPartById(req: Request, res: Response) {
    try {
      const part = await SparePartModel.findById(req.params.id).populate('sellerId', 'name');
      if (!part) return ApiResponse.error(res, 'Part not found', 404);

      // Increment view count
      await SparePartModel.findByIdAndUpdate(req.params.id, { $inc: { viewCount: 1 } });

      return ApiResponse.success(res, 'Spare part', part);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async createListing(req: AuthenticatedRequest, res: Response) {
    try {
      const { title, description, category, condition, price, compatibleMakes, compatibleModels, partNumber } = req.body;

      const makesArray = typeof compatibleMakes === 'string'
        ? compatibleMakes.split(',').map((s: string) => s.trim()).filter(Boolean)
        : (compatibleMakes || []);

      const modelsArray = typeof compatibleModels === 'string'
        ? compatibleModels.split(',').map((s: string) => s.trim()).filter(Boolean)
        : (compatibleModels || []);

      const part = await SparePartModel.create({
        sellerId: new mongoose.Types.ObjectId(req.user!.id),
        title,
        description,
        category,
        condition,
        price,
        compatibleMakes: makesArray,
        compatibleModels: modelsArray,
        partNumber,
        isAvailable: true,
        viewCount: 0,
      });

      return ApiResponse.success(res, 'Part listing created', part, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async updateListing(req: AuthenticatedRequest, res: Response) {
    try {
      const part = await SparePartModel.findById(req.params.id);
      if (!part) return ApiResponse.error(res, 'Part not found', 404);

      if (part.sellerId.toString() !== req.user!.id && req.user!.role !== 'ADMIN') {
        return ApiResponse.error(res, 'Access denied', 403);
      }

      const allowedFields = ['title', 'description', 'category', 'condition', 'price', 'compatibleMakes', 'compatibleModels', 'partNumber', 'isAvailable'];
      const updates: any = {};
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) updates[field] = req.body[field];
      }

      const updated = await SparePartModel.findByIdAndUpdate(req.params.id, updates, { new: true });
      return ApiResponse.success(res, 'Part listing updated', updated);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async deleteListing(req: AuthenticatedRequest, res: Response) {
    try {
      const part = await SparePartModel.findById(req.params.id);
      if (!part) return ApiResponse.error(res, 'Part not found', 404);

      if (part.sellerId.toString() !== req.user!.id && req.user!.role !== 'ADMIN') {
        return ApiResponse.error(res, 'Access denied', 403);
      }

      await SparePartModel.findByIdAndDelete(req.params.id);
      return ApiResponse.success(res, 'Part listing deleted');
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async purchasePart(req: AuthenticatedRequest, res: Response) {
    try {
      const { deliveryAddress, buyerPhone, paymentMethod = 'CASH_ON_DELIVERY' } = req.body;
      if (!deliveryAddress || !buyerPhone) {
        return ApiResponse.error(res, 'deliveryAddress and buyerPhone are required', 400);
      }

      const listing = await SparePartModel.findById(req.params.id);
      if (!listing) return ApiResponse.error(res, 'Part not found', 404);
      if (listing.sellerId.toString() === req.user!.id) {
        return ApiResponse.error(res, 'You cannot purchase your own listing', 400);
      }
      // Reserves the part in one step, so two buyers can't both get it
      const part = await SparePartModel.findOneAndUpdate(
        { _id: listing._id, isAvailable: true },
        { isAvailable: false },
        { new: true }
      );
      if (!part) return ApiResponse.error(res, 'This spare part has already been sold', 400);

      const order = await PartOrderModel.create({
        partId: part._id,
        buyerId: new mongoose.Types.ObjectId(req.user!.id),
        sellerId: part.sellerId,
        price: part.price,
        deliveryAddress,
        buyerPhone,
        paymentMethod,
        status: 'CONFIRMED',
      });

      await NotificationService.sendToUser({
        userId: part.sellerId.toString(),
        title: 'Spare Part Purchased!',
        body: `Your listing "${part.title}" was purchased for Rs. ${part.price}.`,
        type: 'GENERAL',
        data: { orderId: order._id.toString(), partId: part._id.toString() },
      });

      return ApiResponse.success(res, 'Spare part purchased successfully', order, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async getMyOrders(req: AuthenticatedRequest, res: Response) {
    try {
      const userObjId = new mongoose.Types.ObjectId(req.user!.id);
      const orders = await PartOrderModel.find({
        $or: [{ buyerId: userObjId }, { sellerId: userObjId }],
      })
        .populate('partId', 'title category condition price partNumber')
        .populate('buyerId', 'name phone')
        .populate('sellerId', 'name phone')
        .sort({ createdAt: -1 });

      return ApiResponse.success(res, 'Spare part orders', orders);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async getMyListings(req: AuthenticatedRequest, res: Response) {
    try {
      const parts = await SparePartModel.find({
        sellerId: new mongoose.Types.ObjectId(req.user!.id),
      }).sort({ createdAt: -1 });
      return ApiResponse.success(res, 'My spare part listings', parts);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async getAllOrders(req: AuthenticatedRequest, res: Response) {
    try {
      const orders = await PartOrderModel.find()
        .populate('partId', 'title category condition price')
        .populate('buyerId', 'name phone')
        .populate('sellerId', 'name phone')
        .sort({ createdAt: -1 });
      return ApiResponse.success(res, 'All spare part orders', orders);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async getOrderById(req: AuthenticatedRequest, res: Response) {
    try {
      const order = await PartOrderModel.findById(req.params.orderId)
        .populate('partId', 'title category condition price partNumber description')
        .populate('buyerId', 'name phone')
        .populate('sellerId', 'name phone');
      if (!order) return ApiResponse.error(res, 'Order not found', 404);

      const buyerId = (order.buyerId as any)?._id?.toString() || order.buyerId.toString();
      const sellerId = (order.sellerId as any)?._id?.toString() || order.sellerId.toString();
      if (req.user!.role !== 'ADMIN' && buyerId !== req.user!.id && sellerId !== req.user!.id) {
        return ApiResponse.error(res, 'Access denied', 403);
      }

      return ApiResponse.success(res, 'Order details', order);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async updateOrderStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const { status } = req.body;
      const order = await PartOrderModel.findById(req.params.orderId);
      if (!order) return ApiResponse.error(res, 'Order not found', 404);

      if (req.user!.role !== 'ADMIN' && order.sellerId.toString() !== req.user!.id) {
        return ApiResponse.error(res, 'Only the seller or admin can update order status', 403);
      }

      order.status = status;
      await order.save();

      await NotificationService.sendToUser({
        userId: order.buyerId.toString(),
        title: 'Order Status Updated',
        body: `Your spare part order status is now ${status}.`,
        type: 'GENERAL',
        data: { orderId: order._id.toString(), status },
      });

      return ApiResponse.success(res, 'Order status updated', order);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }
}
