import { normalizePhone } from '../utils/phone.js';

/**
 * Reads the workshop's job sheet (data/workshop_jobs_raw.csv) and cleans it. The sheet was typed by hand: dates in
 * four formats, prices such as "Rs 29,050", "11k" or "fifteen thousand", complaints in English and Roman Urdu with
 * spelling mistakes, and statuses such as "done", "complete" and "IN PROGRESS". Nothing here touches the database.
 */

export type JobState = 'Completed' | 'In progress' | 'Pending';
export type RecordedMethod = 'CASH' | 'EASYPAISA' | 'JAZZCASH' | 'CARD' | 'BANK_TRANSFER';

export interface WorkshopJob {
  /** Line in the CSV file, counting the header as line 1. */
  line: number;
  date: Date;
  /** The date could be read two ways and nothing in the row settled it; day-first was taken. */
  dateGuessed: boolean;
  customerCode: string;
  customerName: string;
  phone: string | null;
  plate: string;
  make: string;
  model: string;
  serviceType: string;
  category: string;
  complaint: string;
  parts: string[];
  mechanic: string | null;
  /** What the customer paid in rupees, or null when no amount in the row can be read. */
  total: number | null;
  partsCost: number;
  laborCost: number;
  /** False when neither the parts nor the labour amount fit the bill, so the split between them is unknown. */
  costSplitKnown: boolean;
  paymentMethod: RecordedMethod | null;
  rating: number | null;
  state: JobState;
  urgent: boolean;
  place: string | null;
  notes: string;
}

/** The workshop's service types, as they should be written, and the app's category for each. */
export const SERVICE_TYPES: Record<string, [string, string]> = {
  'oil change': ['Oil change', 'ROUTINE_MAINTENANCE'],
  'engine tuning': ['Engine tuning', 'ROUTINE_MAINTENANCE'],
  'brake service': ['Brake service', 'BRAKE_SERVICE'],
  'ac service': ['AC service', 'AC_SERVICE'],
  'suspension work': ['Suspension work', 'SUSPENSION'],
  'battery replacement': ['Battery replacement', 'BATTERY_REPLACEMENT'],
  'electrical work': ['Electrical work', 'ELECTRICAL'],
  'engine repair': ['Engine repair', 'ENGINE_DIAGNOSTIC'],
  'denting painting': ['Denting and painting', 'BODY_WORK'],
  'clutch work': ['Clutch work', 'TRANSMISSION'],
};

const COMPLAINTS: Record<string, string> = {
  'ac blowing hot air': 'AC blowing hot air', 'ac garam hawa': 'AC blowing hot air',
  'ac kam cooling': 'AC cooling is weak',
  'ac not coling': 'AC not cooling', 'ac not cooling': 'AC not cooling', 'ac thanda nahi': 'AC not cooling',
  'batery weak': 'Battery weak', 'battery weak': 'Battery weak', 'battry dead': 'Battery dead',
  'battery drains overnight': 'Battery drains overnight', 'battery raat ko khatam': 'Battery drains overnight',
  'brake awaz': 'Brake noise', 'brake noise': 'Brake noise', 'brek noise': 'Brake noise',
  'brake failure': 'Brake failure', 'brake faliure': 'Brake failure', 'brake falure': 'Brake failure',
  'soft brake pedal': 'Soft brake pedal',
  'bumper dabba': 'Bumper dent', 'bumper dent': 'Bumper dent', 'dent bumper': 'Bumper dent',
  'scrach on door': 'Scratches on door', 'scratches on door': 'Scratches on door', 'painting karwani': 'Paint work needed',
  'car jerking': 'Car jerking', 'gari jhatke deti': 'Car jerking',
  'car not starting': 'Car not starting', 'gari start nahi hoti': 'Car not starting', 'self nahi lagta': 'Self starter not working',
  'check engine light': 'Check engine light', 'chek engin light': 'Check engine light',
  'cluch slipping': 'Clutch slipping', 'clutch slip': 'Clutch slipping', 'clutch slipping': 'Clutch slipping',
  'gear hard': 'Hard gear shift', 'gear phansta': 'Hard gear shift', 'hard gear shift': 'Hard gear shift',
  'dhuaan nikalta': 'Smoke from the engine', 'white smoke': 'White smoke',
  'elctric fault': 'Electrical fault', 'wiring short': 'Wiring short', 'wiring shot': 'Wiring short',
  'headlights dim': 'Headlights dim', 'light dim': 'Headlights dim',
  'engin knok': 'Engine knocking', 'engine knocking': 'Engine knocking', 'engine knoking': 'Engine knocking',
  'overheating': 'Overheating', 'overheting': 'Overheating',
  'engine oil black': 'Engine oil black',
  'oil chang': 'Oil change due', 'oil change due': 'Oil change due', 'oil change due hai': 'Oil change due',
  'oil chng': 'Oil change due', 'oill change': 'Oil change due',
  'pickup kam': 'Pickup weak', 'pickup weak': 'Pickup weak', 'tuning karwani': 'Tuning needed',
  'khat khat awaz': 'Knocking on speed breakers', 'knocking on speed breaker': 'Knocking on speed breakers',
  'suspenshun noise': 'Suspension noise', 'suspension noise': 'Suspension noise',
  'suspension noiz': 'Suspension noise', 'suspensn noise': 'Suspension noise',
};

