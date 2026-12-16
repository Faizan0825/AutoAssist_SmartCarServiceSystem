import mongoose from 'mongoose';
import { DEFAULT_AREAS, DEFAULT_CATEGORIES } from '../config/defaultCatalog.js';
import { BidModel } from '../models/bid.model.js';
import { reserveNumbers } from '../models/counter.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { RepairHistoryModel } from '../models/repairHistory.model.js';
import { ReviewModel } from '../models/review.model.js';
import { ServiceCategoryModel } from '../models/serviceCategory.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { VehicleModel } from '../models/vehicle.model.js';
import { reloadCategoryNames } from '../services/catalog.service.js';
import { WorkshopJob } from './workshopRecords.js';

/**
 * Accounts made from the workshop sheet use this mail domain. It can never receive mail (.invalid is reserved),
 * and it is how a second import finds and replaces the first one.
 */
export const IMPORT_DOMAIN = 'import.autoassist.invalid';
const IMPORTED = new RegExp(`@${IMPORT_DOMAIN.replace(/\./g, '\\.')}$`);

/** The sheet gives no addresses; the parts markets it names (McLeod Road, Bilal Ganj) are in Lahore. */
const LAHORE = DEFAULT_AREAS.find((area) => area.city === 'Lahore')!.center;

export interface ImportSummary {
  customers: number;
  cars: number;
  mechanics: number;
  paidJobs: number;
  historyOnly: number;
  reviews: number;
  unfinishedSkipped: number;
  noPriceSkipped: number;
  removedEarlierImport: number;
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Deletes everything an earlier import made. Returns the number of accounts removed. */
export async function removeWorkshopImport(): Promise<number> {
  const users = await UserModel.find({ email: IMPORTED }).select('_id').lean();
  if (!users.length) return 0;
  const ids = users.map((user) => user._id);
  const requests = await ServiceRequestModel.find({ customerId: { $in: ids } }).select('_id').lean();
  await BidModel.deleteMany({ requestId: { $in: requests.map((request) => request._id) } });
  await PaymentModel.deleteMany({ customerId: { $in: ids } });
  await ReviewModel.deleteMany({ customerId: { $in: ids } });
  await RepairHistoryModel.deleteMany({ customerId: { $in: ids } });
  await ServiceRequestModel.deleteMany({ customerId: { $in: ids } });
  await VehicleModel.deleteMany({ userId: { $in: ids } });
  await UserModel.deleteMany({ _id: { $in: ids } });
  return users.length;
}

/** Adds the categories the sheet needs to a database that was set up before they existed. */
async function ensureCategories(keys: string[]) {
  for (const key of new Set(keys)) {
    const category = DEFAULT_CATEGORIES.find((entry) => entry.key === key);
    if (category && !(await ServiceCategoryModel.exists({ key }))) await ServiceCategoryModel.create(category);
  }
  await reloadCategoryNames();
}

const mostCommon = (values: (string | null)[]) => {
  const counts = new Map<string, number>();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};

/**
 * Saves the cleaned workshop jobs, replacing an earlier import. Finished jobs with a price become closed requests with
 * the offer, invoice and review that belong to them, so price guides, ratings and charts include them. Finished jobs
 * whose mechanic was not written down only become repair history, because an invoice needs a mechanic. Unfinished
 * jobs are left out: they are months old and would sit in the mechanics' lists as work that is still going on.
 */
export async function loadWorkshopJobs(jobs: WorkshopJob[]): Promise<ImportSummary> {
  const removedEarlierImport = await removeWorkshopImport();
  await ensureCategories(jobs.map((job) => job.category));
  const position = { type: 'Point' as const, coordinates: [...LAHORE] };

  // One account and one car per customer code; the sheet never gives one customer two cars
  const byCustomer = new Map<string, WorkshopJob[]>();
  for (const job of jobs) byCustomer.set(job.customerCode, [...(byCustomer.get(job.customerCode) ?? []), job]);
  const customers = [...byCustomer.entries()].map(([code, visits]) => ({
    _id: new mongoose.Types.ObjectId(),
    name: visits[0].customerName,
    email: `${code.toLowerCase()}@${IMPORT_DOMAIN}`,
    phone: mostCommon(visits.map((visit) => visit.phone)) ?? '',
    role: 'CUSTOMER',
    address: 'Lahore',
    createdAt: new Date(Math.min(...visits.map((visit) => +visit.date))),
  }));
  await UserModel.insertMany(customers.filter((customer) => customer.phone));
  const customerOf = new Map(customers.filter((customer) => customer.phone).map((customer) => [customer.email, customer]));

  const cars = new Map<string, { _id: mongoose.Types.ObjectId; make: string; model: string }>();
  for (const [code, visits] of byCustomer) {
    const owner = customerOf.get(`${code.toLowerCase()}@${IMPORT_DOMAIN}`);
    if (!owner) continue;
    cars.set(code, { _id: new mongoose.Types.ObjectId(), make: visits[0].make, model: visits[0].model });
  }
  await VehicleModel.insertMany(
    [...cars.entries()].map(([code, car]) => ({
      ...car, userId: customerOf.get(`${code.toLowerCase()}@${IMPORT_DOMAIN}`)!._id,
      licensePlate: byCustomer.get(code)![0].plate, mileage: 0, isDefault: true,
    }))
  );

  // The workshop's mechanics. They cannot sign in and are not offered new jobs; they keep their history and ratings.
  const mechanicNames = [...new Set(jobs.map((job) => job.mechanic).filter((name): name is string => !!name))].sort();
  const mechanics = new Map(
    mechanicNames.map((name, index) => {
      const theirJobs = jobs.filter((job) => job.mechanic === name);
      const favourites = [...new Set(theirJobs.map((job) => job.serviceType))]
        .map((type) => [type, theirJobs.filter((job) => job.serviceType === type).length] as const)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([type]) => type);
      return [name, {
        _id: new mongoose.Types.ObjectId(),
        name,
        email: `mechanic-${slug(name)}@${IMPORT_DOMAIN}`,
        // Not a real number: the sheet has none, and +92 000 numbers are never sent a message
        phone: `+9200000000${String(index + 1).padStart(2, '0')}`,
        role: 'MECHANIC',
        isApproved: true,
        isAvailable: false,
        workMode: 'WORKSHOP',
        address: 'Lahore',
        location: position,
        specializations: favourites,
        bio: /shagird/i.test(name) ? 'Apprentice at the workshop. From the workshop’s job records.' : 'From the workshop’s job records.',
      }];
    })
  );
  await UserModel.insertMany([...mechanics.values()]);

