import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { BidModel } from '../models/bid.model.js';
import { nextNumber } from '../models/counter.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { RepairHistoryModel } from '../models/repairHistory.model.js';
import { ReviewModel } from '../models/review.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { IUser, UserModel } from '../models/user.model.js';
import { VehicleModel } from '../models/vehicle.model.js';

const DAY = 86_400_000;

/** Demo prices only: total of labour and parts in rupees, lowest and highest. Not market research. */
export const DEMO_PRICE_BANDS: Record<string, [number, number, string[]]> = {
  BRAKE_SERVICE: [4000, 9500, ['Front brake pads replaced', 'Brake discs skimmed', 'Brake fluid changed']],
  BATTERY_REPLACEMENT: [9000, 19000, ['New battery fitted', 'Battery terminals and new battery']],
  ROUTINE_MAINTENANCE: [4500, 8500, ['Oil and filter changed', 'Oil, air and oil filter service']],
  AC_SERVICE: [3500, 9000, ['AC gas refilled', 'AC gas and leak fixed', 'Cabin filter and AC service']],
  ENGINE_DIAGNOSTIC: [3000, 12000, ['Ignition coil replaced', 'Spark plugs replaced', 'Engine mounting replaced']],
  WHEEL_ALIGNMENT: [1500, 4000, ['Wheel alignment and balancing', 'Puncture and balancing']],
  ELECTRICAL: [2000, 7500, ['Self starter repaired', 'Wiring fault fixed', 'Headlight relay replaced']],
  TRANSMISSION: [15000, 45000, ['Clutch plate replaced', 'Gear oil and linkage repaired']],
  DIAGNOSTICS: [1500, 4000, ['Computer scan and report', 'Check engine light diagnosed']],
  TOWING: [3000, 8000, ['Car towed to the workshop']],
};

/** Real neighbourhoods of Lahore with their positions [longitude, latitude]. */
export const LAHORE_AREAS: [string, number, number][] = [
  ['Johar Town', 74.2728, 31.4697], ['Gulberg III', 74.3487, 31.5102], ['Model Town', 74.325, 31.4826],
  ['DHA Phase 5', 74.4087, 31.4625], ['Bahria Town', 74.182, 31.3685], ['Faisal Town', 74.303, 31.4762],
  ['Wapda Town', 74.2687, 31.4319], ['Iqbal Town', 74.29, 31.5167], ['Cantt', 74.3958, 31.5204],
  ['Township', 74.305, 31.45], ['Garden Town', 74.3247, 31.5011], ['Shadman', 74.336, 31.539],
];

const CUSTOMERS: [string, string, string, number][] = [
  ['Usman Tariq', 'Suzuki', 'Cultus VXL', 2019], ['Fatima Noor', 'Honda', 'City 1.3', 2020],
  ['Ali Hassan', 'Toyota', 'Yaris ATIV', 2022], ['Sara Javed', 'Suzuki', 'Wagon R', 2018],
  ['Bilal Akram', 'Honda', 'Civic Oriel', 2021], ['Hina Malik', 'KIA', 'Picanto', 2022],
  ['Zain Abbas', 'Toyota', 'Corolla GLi', 2017], ['Maryam Iqbal', 'Suzuki', 'Swift', 2023],
  ['Imran Sheikh', 'Hyundai', 'Tucson', 2022], ['Nida Farooq', 'Changan', 'Alsvin', 2023],
];

const MECHANIC_COMMENTS = ['Came on time and explained everything.', 'Fair price, good work.', 'Quick and clean.', 'Very polite.', 'Fixed it the first time.', 'Arrived a bit late.'];
const CUSTOMER_COMMENTS = ['Clear about the problem.', 'Paid at once.', 'Easy to find.', 'Friendly customer.', 'Kept me waiting a little.'];

/** A repeatable random number generator, so the demo looks the same on every start. */
function generator(seed: number) {
  let state = seed;
  const next = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
  return {
    next,
    between: (low: number, high: number) => low + next() * (high - low),
    pick: <T>(list: T[]) => list[Math.floor(next() * list.length)],
  };
}

/**
 * About eight weeks of finished, paid and reviewed repairs by the demo mechanics for ten more customers across Lahore,
 * so prices, ratings, charts and reminders have something to show.
 */
