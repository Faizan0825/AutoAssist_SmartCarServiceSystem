'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BatteryCharging,
  Camera,
  Car,
  CircleDot,
  Cog,
  Disc3,
  Droplets,
  Navigation,
  Plus,
  ScanLine,
  Snowflake,
  Truck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { fetchFromApi } from '@/lib/api';
import { CAR_STARTS, rupees } from '@/lib/bidding';
import { appendSpoken, VoiceButton } from '@/components/ai/VoiceButton';
import { useConfig } from '@/lib/config';

const CATEGORY_ICONS: Record<string, React.ElementType> = {
  ENGINE_DIAGNOSTIC: Wrench,
  BRAKE_SERVICE: Disc3,
  BATTERY_REPLACEMENT: BatteryCharging,
  AC_SERVICE: Snowflake,
  ROUTINE_MAINTENANCE: Droplets,
  WHEEL_ALIGNMENT: CircleDot,
  ELECTRICAL: Zap,
  TRANSMISSION: Cog,
  DIAGNOSTICS: ScanLine,
  TOWING: Truck,
};

const MAKES = ['Toyota', 'Honda', 'Suzuki', 'Kia', 'Hyundai', 'Changan', 'MG', 'Haval', 'Daihatsu', 'Nissan'];
const STEPS = ['Your car', 'Problem', 'Location & price'];
const MAX_PHOTOS = 3;
const NEW_CAR = 'new';

const inputClass =
  'w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500';
const labelClass = 'text-xs font-semibold text-slate-600 block mb-1';

/** Shrinks a photo so that the request stays small enough to send. */
async function compressPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.65);
}

interface RequestFormProps {
  vehicles: any[];
  onCreated: (request: any) => void;
  /** Reports the chosen place so that the page can show it on the map. */
  onLocationChange: (location: { address: string; coords: [number, number] | null }) => void;
  /** Chosen beforehand, for example from a service reminder. */
  initialVehicleId?: string;
  initialCategory?: string;
}

