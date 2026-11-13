import mongoose from 'mongoose';
import {
  ServiceBookingModel,
  ServiceStatus,
  ServiceType,
} from '../models/serviceBooking.model.js';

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

  static async createBooking(data: {
    userId: string;
    vehicleId: string;
    serviceType: ServiceType;
    scheduledDate: Date;
    notes?: string;
  }) {
    const booking = await ServiceBookingModel.create({
      userId: new mongoose.Types.ObjectId(data.userId),
      vehicleId: new mongoose.Types.ObjectId(data.vehicleId),
      serviceType: data.serviceType,
      status: 'PENDING',
      scheduledDate: new Date(data.scheduledDate),
      notes: data.notes,
      estimatedCost: 150,
      currentStage: 'Appointment Confirmed',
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
}
