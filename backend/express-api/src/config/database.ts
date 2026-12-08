import dns from 'node:dns';
import mongoose from 'mongoose';
import { ENV } from './environment.js';
import { logger } from '../utils/logger.js';

// Resolve Node.js c-ares querySrv issue on Windows
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
} catch (e) {
  // Ignore
}

let mongoMemoryServer: any = null;

export async function connectDatabase(): Promise<void> {
  try {
    const mongoUri = ENV.MONGODB_URI;
    const maskedUri = mongoUri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@');
    logger.info(`[MongoDB] Connecting to: ${maskedUri}`);

    mongoose.connection.on('connected', () => {
      logger.info(`[MongoDB] Successfully connected to database: ${mongoose.connection.name}`);
    });
    mongoose.connection.on('error', (err) => {
      logger.error('[MongoDB] Connection error:', err);
    });
    mongoose.connection.on('disconnected', () => {
      logger.warn('[MongoDB] Connection disconnected.');
    });

    await mongoose.connect(mongoUri, {
      autoIndex: true,
      serverSelectionTimeoutMS: 8000,
    });

    logger.info(`[MongoDB] Database connection established successfully.`);
  } catch (atlasError: any) {
    logger.warn(`[MongoDB] Atlas connection failed (${atlasError.message?.slice(0, 60)}). Falling back to in-memory MongoDB...`);

    try {
      // Dynamically import mongodb-memory-server as a dev fallback
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      mongoMemoryServer = await MongoMemoryServer.create({ instance: { dbName: 'autoassist_db' } });
      const memUri = mongoMemoryServer.getUri();
      logger.info(`[MongoDB] In-Memory server started at: ${memUri}`);

      await mongoose.connect(memUri, { autoIndex: true });
      logger.info('[MongoDB] ⚠️  Using IN-MEMORY MongoDB. Data will not persist between restarts.');
      logger.info('[MongoDB] To persist data, whitelist your IP in MongoDB Atlas:');
      logger.info('[MongoDB]   https://cloud.mongodb.com → Network Access → + ADD IP ADDRESS');

      await ensureDevSeedData();
    } catch (memError: any) {
      logger.error('[MongoDB] In-memory fallback also failed:', memError.message);
      throw memError;
    }
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (mongoMemoryServer) {
    await mongoMemoryServer.stop();
    mongoMemoryServer = null;
  }
  logger.info('[MongoDB] Database disconnected cleanly.');
}

async function ensureDevSeedData(): Promise<void> {
  try {
    const bcrypt = (await import('bcryptjs')).default;
    const { UserModel } = await import('../models/user.model.js');
    const { VehicleModel } = await import('../models/vehicle.model.js');
    const { DiagnosisRuleModel } = await import('../models/diagnosisRule.model.js');

    if ((await UserModel.countDocuments()) > 0) return;

    const [adminHash, custHash, mechHash, mech2Hash] = await Promise.all([
      bcrypt.hash('admin123', 10),
      bcrypt.hash('customer123', 10),
      bcrypt.hash('mechanic123', 10),
      bcrypt.hash('mechanic456', 10),
    ]);

    const admin = await UserModel.create({
      name: 'Admin Manager (Lahore HQ)',
      email: 'admin@autoassist.com',
      passwordHash: adminHash,
      phone: '+92-300-8459921',
      role: 'ADMIN',
      isApproved: true,
    });

    const customer = await UserModel.create({
      name: 'Hamza Raza',
      email: 'customer@autoassist.com',
      passwordHash: custHash,
      phone: '+92-300-4128890',
      role: 'CUSTOMER',
      address: 'Johar Town Block H-2, Lahore',
    });

    const mech1 = await UserModel.create({
      name: 'Ustad Tariq Mahmood',
      email: 'mechanic@autoassist.com',
      passwordHash: mechHash,
      phone: '+92-321-8451120',
      role: 'MECHANIC',
      isApproved: true,
      isAvailable: true,
      avgRating: 4.8,
      totalReviews: 42,
      experienceYears: 12,
      completedJobs: 148,
      workshopName: 'Tariq EFI & Auto Care',
      specializations: ['Engine Repair', 'Brake Service', 'Oil Change'],
      address: 'Plot 14-B, Gulberg III, Lahore',
      location: { type: 'Point', coordinates: [74.3487, 31.5102] },
    });

    const mech2 = await UserModel.create({
      name: 'Sanaullah Khan',
      email: 'mechanic2@autoassist.com',
      passwordHash: mech2Hash,
      phone: '+92-333-5129944',
      role: 'MECHANIC',
      isApproved: true,
      isAvailable: true,
      avgRating: 4.9,
      totalReviews: 58,
      experienceYears: 9,
      completedJobs: 112,
      workshopName: 'DHA Auto Diagnostics',
      specializations: ['Electrical', 'AC Service', 'Diagnostics', 'Brake Service'],
      address: 'Model Town Link Road, Lahore',
      location: { type: 'Point', coordinates: [74.3250, 31.4820] },
    });

    const veh1 = await VehicleModel.create({
      userId: customer._id,
      make: 'Toyota',
      model: 'Corolla Altis 1.6',
      year: 2023,
      licensePlate: 'LEA-2345',
      mileage: 24500,
      fuelType: 'PETROL',
    });

    // Seed 3 historical BRAKE_SERVICE repairs for KNN similarity comparison
    const { RepairHistoryModel } = await import('../models/repairHistory.model.js');
    await RepairHistoryModel.insertMany([
      {
        customerId: customer._id,
        vehicleId: veh1._id,
        mechanicId: mech1._id,
        serviceCategory: 'BRAKE_SERVICE',
        description: 'Front ceramic brake pad replacement',
        partsUsed: [{ name: 'OEM Brake Pads', cost: 6700 }],
        laborCost: 2500,
        totalCost: 9200,
        serviceDate: new Date(Date.now() - 86400000 * 30),
      },
      {
        customerId: customer._id,
        vehicleId: veh1._id,
        mechanicId: mech1._id,
        serviceCategory: 'BRAKE_SERVICE',
        description: 'Rear brake shoe & rotor check',
        partsUsed: [{ name: 'Brake Shoes', cost: 6600 }],
        laborCost: 2200,
        totalCost: 8800,
        serviceDate: new Date(Date.now() - 86400000 * 60),
      },
      {
        customerId: customer._id,
        vehicleId: veh1._id,
        mechanicId: mech2._id,
        serviceCategory: 'BRAKE_SERVICE',
        description: 'Brake caliper service & bleed',
        partsUsed: [{ name: 'Caliper Kit & DOT-4 Fluid', cost: 7500 }],
        laborCost: 3000,
        totalCost: 10500,
        serviceDate: new Date(Date.now() - 86400000 * 90),
      },
    ]);

    await DiagnosisRuleModel.insertMany([
      {
        symptomTags: ['brakes squeaking', 'brake noise'],
        question: 'Do you hear squealing when braking?',
        possibleCauses: ['Worn brake pads', 'Glazed brake rotors'],
        severity: 'HIGH',
        recommendedAction: 'Schedule brake inspection promptly.',
        serviceCategory: 'BRAKE_SERVICE',
        isActive: true,
        createdBy: admin._id,
      },
      {
        symptomTags: ['overheating', 'steam from hood'],
        question: 'Is the temperature gauge in the red zone?',
        possibleCauses: ['Low coolant', 'Faulty thermostat', 'Water pump failure'],
        severity: 'CRITICAL',
        recommendedAction: 'Stop driving immediately and allow engine to cool.',
        serviceCategory: 'ENGINE_DIAGNOSTIC',
        isActive: true,
        createdBy: admin._id,
      },
    ]);

    logger.info('[MongoDB] ✅ Auto-seeded demo accounts, vehicle, and diagnosis rules.');
  } catch (err: any) {
    logger.warn(`[MongoDB] Auto-seed skipped: ${err.message}`);
  }
}
