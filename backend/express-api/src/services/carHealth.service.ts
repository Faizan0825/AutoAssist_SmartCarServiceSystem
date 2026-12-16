import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { IVehicle, VehicleModel } from '../models/vehicle.model.js';
import { logger } from '../utils/logger.js';
import { notify } from './notification.service.js';

/**
 * Regular services for a car in Pakistan, with the repair type that books each. An item is due after the distance
 * or the time, whichever comes first. The values follow common workshop advice for petrol cars in city traffic.
 */
export const MAINTENANCE_PLAN = {
  OIL_CHANGE: { name: 'Oil change', nameUr: 'آئل کی تبدیلی', category: 'ROUTINE_MAINTENANCE', km: 5_000, months: 6, notFor: ['ELECTRIC'] },
  BRAKES: { name: 'Brake check', nameUr: 'بریک چیک', category: 'BRAKE_SERVICE', km: 15_000, months: 12, notFor: [] },
  TYRES: { name: 'Tyre rotation and alignment', nameUr: 'ٹائر اور الائنمنٹ', category: 'WHEEL_ALIGNMENT', km: 10_000, months: 12, notFor: [] },
  AC: { name: 'AC service', nameUr: 'اے سی سروس', category: 'AC_SERVICE', km: null, months: 12, notFor: [] },
  BATTERY: { name: 'Battery check', nameUr: 'بیٹری چیک', category: 'BATTERY_REPLACEMENT', km: null, months: 24, notFor: [] },
  TUNE_UP: { name: 'Engine tune-up', nameUr: 'انجن ٹیون اپ', category: 'ENGINE_DIAGNOSTIC', km: 20_000, months: 12, notFor: ['ELECTRIC'] },
} as const;
export type MaintenanceItem = keyof typeof MAINTENANCE_PLAN;
export const MAINTENANCE_ITEMS = Object.keys(MAINTENANCE_PLAN) as MaintenanceItem[];

export type ItemStatus = 'OK' | 'DUE_SOON' | 'OVERDUE' | 'UNKNOWN';
/** Points an item takes off the health score of 100. */
const PENALTY: Record<ItemStatus, number> = { OK: 0, UNKNOWN: 5, DUE_SOON: 8, OVERDUE: 20 };
/** "Due soon" starts a month or 1000 km before the item is due. */
const SOON_DAYS = 30;
const SOON_KM = 1_000;
const DAY = 86_400_000;

const addMonths = (date: Date, months: number) => {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
};

export interface ItemHealth {
  item: MaintenanceItem;
  name: string;
  nameUr: string;
  category: string;
  status: ItemStatus;
  lastDoneAt: Date | null;
  lastMileage: number | null;
  /** AUTOASSIST: a repair booked here; OWNER: noted by the owner. */
  source: 'AUTOASSIST' | 'OWNER' | null;
  dueAt: Date | null;
  dueMileage: number | null;
}

type Done = { at: Date; mileage?: number; source: 'AUTOASSIST' | 'OWNER' };

/** The last time each item was done: repairs through AutoAssist and services the owner noted. */
async function lastDone(vehicle: Pick<IVehicle, '_id' | 'maintenanceLog'>): Promise<Map<MaintenanceItem, Done>> {
  const repairs = await ServiceRequestModel.aggregate([
    { $match: { vehicleId: vehicle._id, status: { $in: ['COMPLETED', 'CLOSED'] }, completedAt: { $ne: null } } },
    { $group: { _id: '$serviceCategory', at: { $max: '$completedAt' } } },
  ]);
  const last = new Map<MaintenanceItem, Done>();
  const keep = (item: MaintenanceItem, done: Done) => {
    const current = last.get(item);
    if (!current || done.at > current.at) last.set(item, done);
  };
  for (const item of MAINTENANCE_ITEMS) {
    const repair = repairs.find((row) => row._id === MAINTENANCE_PLAN[item].category);
    if (repair) keep(item, { at: repair.at, source: 'AUTOASSIST' });
  }
  for (const entry of vehicle.maintenanceLog || []) {
    if (entry.item in MAINTENANCE_PLAN) keep(entry.item as MaintenanceItem, { at: entry.doneAt, mileage: entry.mileage, source: 'OWNER' });
  }
  return last;
}