const CARS = [
  'Suzuki Alto', 'Suzuki Cultus', 'Suzuki Mehran', 'Suzuki Wagon R', 'Toyota Corolla', 'Toyota Yaris', 'Toyota Fortuner',
  'Honda City', 'Honda Civic', 'KIA Picanto', 'KIA Sportage', 'Hyundai Tucson', 'Changan Alsvin',
];

const PLACES: Record<string, string> = {
  'main bay': 'Main bay', 'vip bay': 'VIP bay', 'outdoor shed': 'Outdoor shed', shed: 'Outdoor shed',
  'customer doorstep': "At the customer's home",
};

/** Splits CSV text into rows. Handles quoted fields with commas, doubled quotes and Windows line ends. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') field += text[++i];
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') row.push(field), (field = '');
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field), rows.push(row), (row = []), (field = '');
    } else field += char;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows.filter((cells) => cells.some((cell) => cell.trim()));
}

const WORD_VALUES: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** "Rs 29,050" → 29050, "11k" → 11000, "twenty five thousand" → 25000. Negative, blank or unreadable → null. */
export function readAmount(text: string): number | null {
  const value = text.trim().toLowerCase().replace(/^rs\.?\s*/, '').replace(/,/g, '');
  if (/^\d+(\.\d+)?k$/.test(value)) return Math.round(parseFloat(value) * 1000);
  if (/^\d+$/.test(value)) return Number(value);
  const words = value.split(/[\s-]+/).filter(Boolean);
  if (!words.length) return null;
  let total = 0;
  let group = 0;
  for (const word of words) {
    if (word in WORD_VALUES) group += WORD_VALUES[word];
    else if (word === 'hundred') group = (group || 1) * 100;
    else if (word === 'thousand') total += (group || 1) * 1000, (group = 0);
    else if (word !== 'and') return null;
  }
  return total + group || null;
}

const DAY = 86_400_000;

