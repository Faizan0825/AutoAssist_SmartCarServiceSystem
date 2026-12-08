import mongoose from 'mongoose';
import {
  ServiceBookingModel,
  ServiceStatus,
  ServiceType,
} from '../models/serviceBooking.model.js';

export const WORKSHOP_BAY_CAPACITY = 4;
const SLOT_WINDOW_MS = 60 * 60 * 1000; // 1-hour slot window

export class ServiceService {
  static async listUserBookings(userId: string) {
    return ServiceBookingModel.find({ userId: new mongoose.Types.ObjectId(userId) })
      .populate('vehicleId')
      .sort({ scheduledDate: -1 });
  }

  static async listAllBookings() {
    return ServiceBookingModel.find()
      .populate('userId', 'name email phone')
      .populate('vehicleId')
      .populate('mechanicId', 'name email')
      .sort({ scheduledDate: -1 });
  }

  static async getBayAvailability(date: Date) {
    const start = new Date(date.getTime() - SLOT_WINDOW_MS + 1);
    const end = new Date(date.getTime() + SLOT_WINDOW_MS - 1);

    const overlapping = await ServiceBookingModel.find({
      status: { $in: ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'AWAITING_PARTS'] },
      scheduledDate: { $gte: start, $lte: end },
    }).select('bayNumber scheduledDate');

    const usedBays = new Set(overlapping.map((b) => b.bayNumber).filter(Boolean));
    const availableBays = [1, 2, 3, 4].filter((b) => !usedBays.has(b));
    return {
      capacity: WORKSHOP_BAY_CAPACITY,
      bookedCount: overlapping.length,
      availableCount: Math.max(0, WORKSHOP_BAY_CAPACITY - overlapping.length),
      availableBays,
    };
  }

  static async createBooking(data: {
    userId: string;
    vehicleId: string;
    serviceType: ServiceType;
    scheduledDate: Date;
    notes?: string;
  }) {
    const targetDate = new Date(data.scheduledDate);
    if (isNaN(targetDate.getTime())) {
      throw new Error('Invalid scheduledDate');
    }

    const availability = await ServiceService.getBayAvailability(targetDate);
    if (availability.bookedCount >= WORKSHOP_BAY_CAPACITY) {
      throw new Error(
        `No workshop bays available for this time slot (all ${WORKSHOP_BAY_CAPACITY} bays are booked). Please choose another time.`
      );
    }

    const assignedBay = availability.availableBays[0] || (availability.bookedCount % WORKSHOP_BAY_CAPACITY) + 1;

    const booking = await ServiceBookingModel.create({
      userId: new mongoose.Types.ObjectId(data.userId),
      vehicleId: new mongoose.Types.ObjectId(data.vehicleId),
      serviceType: data.serviceType,
      status: 'PENDING',
      scheduledDate: targetDate,
      notes: data.notes,
      estimatedCost: 150,
      currentStage: `Appointment Confirmed (Bay ${assignedBay})`,
      bayNumber: assignedBay,
    });

    return booking;
  }

  static async updateStatus(
    bookingId: string,
    status: ServiceStatus,
    currentStage?: string,
    mechanicId?: string
  ) {
    const updateData: any = { status };
    if (currentStage) updateData.currentStage = currentStage;
    if (mechanicId) updateData.mechanicId = new mongoose.Types.ObjectId(mechanicId);

    const updated = await ServiceBookingModel.findByIdAndUpdate(bookingId, updateData, {
      new: true,
    });

    if (!updated) {
      throw new Error('Booking not found');
    }
    return updated;
  }

  static async getBookingById(id: string, userId: string, role: string) {
    const booking = await ServiceBookingModel.findById(id)
      .populate('userId', 'name email phone')
      .populate('vehicleId')
      .populate('mechanicId', 'name email phone');

    if (!booking) {
      throw new Error('Booking not found');
    }

    const ownerId = (booking.userId as any)?._id?.toString() || booking.userId.toString();
    if (role === 'CUSTOMER' && ownerId !== userId) {
      throw new Error('Access denied');
    }
    return booking;
  }

  static async cancelBooking(id: string, userId: string, role: string) {
    const booking = await ServiceBookingModel.findById(id);
    if (!booking) {
      throw new Error('Booking not found');
    }

    if (role !== 'ADMIN' && booking.userId.toString() !== userId) {
      throw new Error('Access denied');
    }

    if (!['PENDING', 'CONFIRMED'].includes(booking.status)) {
      throw new Error(`Cannot cancel a booking with status: ${booking.status}`);
    }

    booking.status = 'CANCELLED';
    booking.currentStage = 'Cancelled by user';
    await booking.save();
    return booking;
  }
}
