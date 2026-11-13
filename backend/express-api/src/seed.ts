import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { logger } from './utils/logger.js';
import { UserModel } from './models/user.model.js';
import { VehicleModel } from './models/vehicle.model.js';
import { ServiceBookingModel } from './models/serviceBooking.model.js';

async function seed() {
  logger.info('🌱 Seeding MongoDB Atlas database...');
  await connectDatabase();

  // Clear existing collections for a clean baseline
  await UserModel.deleteMany({});
  await VehicleModel.deleteMany({});
  await ServiceBookingModel.deleteMany({});
  logger.info('Cleared existing collections.');

  // 1. Create Users
  const adminPasswordHash = await bcrypt.hash('admin123', 10);
  const customerPasswordHash = await bcrypt.hash('customer123', 10);
  const mechanicPasswordHash = await bcrypt.hash('mechanic123', 10);

  const admin = await UserModel.create({
    name: 'Admin Service Manager',
    email: 'admin@autoassist.com',
    passwordHash: adminPasswordHash,
    phone: '+1-555-0100',
    role: 'ADMIN',
  });

  const mechanic = await UserModel.create({
    name: 'Alex Ramirez (Senior Tech)',
    email: 'mechanic@autoassist.com',
    passwordHash: mechanicPasswordHash,
    phone: '+1-555-0102',
    role: 'MECHANIC',
  });

  const customer = await UserModel.create({
    name: 'John Doe',
    email: 'customer@autoassist.com',
    passwordHash: customerPasswordHash,
    phone: '+1-555-0101',
    role: 'CUSTOMER',
  });

  logger.info(`✅ Created 3 Users (Admin, Mechanic, Customer)`);

  // 2. Create Vehicles for Customer
  const vehicle1 = await VehicleModel.create({
    userId: customer._id,
    make: 'Toyota',
    model: 'RAV4 Hybrid',
    year: 2023,
    licensePlate: 'ABC-4589',
    vin: '4T3BWRFV0PU129845',
    mileage: 24500,
    fuelType: 'HYBRID',
  });

  const vehicle2 = await VehicleModel.create({
    userId: customer._id,
    make: 'Honda',
    model: 'Civic Sedan',
    year: 2020,
    licensePlate: 'KML-8812',
    vin: '2HGFC2F60MH543210',
    mileage: 62100,
    fuelType: 'PETROL',
  });

  logger.info(`✅ Created 2 Vehicles for Customer (${vehicle1.make} & ${vehicle2.make})`);

  // 3. Create Service Bookings
  const booking1 = await ServiceBookingModel.create({
    userId: customer._id,
    vehicleId: vehicle1._id,
    mechanicId: mechanic._id,
    serviceType: 'ROUTINE_MAINTENANCE',
    status: 'IN_PROGRESS',
    scheduledDate: new Date(),
    notes: 'Engine diagnostics, multi-point check, oil & filter change requested.',
    estimatedCost: 180,
    currentStage: 'Multi-point Inspection Completed',
  });

  const booking2 = await ServiceBookingModel.create({
    userId: customer._id,
    vehicleId: vehicle2._id,
    serviceType: 'BRAKE_SERVICE',
    status: 'PENDING',
    scheduledDate: new Date(Date.now() + 86400000), // Tomorrow
    notes: 'Squeaking noise reported during moderate braking.',
    estimatedCost: 140,
    currentStage: 'Appointment Confirmed',
  });

  logger.info(`✅ Created 2 Service Bookings (ID: ${booking1._id}, ${booking2._id})`);

  logger.info('🎉 Seeding completed successfully!');
  await disconnectDatabase();
  process.exit(0);
}

seed().catch((err) => {
  logger.error('❌ Seeding failed:', err);
  process.exit(1);
});
