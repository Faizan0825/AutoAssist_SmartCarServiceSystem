import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.TEST_LIMIT_FACTOR = process.env.TEST_LIMIT_FACTOR || '100';
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-tests';

export interface Reply {
  status: number;
  message: string;
  data: any;
}

/** A signed-in (or anonymous) person who talks to the API the way the apps do. */
export class Person {
  constructor(
    private readonly url: string,
    public token = '',
    public id = '',
    public email = ''
  ) {}

  async call(method: string, path: string, body?: unknown): Promise<Reply> {
    const response = await fetch(`${this.url}/api/v1${path}`, {
      method,
      headers: {
        ...(this.token && { Authorization: `Bearer ${this.token}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json: any = await response.json().catch(() => ({}));
    return { status: response.status, message: json.message, data: json.data };
  }

  /** Expects success and returns the data. */
  async ok(method: string, path: string, body?: unknown): Promise<any> {
    const reply = await this.call(method, path, body);
    assert.ok(reply.status < 300, `${method} ${path} → ${reply.status} ${reply.message}`);
    return reply.data;
  }

  /** Expects this error status and returns the message. */
  async fails(status: number, method: string, path: string, body?: unknown): Promise<string> {
    const reply = await this.call(method, path, body);
    assert.equal(reply.status, status, `${method} ${path} → ${reply.status} ${reply.message}`);
    return reply.message;
  }

  async upload(purpose: string, data: Buffer = JPEG): Promise<Reply> {
    const response = await fetch(`${this.url}/api/v1/files?purpose=${purpose}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/octet-stream' },
      body: new Uint8Array(data),
    });
    const json: any = await response.json();
    return { status: response.status, message: json.message, data: json.data };
  }

  async download(id: string): Promise<{ status: number; type: string | null; data: Buffer }> {
    const response = await fetch(`${this.url}/api/v1/files/${id}`, { headers: { Authorization: `Bearer ${this.token}` } });
    return {
      status: response.status,
      type: response.headers.get('content-type'),
      data: Buffer.from(await response.arrayBuffer()),
    };
  }
}

const segment = (marker: number, body: Buffer) => {
  const header = Buffer.from([0xff, marker, 0, 0]);
  header.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([header, body]);
};

/** A small JPEG with an EXIF block: rotated by 90 degrees and with a place in it. */
export const JPEG = Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
  segment(
    0xe1,
    Buffer.concat([
      Buffer.from('Exif\0\0', 'latin1'),
      Buffer.from('4d4d002a00000008000101120003000000010006000000000000', 'hex'),
      Buffer.from('GPS 31.5204 74.3587'),
    ])
  ),
  segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
  Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]),
  Buffer.from('GPS in an appended second picture'),
]);

let phoneCounter = 1_000_000;
export const newPhone = () => `0300 ${++phoneCounter}`;

export async function register(url: string, name: string, role: 'CUSTOMER' | 'MECHANIC', password = 'secret-pass-1') {
  const email = `${name.toLowerCase().replace(/\W+/g, '.')}@example.com`;
  const person = new Person(url);
  const data = await person.ok('POST', '/auth/register', {
    name, email, password, phone: newPhone(), role, acceptedTerms: true,
  });
  return new Person(url, data.token, data.user.id, email);
}

/** Lahore, and a few kilometres around it. */
export const HOME: [number, number] = [74.2728, 31.4697];

/** Goes through the real verification: photo, documents, application, approval by staff, online. */
export async function approvedMechanic(url: string, admin: Person, name: string, overrides: Record<string, unknown> = {}) {
  const mechanic = await register(url, name, 'MECHANIC');
  await mechanic.ok('POST', '/auth/mechanic-verification', await application(mechanic, overrides));
  await admin.ok('PATCH', `/admin/mechanics/${mechanic.id}/verification`, { decision: 'APPROVE' });
  await mechanic.ok('PATCH', '/auth/availability', { isAvailable: true });
  return mechanic;
}

let cnicCounter = 3520200000000;
export async function application(mechanic: Person, overrides: Record<string, unknown> = {}) {
  const [avatar, front, back, shop, selfie] = await Promise.all([
    mechanic.upload('AVATAR'), mechanic.upload('IDENTITY'), mechanic.upload('IDENTITY'),
    mechanic.upload('IDENTITY'), mechanic.upload('IDENTITY'),
  ]);
  return {
    cnic: String(++cnicCounter),
    avatarId: avatar.data.id,
    documents: [
      { kind: 'CNIC_FRONT', fileId: front.data.id },
      { kind: 'CNIC_BACK', fileId: back.data.id },
      { kind: 'WORKSHOP_PHOTO', fileId: shop.data.id },
      { kind: 'CNIC_SELFIE', fileId: selfie.data.id },
    ],
    address: 'Plot 14, Gulberg III, Lahore',
    experienceYears: 8,
    serviceCategories: ['BRAKE_SERVICE', 'ENGINE_DIAGNOSTIC', 'EMERGENCY_ROADSIDE_ASSISTANCE'],
    serviceRadiusKm: 30,
    workMode: 'BOTH',
    workshopName: `${mechanic.email} Workshop`,
    coordinates: [74.3, 31.48],
    ...overrides,
  };
}

export const CAR = { make: 'Toyota', model: 'Corolla', year: 2019, licensePlate: 'LEA-100', fuelType: 'PETROL' };

export const newRequest = (overrides: Record<string, unknown> = {}) => ({
  vehicle: CAR,
  serviceCategory: 'BRAKE_SERVICE',
  description: 'Brakes squeak. Call me on 0300 1234567',
  address: 'House 12, Street 4, Johar Town, Lahore',
  landmark: 'Opposite the blue mosque',
  coordinates: HOME,
  offeredBudget: 5000,
  expiresInMinutes: 30,
  ...overrides,
});

export const offer = (requestId: string, laborCost: number, overrides: Record<string, unknown> = {}) => ({
  requestId, laborCost, estimatedArrivalMinutes: 20, estimatedCompletionMinutes: 60, ...overrides,
});