export function RequestForm({ vehicles, onCreated, onLocationChange, initialVehicleId, initialCategory }: RequestFormProps) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const config = useConfig();
  const categories = (config?.categories || []).filter((c) => !c.isEmergency);

  const [vehicleId, setVehicleId] = useState<string>((vehicles.find((v) => v._id === initialVehicleId) || vehicles.find((v) => v.isDefault) || vehicles[0])?._id || NEW_CAR);
  const [car, setCar] = useState({ make: '', model: '', year: '', licensePlate: '', mileage: '', fuelType: 'PETROL' });

  const [category, setCategory] = useState(initialCategory || '');
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [details, setDetails] = useState('');
  const [carStarts, setCarStarts] = useState('');
  const [canDrive, setCanDrive] = useState('');
  const [guide, setGuide] = useState<{ low: number; high: number; minOffer?: number | null } | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);

  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [phone, setPhone] = useState('');
  const [offer, setOffer] = useState('');
  const [minutes, setMinutes] = useState('15');

  useEffect(() => {
    try {
      setPhone(JSON.parse(localStorage.getItem('autoassist_user') || '{}').phone || '');
    } catch {}
  }, []);

  const savedCar = vehicles.find((v) => v._id === vehicleId);
  const carName = savedCar
    ? `${savedCar.year} ${savedCar.make} ${savedCar.model}`
    : `${car.year} ${car.make} ${car.model}`.trim();
  const chosen = categories.find((c) => c.key === category);

  const updateCar = (field: keyof typeof car) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setCar((c) => ({ ...c, [field]: e.target.value }));

  const selectCategory = (value: string) => {
    if (value === category) return;
    setCategory(value);
    setSymptoms([]);
    setGuide(null);
    fetchFromApi<typeof guide>(`/requests/price-guide?category=${value}`).then(setGuide).catch(() => {});
  };

  const toggleSymptom = (symptom: string) =>
    setSymptoms((s) => (s.includes(symptom) ? s.filter((x) => x !== symptom) : [...s, symptom]));

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, MAX_PHOTOS - photos.length);
    e.target.value = '';
    try {
      const added = await Promise.all(files.map(compressPhoto));
      setPhotos((p) => [...p, ...added].slice(0, MAX_PHOTOS));
    } catch {
      setError('That photo could not be read. Please try a JPG or PNG image.');
    }
  };

  const useGps = () => {
    if (!navigator.geolocation) {
      setError('GPS is not available in this browser. Please type your address.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        setCoords(next);
        setLocating(false);
        onLocationChange({ address, coords: next });
        // The address of that place is filled in; the customer can still change it
        fetchFromApi<{ address: string } | null>(`/places/address?lat=${next[1]}&lng=${next[0]}`)
          .then((found) => {
            if (!found?.address) return;
            setAddress(found.address);
            onLocationChange({ address: found.address, coords: next });
          })
          .catch(() => {});
      },
      () => {
        setLocating(false);
        setError('Could not get your GPS location. Please allow location access or type your address.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const removeGps = () => {
    setCoords(null);
    onLocationChange({ address, coords: null });
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      const description = [symptoms.join(', '), details.trim()].filter(Boolean).join(' — ');

      const created = await fetchFromApi<any>('/requests', {
        method: 'POST',
        body: JSON.stringify({
          ...(savedCar ? { vehicleId } : { vehicle: { ...car, mileage: car.mileage || 0 } }),
          serviceCategory: category,
          carStarts,
          canDrive: canDrive ? canDrive === 'YES' : undefined,
          description,
          mediaUrls: photos,
          address: address.trim(),
          landmark: landmark.trim(),
          coordinates: coords || undefined,
          contactPhone: phone.trim(),
          offeredBudget: Number(offer),
          expiresInMinutes: Number(minutes),
        }),
      });
      onCreated(created);
    } catch (err: any) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (step === 1) {
      if (!category) return setError('Please choose what the problem is with.');
      if (symptoms.length === 0 && !details.trim()) {
        return setError('Please select a symptom or describe the problem.');
      }
      if (!carStarts) return setError('Please tell us whether the car starts.');
      if (!offer && guide) setOffer(String(guide.low));
    }
    if (step < STEPS.length - 1) return setStep(step + 1);
    submit();
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
      <div>
        <div className="flex items-center gap-2">
          {step > 0 && (
            <button
              type="button"
              aria-label="Back"
              onClick={() => {
                setError('');
                setStep(step - 1);
              }}
              className="p-1.5 -ml-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <h3 className="text-lg font-bold text-slate-900">
            {['Which car needs help?', 'What is the problem?', 'Where are you, and what will you pay?'][step]}
          </h3>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3">
          {STEPS.map((name, i) => (
            <div key={name}>
              <div className={`h-1.5 rounded-full ${i <= step ? 'bg-emerald-500' : 'bg-slate-200'}`} />
              <p className={`text-[11px] mt-1 ${i === step ? 'font-bold text-emerald-700' : 'text-slate-500'}`}>{name}</p>
            </div>
          ))}
        </div>
      </div>

      {step === 0 && (
        <div className="space-y-4">
          {vehicles.length > 0 && (
            <div className="space-y-2">
              {vehicles.map((v) => (
                <button
                  key={v._id}
                  type="button"
                  aria-pressed={vehicleId === v._id}
                  onClick={() => setVehicleId(v._id)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition ${
                    vehicleId === v._id ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <Car className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>
                    <span className="block text-sm font-semibold text-slate-800">
                      {v.year} {v.make} {v.model}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {v.licensePlate} · {v.fuelType?.toLowerCase()} · {Number(v.mileage || 0).toLocaleString()} km
                    </span>
                  </span>
                </button>
              ))}
              <button
                type="button"
                aria-pressed={vehicleId === NEW_CAR}
                onClick={() => setVehicleId(NEW_CAR)}
                className={`w-full flex items-center gap-3 p-3 rounded-xl border border-dashed text-sm font-semibold transition ${
                  vehicleId === NEW_CAR
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-slate-300 text-slate-600 hover:border-slate-400'
                }`}
              >
                <Plus className="w-5 h-5" /> Another car
              </button>
            </div>
          )}

          {vehicleId === NEW_CAR && (
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className={labelClass}>Company *</span>
                <input required list="car-makes" value={car.make} onChange={updateCar('make')} placeholder="Toyota" className={inputClass} />
                <datalist id="car-makes">
                  {MAKES.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </label>
              <label>
                <span className={labelClass}>Car model *</span>
                <input required value={car.model} onChange={updateCar('model')} placeholder="Corolla Altis 1.6" className={inputClass} />
              </label>
              <label>
                <span className={labelClass}>Year *</span>
                <input required type="number" min={1950} max={2030} value={car.year} onChange={updateCar('year')} placeholder="2021" className={inputClass} />
              </label>
              <label>
                <span className={labelClass}>Number plate *</span>
                <input required minLength={2} value={car.licensePlate} onChange={updateCar('licensePlate')} placeholder="LEA-2345" className={`${inputClass} uppercase placeholder:normal-case`} />
              </label>
              <label>
                <span className={labelClass}>Fuel</span>
                <select value={car.fuelType} onChange={updateCar('fuelType')} className={inputClass}>
                  <option value="PETROL">Petrol</option>
                  <option value="CNG">CNG</option>
                  <option value="DIESEL">Diesel</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="ELECTRIC">Electric</option>
                </select>
              </label>
              <label>
                <span className={labelClass}>Mileage (km)</span>
                <input type="number" min={0} value={car.mileage} onChange={updateCar('mileage')} placeholder="45000" className={inputClass} />
              </label>
              <p className="col-span-2 text-xs text-slate-500">This car will be saved in My Garage for next time.</p>
            </div>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {categories.map((c) => {
              const Icon = CATEGORY_ICONS[c.key] || Wrench;
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={category === c.key}
                  onClick={() => selectCategory(c.key)}
                  className={`flex flex-col items-center gap-1.5 py-3 px-1 rounded-xl border text-xs font-semibold transition ${
                    category === c.key
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <Icon className="w-5 h-5" /> {c.name}
                </button>
              );
            })}
          </div>

          {chosen && chosen.symptoms.length > 0 && (
            <div>
              <span className={labelClass}>What is happening?</span>
              <div className="flex flex-wrap gap-2">
                {chosen.symptoms.map(({ en: s }) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={symptoms.includes(s)}
                    onClick={() => toggleSymptom(s)}
                    className={`px-3 py-1.5 rounded-full border text-xs font-medium transition ${
                      symptoms.includes(s)
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'border-slate-300 text-slate-600 hover:border-slate-400'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="block">
            <span className={`${labelClass} flex items-center justify-between gap-2`}>
              Describe the problem
              <VoiceButton onText={(spoken) => setDetails((current) => appendSpoken(current, spoken).slice(0, 1000))} />
            </span>
            <textarea
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="When did it start? Any noise, smell or warning light?"
              className={`${inputClass} resize-none`}
            />
          </label>

          <div>
            <span className={labelClass}>Does the car start? *</span>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(CAR_STARTS).map(([value, { answer }]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={carStarts === value}
                  onClick={() => setCarStarts(value)}
                  className={`py-2 rounded-xl border text-sm font-semibold transition ${
                    carStarts === value
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {answer}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className={labelClass}>Can you drive it to a workshop?</span>
            <select value={canDrive} onChange={(e) => setCanDrive(e.target.value)} className={inputClass}>
              <option value="">I am not sure</option>
              <option value="YES">Yes</option>
              <option value="NO">No, the mechanic must come to me</option>
            </select>
          </label>

          <div>
            <span className={labelClass}>Photos (optional, up to {MAX_PHOTOS})</span>
            <div className="flex gap-2">
              {photos.map((src, i) => (
                <div key={i} className="relative">
                  <img src={src} alt={`Problem photo ${i + 1}`} className="w-16 h-16 object-cover rounded-xl border border-slate-200" />
                  <button
                    type="button"
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => setPhotos((p) => p.filter((_, x) => x !== i))}
                    className="absolute -top-1.5 -right-1.5 p-0.5 rounded-full bg-slate-900 text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className="w-16 h-16 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-slate-400 hover:border-emerald-500 hover:text-emerald-600 cursor-pointer">
                  <Camera className="w-5 h-5" />
                  <span className="sr-only">Add photos</span>
                  <input type="file" accept="image/*" multiple onChange={addPhotos} className="sr-only" />
                </label>
              )}
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <span className="font-bold text-slate-800">{carName}</span> · {chosen?.name}
            {symptoms.length > 0 && ` · ${symptoms.join(', ')}`}
            {carStarts && ` · ${CAR_STARTS[carStarts].label}`}
          </div>

          <div>
            <label>
              <span className={labelClass}>Your location *</span>
              <input
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                onBlur={() => onLocationChange({ address, coords })}
                placeholder="Street, area and city"
                className={inputClass}
              />
            </label>
            {coords ? (
              <p className="text-xs text-emerald-700 font-semibold mt-1.5 flex items-center gap-1">
                <Navigation className="w-3.5 h-3.5" /> GPS location added
                <button type="button" onClick={removeGps} className="ml-1 text-slate-500 underline font-normal">
                  Remove
                </button>
              </p>
            ) : (
              <button
                type="button"
                onClick={useGps}
                disabled={locating}
                className="text-xs text-emerald-700 font-semibold mt-1.5 flex items-center gap-1 hover:underline disabled:opacity-60"
              >
                <Navigation className="w-3.5 h-3.5" />
                {locating ? 'Finding you…' : 'Add my GPS location to reach the nearest mechanics'}
              </button>
            )}
          </div>

          <label className="block">
            <span className={labelClass}>Landmark (optional)</span>
            <input maxLength={200} value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Opposite the petrol station" className={inputClass} />
          </label>
          <label className="block">
            <span className={labelClass}>Mobile number *</span>
            <input required type="tel" minLength={10} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300 1234567" className={inputClass} />
            <span className="text-xs text-slate-500">Only the mechanic you book can see your number and exact address.</span>
          </label>

          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
            <div className="text-center">
              <p className="text-xs font-semibold text-emerald-800">Offer your price</p>
              <p className="text-[11px] text-emerald-700">
                {guide ? `Usual price ${rupees(guide.low)} to ${rupees(guide.high)}` : 'Mechanics can accept your price or suggest their own.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Lower offer by 500" onClick={() => setOffer((o) => String(Math.max(500, Number(o) - 500)))} className="px-3 py-3 rounded-xl bg-white border border-emerald-300 text-emerald-800 font-bold text-sm hover:bg-emerald-100">
                −500
              </button>
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-emerald-700">Rs.</span>
                <input
                  required
                  type="number"
                  min={1}
                  aria-label="Your offer in rupees"
                  value={offer}
                  onChange={(e) => setOffer(e.target.value)}
                  className="w-full pl-10 pr-2 py-2.5 rounded-xl border border-emerald-300 bg-white text-xl font-extrabold text-emerald-900 text-center focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <button type="button" aria-label="Raise offer by 500" onClick={() => setOffer((o) => String(Number(o) + 500))} className="px-3 py-3 rounded-xl bg-white border border-emerald-300 text-emerald-800 font-bold text-sm hover:bg-emerald-100">
                +500
              </button>
            </div>
            {guide?.minOffer && Number(offer) > 0 && Number(offer) < guide.minOffer && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5">
                Mechanics here can&apos;t go below {rupees(guide.minOffer)} for this repair, so they will send their own price.
              </p>
            )}
            <label className="flex items-center justify-between text-xs text-emerald-900 font-medium">
              Collect offers for
              <select value={minutes} onChange={(e) => setMinutes(e.target.value)} className="px-2 py-1.5 rounded-lg border border-emerald-300 bg-white">
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">1 hour</option>
                {(config?.maxOfferMinutes || 0) >= 360 && <option value="360">6 hours</option>}
                {(config?.maxOfferMinutes || 0) >= 1440 && <option value="1440">1 day</option>}
              </select>
            </label>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition disabled:opacity-60"
      >
        {step < STEPS.length - 1 ? 'Next' : submitting ? 'Sending to mechanics…' : 'Find mechanics'}
      </button>
    </form>
  );
}
