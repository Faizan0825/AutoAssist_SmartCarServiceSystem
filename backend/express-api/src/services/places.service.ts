import { ENV } from '../config/environment.js';
import { HttpError } from '../utils/httpError.js';
import { logger } from '../utils/logger.js';

export type PlaceKind = 'WORKSHOP' | 'PARTS' | 'FUEL';

export interface Place {
  id: string;
  kind: PlaceKind;
  /** What the place is, for example "Car workshop" or "Hospital". */
  type: string;
  name: string;
  lat: number;
  lng: number;
}

/** OpenStreetMap tags of the places shown on the app maps, with their kind and description. */
const TAGS: [key: string, value: string, kind: PlaceKind, type: string][] = [
  ['shop', 'car_repair', 'WORKSHOP', 'Car workshop'],
  ['shop', 'tyres', 'WORKSHOP', 'Tyre shop'],
  ['shop', 'car_parts', 'PARTS', 'Spare parts shop'],
  ['amenity', 'fuel', 'FUEL', 'Petrol station'],
];

export const PLACE_RADIUS_METRES = 5000;
const MAX_PLACES = 300;
const KEEP_MS = 6 * 60 * 60 * 1000;
const MAX_AREAS = 500;

const cache = new Map<string, { at: number; places: Promise<Place[]> }>();

/**
 * The position is rounded to about 1 km before it leaves the server:
 * nearby users share one answer, and OpenStreetMap never sees an exact position.
 */
export const roundPosition = (value: number): number => Math.round(value * 100) / 100;

export function overpassQuery(lat: number, lng: number): string {
  const around = `(around:${PLACE_RADIUS_METRES},${lat},${lng})`;
  return `[out:json][timeout:20];(${TAGS.map(([key, value]) => `nwr["${key}"="${value}"]${around};`).join('')});out center ${MAX_PLACES};`;
}

export interface FoundAddress {
  /** For the address field, for example "Street 4, Johar Town, Lahore". */
  address: string;
  /** The neighbourhood or town, for example "Johar Town". */
  area: string;
}

/** Makes a short address from a Nominatim answer: street, area and city, without postcode and country. */
export function readAddress(answer: any): FoundAddress | null {
  const a = answer?.address;
  if (!a) return null;
  const street = [a.house_number, a.road].filter(Boolean).join(' ');
  const area = a.neighbourhood || a.suburb || a.quarter || a.residential || a.village || a.town || '';
  const city = a.city || a.town || a.village || a.county || '';
  const parts = [street, area, city].filter((part, i, all) => part && all.indexOf(part) === i);
  if (!parts.length) return null;
  return { address: parts.join(', ').slice(0, 200), area: String(area || city).slice(0, 80) };
}

const addresses = new Map<string, Promise<FoundAddress | null>>();
let lastLookup = Promise.resolve();

/**
 * The address at a point, from OpenStreetMap's Nominatim. Its rules allow one lookup a second,
 * so lookups wait for each other; points about 10 m apart share one answer.
 */
export async function addressAt(latitude: number, longitude: number): Promise<FoundAddress | null> {
  if (!ENV.NOMINATIM_URL) return null;
  const lat = Math.round(latitude * 10_000) / 10_000;
  const lng = Math.round(longitude * 10_000) / 10_000;
  const key = `${lat},${lng}`;
  const kept = addresses.get(key);
  if (kept) return kept;

  const turn = lastLookup.then(() => new Promise<void>((resolve) => setTimeout(resolve, 1100)));
  const answer = lastLookup.then(async () => {
    const url = `${ENV.NOMINATIM_URL}?format=jsonv2&addressdetails=1&zoom=18&accept-language=en&lat=${lat}&lon=${lng}`;
    const response = await fetch(url, { headers: { 'User-Agent': 'AutoAssist/3.0 (car service app)' }, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`Nominatim answered ${response.status}`);
    return readAddress(await response.json());
  });
  lastLookup = turn;
  addresses.set(key, answer);
  if (addresses.size > 5000) addresses.delete(addresses.keys().next().value!);
  try {
    return await answer;
  } catch (error: any) {
    addresses.delete(key);
    logger.warn(`[Places] ${String(error.message).slice(0, 120)}`);
    throw new HttpError(503, 'The address could not be found right now. Please type it.');
  }
}

/** Turns an Overpass answer into places. Elements without a position or a known tag are left out. */
export function readPlaces(answer: any): Place[] {
  const places: Place[] = [];
  for (const element of answer?.elements || []) {
    const tags = element.tags || {};
    const match = TAGS.find(([key, value]) => tags[key] === value);
    const lat = element.lat ?? element.center?.lat;
    const lng = element.lon ?? element.center?.lon;
    if (!match || typeof lat !== 'number' || typeof lng !== 'number') continue;
    const [, , kind, type] = match;
    places.push({ id: `${element.type}/${element.id}`, kind, type, name: String(tags.name || tags['name:en'] || type).slice(0, 80), lat, lng });
  }
  return places;
}

/** The public servers are often busy, so each one is tried in turn, twice. */
async function askOverpass(lat: number, lng: number): Promise<Place[]> {
  const failures: string[] = [];
  for (const url of [...ENV.OVERPASS_URLS, ...ENV.OVERPASS_URLS]) {
    if (failures.length === ENV.OVERPASS_URLS.length) await new Promise((resolve) => setTimeout(resolve, 2000));
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': 'AutoAssist/3.0 (car service app)' },
        body: new URLSearchParams({ data: overpassQuery(lat, lng) }),
        signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok) throw new Error(`answered ${response.status}`);
      return readPlaces(await response.json());
    } catch (error: any) {
      failures.push(`${new URL(url).host} ${String(error.message).slice(0, 60)}`);
    }
  }
  throw new Error(failures.join('; '));
}

/** Workshops, spare-parts shops and petrol stations within 5 km. Answers are kept for 6 hours. */
export async function nearbyPlaces(latitude: number, longitude: number): Promise<Place[]> {
  if (!ENV.OVERPASS_URLS.length) return [];
  const lat = roundPosition(latitude);
  const lng = roundPosition(longitude);
  const key = `${lat},${lng}`;
  const kept = cache.get(key);
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.places;

  const places = askOverpass(lat, lng);
  cache.set(key, { at: Date.now(), places });
  if (cache.size > MAX_AREAS) cache.delete(cache.keys().next().value!);
  try {
    return await places;
  } catch (error: any) {
    logger.warn(`[Places] ${String(error.message).slice(0, 300)}`);
    // Shops rarely move: an older answer is better than none. Without one the next visit tries again.
    if (kept) {
      cache.set(key, kept);
      return kept.places;
    }
    cache.delete(key);
    throw new HttpError(503, 'Nearby places cannot be loaded right now.');
  }
}
