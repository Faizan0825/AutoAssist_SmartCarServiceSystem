import bcrypt from 'bcryptjs';
import { BidModel } from '../models/bid.model.js';
import { nextNumber } from '../models/counter.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { RepairHistoryModel } from '../models/repairHistory.model.js';
import { ReviewModel } from '../models/review.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { VehicleModel } from '../models/vehicle.model.js';
import { logger } from '../utils/logger.js';
import { seedDemoHistory } from './devHistory.js';
import { ENV } from './environment.js';

const DAY = 86_400_000;

/** Demo accounts and finished repairs for an empty development database. Never runs in production. */
export async function seedDemoData(): Promise<boolean> {
  if (ENV.NODE_ENV === 'production') throw new Error('Demo data is for development only');
  if (await UserModel.exists({})) return false;

  const person = async (password: string, data: Record<string, unknown>) =>
    UserModel.create({
      passwordHash: await bcrypt.hash(password, 10),
      emailVerified: true,
      phoneVerified: true,
      acceptedTermsAt: new Date(),
      ...data,
    });
  const mechanicDefaults = {
    role: 'MECHANIC', isApproved: true, isAvailable: true, verificationStatus: 'VERIFIED', serviceRadiusKm: 40,
  };

  const admin = await person('admin123', {
    name: 'Demo Admin', email: 'admin@autoassist.com', phone: '+923008459921', role: 'ADMIN', adminRole: 'SUPER_ADMIN',
  });
  const hamza = await person('customer123', {
    name: 'Hamza Raza', email: 'customer@autoassist.com', phone: '+923004128890',
    address: 'House 12, Johar Town Block H-2, Lahore',
  });
  const ayesha = await person('customer456', {
    name: 'Ayesha Siddiqui', email: 'customer2@autoassist.com', phone: '+923214455667', address: 'Model Town, Lahore',
  });
  const tariq = await person('mechanic123', {
    ...mechanicDefaults, name: 'Tariq Mahmood', email: 'mechanic@autoassist.com', phone: '+923218451120',
    experienceYears: 12, workshopName: 'Tariq EFI & Auto Care', address: 'Plot 14-B, Gulberg III, Lahore',
    specializations: ['Engine Repair', 'Brake Service', 'Oil Change'],
    bio: 'EFI and Japanese cars.', location: { type: 'Point', coordinates: [74.3487, 31.5102] },
  });
  const sana = await person('mechanic456', {
    ...mechanicDefaults, name: 'Sanaullah Khan', email: 'mechanic2@autoassist.com', phone: '+923335129944',
    experienceYears: 9, workshopName: 'DHA Auto Diagnostics', address: 'Model Town Link Road, Lahore',
    specializations: ['Electrical', 'AC Service', 'Diagnostics', 'Brake Service'],
    bio: 'Hybrid cars, AC and computer diagnostics.', location: { type: 'Point', coordinates: [74.325, 31.482] },
  });
  const bilal = await person('mechanic789', {
    ...mechanicDefaults, name: 'Bilal Ahmed', email: 'mechanic3@autoassist.com', phone: '+923451122334',
    experienceYears: 5, workMode: 'MOBILE', address: 'Faisal Town, Lahore',
    specializations: ['Battery', 'Tyres', 'Brake Service'],
    bio: 'Comes to you, also at night.', location: { type: 'Point', coordinates: [74.303, 31.476] },
  });

  const corolla = await VehicleModel.create({
    userId: hamza._id, make: 'Toyota', model: 'Corolla Altis 1.6', year: 2023, licensePlate: 'LEA-2345',
    mileage: 24500, fuelType: 'PETROL', transmission: 'AUTOMATIC', isDefault: true,
  });
  const alto = await VehicleModel.create({
    userId: ayesha._id, make: 'Suzuki', model: 'Alto VXR', year: 2021, licensePlate: 'RIK-8812',
    mileage: 42100, fuelType: 'PETROL', transmission: 'MANUAL', isDefault: true,
  });

  // Finished repairs of the last weeks, with the offer, invoice and review that belong to them
  const mechanics = [tariq, sana, bilal];
  const work: [string, string, number, number, number, string][] = [
    ['BRAKE_SERVICE', 'Front brake pads replaced', 2500, 6700, 5, 'Came on time and explained everything.'],
    ['BRAKE_SERVICE', 'Rear brake shoes replaced', 2200, 6600, 5, 'Good price.'],
    ['BATTERY_REPLACEMENT', 'New battery fitted', 800, 14500, 4, 'Quick work.'],
    ['ROUTINE_MAINTENANCE', 'Oil and filter changed', 1200, 5800, 5, 'Very clean work.'],
    ['BRAKE_SERVICE', 'Brake caliper serviced', 3000, 7500, 4, 'Brakes feel new.'],
    ['AC_SERVICE', 'AC gas refilled and leak fixed', 2500, 4500, 5, 'Cools well again.'],
    ['ENGINE_DIAGNOSTIC', 'Ignition coil replaced', 2000, 8200, 4, 'Found the fault quickly.'],
    ['WHEEL_ALIGNMENT', 'Wheel alignment and balancing', 2600, 0, 5, 'Drives straight now.'],
    ['BATTERY_REPLACEMENT', 'Alternator belt replaced', 1500, 2800, 3, 'Arrived a bit late.'],
  ];
  for (const [index, [category, description, laborCost, partsCost, rating, comment]] of work.entries()) {
    const mechanic = mechanics[index % 3];
    const [customer, car] = index % 2 ? [ayesha, alto] : [hamza, corolla];
    const at = new Date(Date.now() - (index * 3 + 1) * DAY);
    const total = laborCost + partsCost;
    const commission = Math.round(total * 0.1);
    const request = await ServiceRequestModel.create({
      customerId: customer._id, vehicleId: car._id, requestNumber: await nextNumber('AA'), serviceCategory: category,
      carModelName: `${car.year} ${car.make} ${car.model}`, description, address: customer.address, area: 'Lahore',
      location: { type: 'Point', coordinates: [74.2728, 31.4697] }, status: 'CLOSED', offeredBudget: total,
      assignedMechanicId: mechanic._id, originalPrice: total, agreedPrice: total, estimatedCost: total, finalCost: total,
      commissionPercent: 10, serviceFee: 0, bookedAt: at, completedAt: at, createdAt: at,
      statusHistory: [{ status: 'CLOSED', at }],
      customerFeedback: { rating: 5, comment: 'Clear about the problem and paid at once.' },
    });
    const bid = await BidModel.create({
      requestId: request._id, mechanicId: mechanic._id, laborCost, partsCost, totalCost: total,
      estimatedArrivalMinutes: 25, status: 'ACCEPTED', createdAt: at,
      negotiation: [{ by: 'MECHANIC', action: 'OFFER', amount: total, at }],
    });
    await ServiceRequestModel.updateOne({ _id: request._id }, { acceptedBidId: bid._id });
    await PaymentModel.create({
      invoiceNumber: await nextNumber('INV'), requestId: request._id, customerId: customer._id, mechanicId: mechanic._id,
      originalPrice: total, laborCost, partsCost, inspectionFee: 0, additionalCost: 0, serviceFee: 0, total,
      commissionPercent: 10, commission, mechanicNet: total - commission, method: 'CASH', status: 'PAID',
      customerMarkedPaidAt: at, paidAt: at, createdAt: at,
    });
    await RepairHistoryModel.create({
      requestId: request._id, customerId: customer._id, vehicleId: car._id, mechanicId: mechanic._id,
      serviceCategory: category, description, laborCost, totalCost: total, serviceDate: at,
      partsUsed: partsCost ? [{ name: 'Parts', cost: partsCost }] : [],
    });
    await ReviewModel.create({
      requestId: request._id, customerId: customer._id, mechanicId: mechanic._id, rating, comment, createdAt: at,
    });
  }
  await seedDemoHistory(mechanics);
  for (const mechanic of mechanics) {
    const reviews = await ReviewModel.find({ mechanicId: mechanic._id }).lean();
    await UserModel.updateOne(
      { _id: mechanic._id },
      {
        completedJobs: reviews.length,
        totalReviews: reviews.length,
        avgRating: Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10,
      }
    );
  }

  logger.info('[Demo data] Customers: customer@autoassist.com / customer123, customer2@autoassist.com / customer456');
  logger.info('[Demo data] Mechanics: mechanic@… / mechanic123, mechanic2@… / mechanic456, mechanic3@… / mechanic789');
  logger.info('[Demo data] Admin: admin@autoassist.com / admin123');
  logger.info('[Demo data] 10 more customers demo1@… to demo10@autoassist.com / customer789, with 8 weeks of paid repairs');
  return true;
}
