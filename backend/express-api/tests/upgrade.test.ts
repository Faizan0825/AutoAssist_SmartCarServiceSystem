process.env.TEST_LIMIT_FACTOR = '1';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { Person } from './helpers.js';

const oid = () => new mongoose.Types.ObjectId();

describe('upgrading an older database', () => {
  let server: { url: string; stop: () => Promise<void> };
  before(async () => {
    const { startServer } = await import('../src/startServer.js');
    server = await startServer(0);
  });
  after(() => server?.stop());

  it('keeps all data and fills in what the new version needs', async () => {
    const db = mongoose.connection.db!;
    const bcrypt = (await import('bcryptjs')).default;
    const old = new Date('2025-01-01');
    const [admin, customer, mechanic, car] = [oid(), oid(), oid(), oid()];
    const [done, open, booked] = [oid(), oid(), oid()];
    for (const name of ['bids', 'servicerequests', 'users']) await db.collection(name).dropIndexes();
    const person = { passwordHash: await bcrypt.hash('old-pass', 4), createdAt: old, updatedAt: old, refreshTokenHash: 'x' };
    await db.collection('users').insertMany([
      { _id: admin, ...person, name: 'Boss', email: 'boss@example.com', phone: '+92-300-1111111', role: 'ADMIN', isApproved: true },
      { _id: customer, ...person, name: 'Old Customer', email: 'old@example.com', phone: '0300-2222222', role: 'CUSTOMER' },
      { _id: mechanic, ...person, name: 'Old Mechanic', email: 'oldm@example.com', phone: 'unknown', role: 'MECHANIC', isApproved: true, avgRating: 4.8, totalReviews: 42 },
    ]);
    await db.collection('vehicles').insertOne({ _id: car, userId: customer, make: 'Suzuki', model: 'Mehran', year: 2010, licensePlate: 'LXX-1', createdAt: old });
    const request = { customerId: customer, vehicleId: car, serviceCategory: 'BRAKE_SERVICE', description: 'Old', createdAt: old, updatedAt: old };
    await db.collection('servicerequests').insertMany([
      { _id: done, ...request, status: 'COMPLETED', assignedMechanicId: mechanic, estimatedCost: 900, finalCost: 950 },
      { _id: booked, ...request, status: 'ASSIGNED', assignedMechanicId: mechanic, estimatedCost: 700 },
      { _id: open, ...request, status: 'BIDDING' },
    ]);
    const bid = { mechanicId: mechanic, laborCost: 900, totalCost: 900, estimatedArrivalMinutes: 10, createdAt: old, updatedAt: old };
    await db.collection('bids').insertMany([
      { _id: oid(), requestId: done, ...bid, status: 'ACCEPTED' },
      { _id: oid(), requestId: open, ...bid, status: 'PENDING' },
      { _id: oid(), requestId: open, ...bid, status: 'REJECTED', createdAt: new Date('2024-12-01') },
    ]);
    await db.collection('migrations').deleteMany({});

    const { runMigrations } = await import('../src/migrations.js');
    await runMigrations();
    await runMigrations(); // a second start changes nothing
    await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()));

    const login = async (email: string) => {
      const session = await new Person(server.url).ok('POST', '/auth/login', { email, password: 'old-pass' });
      return new Person(server.url, session.token, session.user.id, email);
    };
    const boss = await login('boss@example.com');
    assert.equal((await boss.ok('GET', '/admin/me')).adminRole, 'SUPER_ADMIN');
    const owner = await login('old@example.com');
    assert.equal((await owner.ok('GET', '/auth/profile')).phone, '+923002222222');
    assert.equal((await owner.ok('GET', '/vehicles'))[0].isDefault, true);
    const { requests } = await owner.ok('GET', '/requests');
    const byId = Object.fromEntries(requests.map((r: any) => [r.id, r]));
    assert.equal(requests.length, 3);
    assert.ok(requests.every((r: any) => /^AA-\d+$/.test(r.requestNumber)));
    assert.deepEqual([byId[done.toString()].status, byId[done.toString()].agreedPrice], ['CLOSED', 950]);
    assert.match((await owner.ok('GET', `/requests/${booked}`)).startCode, /^\d{4}$/);

    const worker = await login('oldm@example.com');
    const profile = await worker.ok('GET', '/auth/profile');
    assert.deepEqual(
      [profile.verificationStatus, profile.avgRating, profile.totalReviews, profile.activeJobs],
      ['VERIFIED', 0, 0, 1]
    );
    await worker.ok('PATCH', `/requests/${booked}/status`, { status: 'CONFIRMED' }); // the old booking goes on
    assert.equal(await db.collection('bids').countDocuments(), 2);
    assert.equal(await db.collection('bids_archive').countDocuments(), 1);
    await owner.ok('POST', '/reviews', { requestId: done.toString(), rating: 5 });
  });

  it('stops password guessing', async () => {
    const guesser = new Person(server.url);
    const guess = () => guesser.call('POST', '/auth/login', { email: 'victim@example.com', password: 'guess' });
    for (let i = 0; i < 10; i++) assert.equal((await guess()).status, 401);
    assert.equal((await guess()).status, 429);
  });
});

describe('charts', () => {
  it('names periods like the database and counts empty ones', async () => {
    const { periodName } = await import('../src/services/overview.service.js');
    // Late evening in UTC is already the next day in Pakistan
    assert.equal(periodName(new Date('2026-12-07T20:00:00Z'), 'day'), '2026-12-08');
    assert.equal(periodName(new Date('2026-12-08T07:00:00Z'), 'week'), '2026-W50');
    assert.equal(periodName(new Date('2027-01-02T07:00:00Z'), 'week'), '2026-W53');
    assert.equal(periodName(new Date('2026-12-08T07:00:00Z'), 'month'), '2026-12');
  });
});