export async function seedDemoHistory(mechanics: IUser[], jobs = 160) {
  const random = generator(20261215);
  const passwordHash = await bcrypt.hash('customer789', 10);
  const customers = [];
  for (const [index, [name, make, model, year]] of CUSTOMERS.entries()) {
    const [area, lng, lat] = LAHORE_AREAS[index % LAHORE_AREAS.length];
    const user = await UserModel.create({
      name, email: `demo${index + 1}@autoassist.com`, phone: `+92300${String(1000001 + index).padStart(7, '0')}`,
      passwordHash, emailVerified: true, phoneVerified: true, acceptedTermsAt: new Date(), address: `${area}, Lahore`,
    });
    const car = await VehicleModel.create({
      userId: user._id, make, model, year, licensePlate: `LE${String.fromCharCode(65 + index)}-${1200 + index * 37}`,
      mileage: Math.round(random.between(15000, 90000)), fuelType: 'PETROL', isDefault: true,
    });
    customers.push({ user, car, area, position: [lng + random.between(-0.01, 0.01), lat + random.between(-0.01, 0.01)] });
  }

  const categories = Object.keys(DEMO_PRICE_BANDS);
  const requests = [], bids = [], payments = [], histories = [], reviews = [];
  for (let index = 0; index < jobs; index++) {
    const customer = random.pick(customers);
    const mechanic = random.pick(mechanics);
    // Common repairs come up more often than gearbox work
    const category = random.next() < 0.6 ? random.pick(categories.slice(0, 5)) : random.pick(categories);
    const [low, high, descriptions] = DEMO_PRICE_BANDS[category];
    const total = Math.round(random.between(low, high) / 100) * 100;
    const partsCost = Math.round((total * random.between(0.3, 0.7)) / 100) * 100;
    const laborCost = total - partsCost;
    const at = new Date(Date.now() - random.between(2, 56) * DAY);
    const commission = Math.round(total * 0.1);
    const rating = random.next() < 0.75 ? 5 : random.next() < 0.8 ? 4 : 3;
    const requestId = new mongoose.Types.ObjectId();
    const bidId = new mongoose.Types.ObjectId();
    const description = random.pick(descriptions);
    requests.push({
      _id: requestId, customerId: customer.user._id, vehicleId: customer.car._id, requestNumber: await nextNumber('AA'),
      serviceCategory: category, carModelName: `${customer.car.year} ${customer.car.make} ${customer.car.model}`,
      description, address: customer.user.address, area: 'Lahore', location: { type: 'Point', coordinates: customer.position },
      status: 'CLOSED', offeredBudget: total, assignedMechanicId: mechanic._id, acceptedBidId: bidId,
      originalPrice: total, agreedPrice: total, estimatedCost: total, finalCost: total, commissionPercent: 10, serviceFee: 0,
      bookedAt: at, completedAt: at, createdAt: at, statusHistory: [{ status: 'CLOSED', at }],
      customerFeedback: { rating: random.next() < 0.8 ? 5 : 4, comment: random.pick(CUSTOMER_COMMENTS) },
    });
    bids.push({
      _id: bidId, requestId, mechanicId: mechanic._id, laborCost, partsCost, totalCost: total,
      estimatedArrivalMinutes: Math.round(random.between(10, 45)), status: 'ACCEPTED', createdAt: at,
      negotiation: [{ by: 'MECHANIC', action: 'OFFER', amount: total, at }],
    });
    payments.push({
      invoiceNumber: await nextNumber('INV'), requestId, customerId: customer.user._id, mechanicId: mechanic._id,
      originalPrice: total, laborCost, partsCost, inspectionFee: 0, additionalCost: 0, serviceFee: 0, total,
      commissionPercent: 10, commission, mechanicNet: total - commission, method: 'CASH', status: 'PAID',
      customerMarkedPaidAt: at, paidAt: at, createdAt: at,
    });
    histories.push({
      requestId, customerId: customer.user._id, vehicleId: customer.car._id, mechanicId: mechanic._id,
      serviceCategory: category, description, laborCost, totalCost: total, serviceDate: at,
      partsUsed: [{ name: 'Parts', cost: partsCost }],
    });
    reviews.push({ requestId, customerId: customer.user._id, mechanicId: mechanic._id, rating, comment: random.pick(MECHANIC_COMMENTS), createdAt: at });
  }
  await ServiceRequestModel.insertMany(requests);
  await BidModel.insertMany(bids);
  await PaymentModel.insertMany(payments);
  await RepairHistoryModel.insertMany(histories);
  await ReviewModel.insertMany(reviews);
}
