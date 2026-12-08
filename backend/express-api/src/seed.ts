import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { logger } from './utils/logger.js';
import { UserModel } from './models/user.model.js';
import { VehicleModel } from './models/vehicle.model.js';
import { ServiceBookingModel } from './models/serviceBooking.model.js';
import { DiagnosisRuleModel } from './models/diagnosisRule.model.js';

async function seed() {
  logger.info('🌱 Seeding MongoDB Atlas database...');
  await connectDatabase();

  // Clear existing collections for a clean baseline
  await UserModel.deleteMany({});
  await VehicleModel.deleteMany({});
  await ServiceBookingModel.deleteMany({});
  await DiagnosisRuleModel.deleteMany({});
  logger.info('Cleared existing collections.');

  // 1. Create Users
  const adminPasswordHash = await bcrypt.hash('admin123', 10);
  const customerPasswordHash = await bcrypt.hash('customer123', 10);
  const mechanicPasswordHash = await bcrypt.hash('mechanic123', 10);
  const mechanic2PasswordHash = await bcrypt.hash('mechanic456', 10);

  const admin = await UserModel.create({
    name: 'Admin Manager (Lahore HQ)',
    email: 'admin@autoassist.com',
    passwordHash: adminPasswordHash,
    phone: '+92-300-8459921',
    role: 'ADMIN',
    isApproved: true,
  });

  const mechanic = await UserModel.create({
    name: 'Ustad Tariq Mahmood',
    email: 'mechanic@autoassist.com',
    passwordHash: mechanicPasswordHash,
    phone: '+92-321-8451120',
    role: 'MECHANIC',
    isApproved: true,
    isAvailable: true,
    avgRating: 4.8,
    totalReviews: 42,
    specializations: ['Engine Repair', 'Brake Service', 'Oil Change'],
    bio: 'Certified EFI & Japanese vehicle specialist with 12 years experience in Lahore.',
    address: 'Plot 14-B, Gulberg III, Lahore',
    location: { type: 'Point', coordinates: [74.3487, 31.5102] },
  });

  const mechanic2 = await UserModel.create({
    name: 'Sanaullah Khan',
    email: 'mechanic2@autoassist.com',
    passwordHash: mechanic2PasswordHash,
    phone: '+92-333-5129944',
    role: 'MECHANIC',
    isApproved: true,
    isAvailable: true,
    avgRating: 4.9,
    totalReviews: 58,
    specializations: ['Electrical', 'AC Service', 'Diagnostics'],
    bio: 'Hybrid & AC diagnostics specialist serving DHA & Clifton, Karachi.',
    address: 'Main Khayaban-e-Ittehad, DHA Phase 6, Karachi',
    location: { type: 'Point', coordinates: [67.0651, 24.7937] },
  });

  const customer = await UserModel.create({
    name: 'Hamza Raza',
    email: 'customer@autoassist.com',
    passwordHash: customerPasswordHash,
    phone: '+92-300-4128890',
    role: 'CUSTOMER',
    address: 'Johar Town Block H-2, Lahore',
  });

  logger.info(`✅ Created 4 Users (Admin, 2 Mechanics, Customer)`);

  // 2. Create Vehicles for Customer
  const vehicle1 = await VehicleModel.create({
    userId: customer._id,
    make: 'Toyota',
    model: 'Corolla Altis 1.6',
    year: 2023,
    licensePlate: 'LEA-2345',
    vin: '4T3BWRFV0PU129845',
    mileage: 24500,
    fuelType: 'PETROL',
  });

  const vehicle2 = await VehicleModel.create({
    userId: customer._id,
    make: 'Suzuki',
    model: 'Alto VXR',
    year: 2021,
    licensePlate: 'RIK-8812',
    vin: '2HGFC2F60MH543210',
    mileage: 42100,
    fuelType: 'PETROL',
  });

  logger.info(`✅ Created 2 Vehicles for Customer`);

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
    scheduledDate: new Date(Date.now() + 86400000),
    notes: 'Squeaking noise reported during moderate braking.',
    estimatedCost: 140,
    currentStage: 'Appointment Confirmed',
  });

  logger.info(`✅ Created 2 Service Bookings`);

  // 4. Seed Diagnosis Rules
  const diagnosisRules = [
    {
      symptomTags: ["engine won't start", "no crank", "won't turn over", "car won't start"],
      question: "Does the engine crank but fail to start, or is there no crank at all?",
      possibleCauses: [
        "Dead or discharged battery",
        "Faulty starter motor or solenoid",
        "Fuel delivery problem (empty tank, bad fuel pump, clogged filter)",
        "Ignition system failure (bad spark plugs, ignition coil, or switch)"
      ],
      severity: "HIGH",
      recommendedAction: "Do not force-start the engine. Check battery voltage first. Have the vehicle inspected by a certified mechanic before attempting further starts.",
      serviceCategory: "ENGINE_DIAGNOSTIC",
      isActive: true,
      createdBy: admin._id,
    },
    {
      symptomTags: ["brakes squeaking", "squealing brakes", "brake noise", "grinding brakes", "brakes squeal"],
      question: "Do you hear squealing or grinding when you apply the brakes?",
      possibleCauses: [
        "Worn brake pads (wear indicator contacting rotor)",
        "Glazed or warped brake rotors",
        "Loose or missing brake hardware",
        "Debris caught between pad and rotor"
      ],
      severity: "HIGH",
      recommendedAction: "Avoid hard braking until inspected. Worn pads can damage rotors significantly, increasing repair costs. Schedule brake inspection as soon as possible.",
      serviceCategory: "BRAKE_SERVICE",
      isActive: true,
      createdBy: admin._id,
    },
    {
      symptomTags: ["overheating", "temperature warning", "steam from hood", "engine hot", "coolant warning"],
      question: "Is the temperature gauge in the red zone or is steam coming from the engine bay?",
      possibleCauses: [
        "Low coolant level or coolant leak",
        "Faulty thermostat stuck closed",
        "Failed water pump",
        "Blocked radiator or cooling fan failure",
        "Head gasket failure (severe)"
      ],
      severity: "CRITICAL",
      recommendedAction: "STOP DRIVING IMMEDIATELY. Turn off the engine and allow it to cool for at least 30 minutes. Do not open the radiator cap while hot. Continuing to drive an overheating engine can cause catastrophic engine damage. Call for towing assistance.",
      serviceCategory: "ENGINE_DIAGNOSTIC",
      isActive: true,
      createdBy: admin._id,
    },
    {
      symptomTags: ["battery draining", "dead battery", "battery dies", "won't start battery", "battery weak"],
      question: "Does the battery frequently die or lose charge quickly?",
      possibleCauses: [
        "Battery reaching end of service life (3-5 years typical)",
        "Alternator not charging the battery properly",
        "Parasitic electrical drain when vehicle is off",
        "Loose or corroded battery terminals"
      ],
      severity: "MEDIUM",
      recommendedAction: "Have the battery and charging system tested. A load test can confirm battery health. If the alternator is faulty, the battery will not charge while driving.",
      serviceCategory: "BATTERY_REPLACEMENT",
      isActive: true,
      createdBy: admin._id,
    },
    {
      symptomTags: ["ac not cooling", "no cold air", "ac warm", "air conditioning not working", "ac blowing hot"],
      question: "Is the air conditioner running but blowing warm air?",
      possibleCauses: [
        "Low refrigerant due to a leak in the AC system",
        "Faulty compressor or compressor clutch",
        "Blocked or dirty condenser",
        "Faulty expansion valve or orifice tube"
      ],
      severity: "LOW",
      recommendedAction: "Schedule an AC system inspection. A refrigerant recharge may be needed, but if there is a leak, it must be found and repaired first. Adding refrigerant to a leaking system is a temporary measure only.",
      serviceCategory: "AC_SERVICE",
      isActive: true,
      createdBy: admin._id,
    },
    {
      symptomTags: ["check engine light", "engine warning light", "cel on", "engine warning", "malfunction indicator"],
      question: "Is the check engine light (malfunction indicator lamp) illuminated?",
      possibleCauses: [
        "Loose or faulty gas cap (evaporative emission leak)",
        "Oxygen sensor failure",
        "Catalytic converter degradation",
        "Mass airflow sensor or throttle body issue",
        "Spark plug or ignition coil failure"
      ],
      severity: "HIGH",
      recommendedAction: "Have the vehicle scanned for diagnostic trouble codes (DTCs) immediately. If the light is flashing/blinking, reduce speed and avoid heavy acceleration — a flashing CEL indicates an active misfire that can damage the catalytic converter.",
      serviceCategory: "ENGINE_DIAGNOSTIC",
      isActive: true,
      createdBy: admin._id,
    },
    {
      symptomTags: ["rough idle", "misfiring", "engine shaking", "engine stuttering", "rough running"],
      question: "Does the engine shake, stutter, or run unevenly at idle or while driving?",
      possibleCauses: [
        "Worn or fouled spark plugs",
        "Faulty ignition coil(s)",
        "Dirty or failing fuel injectors",
        "Vacuum leak affecting air/fuel mixture",
        "Low compression in one or more cylinders"
      ],
      severity: "MEDIUM",
      recommendedAction: "Schedule a full tune-up and engine diagnostic. Misfires can damage the catalytic converter over time. Avoid high-speed driving until the cause is identified.",
      serviceCategory: "ENGINE_DIAGNOSTIC",
      isActive: true,
      createdBy: admin._id,
    },
    {
      symptomTags: ["oil leak", "oil spot", "burning oil smell", "oil on driveway", "low oil warning"],
      question: "Do you see oil spots under the car or smell burning oil?",
      possibleCauses: [
        "Worn valve cover gasket",
        "Oil pan gasket or drain plug seal failure",
        "Crankshaft or camshaft seal leak",
        "Loose or over-tightened oil filter",
        "Cracked engine block or head (rare, severe)"
      ],
      severity: "HIGH",
      recommendedAction: "Check oil level immediately using the dipstick. Do not drive with low oil — engine damage can occur within minutes. Have the source of the leak identified and repaired promptly.",
      serviceCategory: "ROUTINE_MAINTENANCE",
      isActive: true,
      createdBy: admin._id,
    },
    {
      symptomTags: ["steering pulling", "car drifts", "uneven tire wear", "vehicle pulls left", "vehicle pulls right"],
      question: "Does the car pull to one side while driving on a straight, level road?",
      possibleCauses: [
        "Wheels out of alignment",
        "Uneven tire pressure between left and right",
        "Uneven tire wear or mismatched tires",
        "Brake caliper dragging on one side",
        "Worn or damaged suspension components"
      ],
      severity: "MEDIUM",
      recommendedAction: "Check and equalize tire pressures first. If the problem persists, schedule a 4-wheel alignment check. Driving with misaligned wheels causes rapid tire wear and can affect handling safety.",
      serviceCategory: "WHEEL_ALIGNMENT",
      isActive: true,
      createdBy: admin._id,
    },
    {
      symptomTags: ["vibration", "shaking at speed", "wobble", "steering wheel shakes", "car shakes highway"],
      question: "Do you feel vibration or shaking, especially at highway speeds?",
      possibleCauses: [
        "Wheel imbalance (needs wheel balancing)",
        "Bent wheel rim",
        "Loose or worn wheel hub bearings",
        "Damaged or separated tire tread",
        "Worn CV axle or driveshaft"
      ],
      severity: "MEDIUM",
      recommendedAction: "Have wheels balanced and tires inspected first. High-speed vibration affects vehicle control and can be a safety hazard. If vibration is severe, reduce speed and schedule inspection immediately.",
      serviceCategory: "WHEEL_ALIGNMENT",
      isActive: true,
      createdBy: admin._id,
    },
  ];

  await DiagnosisRuleModel.insertMany(diagnosisRules);
  logger.info(`✅ Created ${diagnosisRules.length} Diagnosis Rules`);

  logger.info('🎉 Seeding completed successfully!');
  logger.info('');
  logger.info('📋 Demo Accounts:');
  logger.info('  Admin:     admin@autoassist.com / admin123');
  logger.info('  Customer:  customer@autoassist.com / customer123');
  logger.info('  Mechanic:  mechanic@autoassist.com / mechanic123');
  logger.info('  Mechanic2: mechanic2@autoassist.com / mechanic456');

  await disconnectDatabase();
  process.exit(0);
}

seed().catch((err) => {
  logger.error('❌ Seeding failed:', err);
  process.exit(1);
});