  const finished = jobs.filter((job) => job.state === 'Completed' && cars.has(job.customerCode));
  const priced = finished.filter((job) => job.total !== null);
  const withMechanic = priced.filter((job) => job.mechanic);
  const requestNumbers = await reserveNumbers('AA', withMechanic.length);
  const invoiceNumbers = await reserveNumbers('INV', withMechanic.length);

  type Row = Record<string, any>;
  const requests: Row[] = [], bids: Row[] = [], payments: Row[] = [], histories: Row[] = [], reviews: Row[] = [];
  for (const job of priced) {
    const customer = customerOf.get(`${job.customerCode.toLowerCase()}@${IMPORT_DOMAIN}`)!;
    const car = cars.get(job.customerCode)!;
    const mechanic = job.mechanic ? mechanics.get(job.mechanic)! : null;
    const at = job.date;
    const total = job.total!;
    const partsUsed = job.parts.length
      ? [{ name: job.parts.join(', '), cost: job.partsCost }]
      : job.partsCost ? [{ name: 'Parts', cost: job.partsCost }] : [];
    const history = {
      customerId: customer._id, vehicleId: car._id, mechanicId: mechanic?._id, serviceCategory: job.category,
      description: job.complaint, partsUsed, laborCost: job.laborCost, totalCost: total, serviceDate: at,
      notes: [job.notes, job.costSplitKnown ? '' : 'The split between parts and labour was not recorded.'].filter(Boolean).join(' ') || undefined,
      createdAt: at,
    };
    if (!mechanic) {
      histories.push(history);
      continue;
    }
    const number = requests.length;
    const requestId = new mongoose.Types.ObjectId();
    const bidId = new mongoose.Types.ObjectId();
    requests.push({
      _id: requestId, customerId: customer._id, vehicleId: car._id, requestNumber: requestNumbers[number],
      serviceCategory: job.category, carModelName: `${car.make} ${car.model}`, description: job.complaint,
      address: job.place ? `${job.place}, Lahore` : 'Lahore', area: 'Lahore', location: position,
      urgency: job.urgent ? 'URGENT' : 'NORMAL', status: 'CLOSED', offeredBudget: total,
      assignedMechanicId: mechanic._id, acceptedBidId: bidId, originalPrice: total, agreedPrice: total,
      estimatedCost: total, finalCost: total, commissionPercent: 0, serviceFee: 0, notes: job.notes || undefined,
      bookedAt: at, completedAt: at, createdAt: at, statusHistory: [{ status: 'CLOSED', at, note: 'Workshop record' }],
    });
    bids.push({
      _id: bidId, requestId, mechanicId: mechanic._id, laborCost: job.laborCost, partsCost: job.partsCost, totalCost: total,
      estimatedArrivalMinutes: 0, status: 'ACCEPTED', createdAt: at,
      negotiation: [{ by: 'MECHANIC', action: 'OFFER', amount: total, at }],
    });
    // Paid at the workshop before the app existed, so no platform commission
    payments.push({
      invoiceNumber: invoiceNumbers[number], requestId, customerId: customer._id, mechanicId: mechanic._id,
      originalPrice: total, laborCost: job.laborCost, partsCost: job.partsCost, inspectionFee: 0, additionalCost: 0,
      serviceFee: 0, total, commissionPercent: 0, commission: 0, mechanicNet: total, method: job.paymentMethod ?? undefined,
      status: 'PAID', customerMarkedPaidAt: at, paidAt: at, createdAt: at,
    });
    histories.push({ ...history, requestId });
    if (job.rating) reviews.push({ requestId, customerId: customer._id, mechanicId: mechanic._id, rating: job.rating, createdAt: at });
  }
  await ServiceRequestModel.insertMany(requests);
  await BidModel.insertMany(bids);
  await PaymentModel.insertMany(payments);
  await RepairHistoryModel.insertMany(histories);
  await ReviewModel.insertMany(reviews);

  for (const mechanic of mechanics.values()) {
    const ratings = reviews.filter((review) => review.mechanicId.equals(mechanic._id)).map((review) => review.rating);
    await UserModel.updateOne(
      { _id: mechanic._id },
      {
        completedJobs: payments.filter((payment) => payment.mechanicId.equals(mechanic._id)).length,
        totalReviews: ratings.length,
        avgRating: ratings.length ? Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10 : 0,
      }
    );
  }

  return {
    customers: customerOf.size,
    cars: cars.size,
    mechanics: mechanics.size,
    paidJobs: requests.length,
    historyOnly: histories.length - requests.length,
    reviews: reviews.length,
    unfinishedSkipped: jobs.filter((job) => job.state !== 'Completed').length,
    noPriceSkipped: finished.length - priced.length,
    removedEarlierImport,
  };
}