/** The health of one car: a score out of 100 and the state of each regular service. */
export async function carHealth(vehicle: Pick<IVehicle, '_id' | 'maintenanceLog' | 'mileage' | 'fuelType'>, now = new Date()) {
  const last = await lastDone(vehicle);
  const items: ItemHealth[] = MAINTENANCE_ITEMS.filter((item) => !(MAINTENANCE_PLAN[item].notFor as readonly string[]).includes(vehicle.fuelType)).map(
    (item) => {
      const plan = MAINTENANCE_PLAN[item];
      const done = last.get(item);
      const base = { item, name: plan.name, nameUr: plan.nameUr, category: plan.category };
      if (!done) return { ...base, status: 'UNKNOWN', lastDoneAt: null, lastMileage: null, source: null, dueAt: null, dueMileage: null };

      const dueAt = addMonths(done.at, plan.months);
      const dueMileage = plan.km && done.mileage != null ? done.mileage + plan.km : null;
      const daysLeft = (dueAt.getTime() - now.getTime()) / DAY;
      const kmLeft = dueMileage != null && vehicle.mileage ? dueMileage - vehicle.mileage : Infinity;
      const status: ItemStatus = daysLeft < 0 || kmLeft < 0 ? 'OVERDUE' : daysLeft <= SOON_DAYS || kmLeft <= SOON_KM ? 'DUE_SOON' : 'OK';
      return { ...base, status, lastDoneAt: done.at, lastMileage: done.mileage ?? null, source: done.source, dueAt, dueMileage };
    }
  );
  const score = Math.max(0, 100 - items.reduce((sum, item) => sum + PENALTY[item.status], 0));
  const order: Record<ItemStatus, number> = { OVERDUE: 0, DUE_SOON: 1, UNKNOWN: 2, OK: 3 };
  items.sort((a, b) => order[a.status] - order[b.status]);
  return { score, mileage: vehicle.mileage, items };
}

const carName = (vehicle: Pick<IVehicle, 'make' | 'model' | 'licensePlate'>) => `${vehicle.make} ${vehicle.model} (${vehicle.licensePlate})`;

/**
 * Reminds owners of services that are due. Each item is reminded once when it becomes due soon and once more when it
 * is overdue, and again a month later if it is still overdue. Noting or booking the service starts the cycle anew.
 */
export async function sendMaintenanceReminders(now = new Date()): Promise<number> {
  let sent = 0;
  const cursor = VehicleModel.find({ isDeleted: { $ne: true } }).cursor();
  for await (const vehicle of cursor) {
    const { items } = await carHealth(vehicle, now);
    let changed = false;
    for (const item of items) {
      if (item.status !== 'DUE_SOON' && item.status !== 'OVERDUE') continue;
      const reminded = vehicle.reminders?.get(item.item);
      const fresh = !reminded || (item.lastDoneAt && reminded < item.lastDoneAt);
      const overdueAgain = item.status === 'OVERDUE' && reminded && item.dueAt && (reminded < item.dueAt || now.getTime() - reminded.getTime() > 30 * DAY);
      if (!fresh && !overdueAgain) continue;
      await notify(vehicle.userId, item.status === 'OVERDUE' ? 'maintenanceOverdue' : 'maintenanceDue', { car: carName(vehicle), item: item.name, itemUr: item.nameUr }, {
        vehicleId: vehicle.id,
        category: item.category,
      });
      vehicle.reminders.set(item.item, now);
      changed = true;
      sent++;
    }
    if (changed) await vehicle.save();
  }
  return sent;
}

/** Checks every six hours; the first check runs a minute after the start. */
export function startReminderTimer(): () => void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const sent = await sendMaintenanceReminders();
      if (sent) logger.info(`[Reminders] ${sent} maintenance reminders sent`);
    } catch (error: any) {
      logger.error(`[Reminders] ${error.message}`);
    } finally {
      running = false;
    }
  };
  const first = setTimeout(run, 60_000);
  first.unref();
  const timer = setInterval(run, 6 * 3_600_000);
  timer.unref();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