function makeDate(year: number, month: number, day: number): Date | null {
  // Noon in Pakistan, so the day is the same in every time zone the apps show it in
  const date = new Date(Date.UTC(year, month - 1, day, 7));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

/**
 * Every date the text could mean: 2026-07-11 and 31/12/2025 (slashes are always day first in this sheet) have one
 * meaning, 02-10-2026 can be the 2nd of October or the 10th of February. Day-first comes first.
 */
export function dateReadings(text: string): Date[] {
  const value = text.trim();
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (match) return [makeDate(+match[1], +match[2], +match[3])].filter((date): date is Date => !!date);
  match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (match) return [makeDate(+match[3], +match[2], +match[1])].filter((date): date is Date => !!date);
  match = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(value);
  if (!match) return [];
  const [a, b, year] = [+match[1], +match[2], +match[3]];
  const readings = [makeDate(year, b, a), makeDate(year, a, b)].filter((date): date is Date => !!date);
  return readings.filter((date, index) => readings.findIndex((other) => +other === +date) === index);
}

/** Follow-ups in this sheet are always booked 30, 60, 90 or 120 days after the visit. */
const FOLLOW_UP_DAYS = [30, 60, 90, 120];

/** The visit date. A date that reads two ways is settled by the follow-up date, then by not lying in the future. */
export function visitDate(dateText: string, followUpText: string, today: Date): { date: Date; guessed: boolean } | null {
  const readings = dateReadings(dateText);
  if (readings.length <= 1) return readings[0] ? { date: readings[0], guessed: false } : null;
  const followUps = dateReadings(followUpText);
  const fitting = readings.filter((date) => followUps.some((later) => FOLLOW_UP_DAYS.includes(Math.round((+later - +date) / DAY))));
  if (fitting.length === 1) return { date: fitting[0], guessed: false };
  const past = readings.filter((date) => +date <= +today);
  if (past.length === 1) return { date: past[0], guessed: false };
  return { date: readings[0], guessed: true };
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const titleCase = (text: string) => text.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

export const cleanComplaint = (text: string, serviceType: string): string => {
  const value = text.trim().replace(/\s+/g, ' ');
  if (!value) return serviceType;
  return COMPLAINTS[value.toLowerCase()] ?? capitalise(value);
};

export function cleanCar(text: string): { make: string; model: string } {
  const value = text.trim().replace(/\s+/g, ' ');
  const name = CARS.find((car) => car.toLowerCase() === value.toLowerCase()) ?? titleCase(value);
  const [make, ...model] = name.split(' ');
  return { make, model: model.join(' ') || make };
}

export const cleanPlate = (text: string): string => text.trim().toUpperCase().replace(/[\s_]+/g, '-');

export function cleanState(text: string): JobState {
  const value = text.toLowerCase().replace(/[^a-z]/g, '');
  if (['completed', 'complete', 'done'].includes(value)) return 'Completed';
  return value === 'inprogress' ? 'In progress' : 'Pending';
}

export function cleanPaymentMethod(text: string): RecordedMethod | null {
  const value = text.toLowerCase().replace(/[^a-z]/g, '');
  if (value === 'cash') return 'CASH';
  if (value === 'easypaisa') return 'EASYPAISA';
  if (value === 'jazzcash') return 'JAZZCASH';
  if (value === 'card') return 'CARD';
  return value === 'transfer' || value === 'banktransfer' ? 'BANK_TRANSFER' : null;
}

/** The bill, and how much of it was parts and how much labour. The labour is always the rest of the bill. */
export function cleanCosts(totalText: string, partsText: string, labourText: string) {
  let total = readAmount(totalText);
  const parts = readAmount(partsText);
  const labour = readAmount(labourText);
  if (!total && parts !== null && labour !== null && parts + labour > 0) total = parts + labour;
  if (!total) return { total: null, partsCost: 0, laborCost: 0, costSplitKnown: false };
  let partsCost = 0;
  let costSplitKnown = true;
  if (parts !== null && parts <= total) partsCost = parts;
  else if (labour !== null && labour <= total) partsCost = total - labour;
  else costSplitKnown = false;
  return { total, partsCost, laborCost: total - partsCost, costSplitKnown };
}

/** Turns one row of the sheet into a job, or explains why it cannot be read. */
export function cleanRow(cells: Record<string, string>, line: number, today: Date): WorkshopJob | string {
  const get = (name: string) => (cells[name] ?? '').trim();
  const when = visitDate(get('Date'), get('Follow_Up_Date'), today);
  if (!when) return `line ${line}: unreadable date "${get('Date')}"`;
  const service = SERVICE_TYPES[get('Service_Type').toLowerCase().replace(/\s+/g, ' ')];
  if (!service) return `line ${line}: unknown service type "${get('Service_Type')}"`;
  const [serviceType, category] = service;
  if (!get('Customer_ID') || !get('Plate_Number')) return `line ${line}: no customer or number plate`;
  const rating = Number(get('Rating'));
  const parts = get('Parts_Replaced').split(',').map((part) => part.trim()).filter((part) => part && part.toLowerCase() !== 'none');
  const notes = [get('Remarks'), get('Mechanic_Notes')].filter(Boolean).map((note) => capitalise(note.replace(/\.$/, '')));
  return {
    line,
    date: when.date,
    dateGuessed: when.guessed,
    customerCode: get('Customer_ID').toUpperCase(),
    customerName: get('Customer_Name').replace(/\s+/g, ' '),
    phone: normalizePhone(get('Phone')),
    plate: cleanPlate(get('Plate_Number')),
    ...cleanCar(get('Vehicle_Type')),
    serviceType,
    category,
    complaint: cleanComplaint(get('Complaint'), serviceType),
    parts,
    mechanic: get('Mechanic_Name').replace(/\s+/g, ' ') || null,
    ...cleanCosts(get('Service_Cost'), get('Parts_Cost'), get('Labour_Cost')),
    paymentMethod: cleanPaymentMethod(get('Payment_Mode')),
    rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null,
    state: cleanState(get('Status')),
    urgent: /urgent|emerg/i.test(get('Service_Priority')),
    place: PLACES[get('Workshop_Location').toLowerCase()] ?? null,
    notes: notes.length ? `${notes.join('. ')}.` : '',
  };
}

/** Cleans the whole sheet. Rows that cannot be read are listed, not thrown away silently. */
export function readWorkshopSheet(text: string, today = new Date()): { jobs: WorkshopJob[]; problems: string[] } {
  const [header, ...rows] = parseCsv(text.replace(/^﻿/, ''));
  if (!header?.includes('Customer_ID') || !header.includes('Service_Cost')) {
    throw new Error('This is not the workshop job sheet: the columns Customer_ID and Service_Cost are missing');
  }
  const jobs: WorkshopJob[] = [];
  const problems: string[] = [];
  rows.forEach((cells, index) => {
    const result = cleanRow(Object.fromEntries(header.map((name, column) => [name.trim(), cells[column] ?? ''])), index + 2, today);
    if (typeof result === 'string') problems.push(result);
    else jobs.push(result);
  });
  return { jobs, problems };
}

const csvCell = (value: unknown) => {
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The cleaned sheet, one job per line, for checking the cleaning or for analysis in Excel. */
export function cleanSheet(jobs: WorkshopJob[]): string {
  const columns: [string, (job: WorkshopJob) => unknown][] = [
    ['date', (job) => job.date], ['date_guessed', (job) => (job.dateGuessed ? 'yes' : 'no')],
    ['customer_id', (job) => job.customerCode], ['customer_name', (job) => job.customerName], ['phone', (job) => job.phone],
    ['plate', (job) => job.plate], ['make', (job) => job.make], ['model', (job) => job.model],
    ['service_type', (job) => job.serviceType], ['category', (job) => job.category], ['complaint', (job) => job.complaint],
    ['parts', (job) => job.parts.join('; ')], ['mechanic', (job) => job.mechanic],
    ['total', (job) => job.total], ['parts_cost', (job) => job.partsCost], ['labour_cost', (job) => job.laborCost],
    ['cost_split_known', (job) => (job.costSplitKnown ? 'yes' : 'no')], ['payment_method', (job) => job.paymentMethod],
    ['rating', (job) => job.rating], ['status', (job) => job.state], ['urgent', (job) => (job.urgent ? 'yes' : 'no')],
    ['place', (job) => job.place], ['notes', (job) => job.notes], ['source_line', (job) => job.line],
  ];
  const lines = [columns.map(([name]) => name).join(',')];
  for (const job of jobs) lines.push(columns.map(([, read]) => csvCell(read(job))).join(','));
  return `${lines.join('\n')}\n`;
}
