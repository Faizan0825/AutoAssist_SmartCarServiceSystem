import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { approvedMechanic, HOME, newRequest, offer, Person, register } from './helpers.js';

/** The admin analytics page: funnel, answer speed, busy hours, heat map, best mechanics, ratings. */
describe('admin analytics', () => {
  let server: { url: string; stop: () => Promise<void> };
  let admin: Person;

  before(async () => {
    const { startServer } = await import('../src/startServer.js');
    server = await startServer(0);
    const { UserModel } = await import('../src/models/user.model.js');
    const { hashPassword } = await import('../src/services/auth.service.js');
    await UserModel.create({
      name: 'Chief', email: 'chief.analytics@example.com', phone: '+923009999998', role: 'ADMIN', adminRole: 'SUPER_ADMIN',
      passwordHash: await hashPassword('admin-pass-123'),
    });
    const session = await new Person(server.url).ok('POST', '/auth/login', { email: 'chief.analytics@example.com', password: 'admin-pass-123' });
    admin = new Person(server.url, session.token, session.user.id);
  });
  after(() => server?.stop());

  it('counts the steps from request to paid repair and ranks the mechanics', async () => {
    const ali = await register(server.url, 'Ali Analytics', 'CUSTOMER');
    const tariq = await approvedMechanic(server.url, admin, 'Tariq Analytics');
    const { ServiceRequestModel } = await import('../src/models/serviceRequest.model.js');

    // One request through the API gets an offer; one paid repair is written straight to the database
    const open = await ali.ok('POST', '/requests', newRequest());
    await tariq.ok('POST', '/bids', offer(open._id, 3000));
    const bookedAt = new Date(Date.now() - 3 * 3_600_000);
    await ServiceRequestModel.create({
      customerId: ali.id, vehicleId: ali.id, assignedMechanicId: tariq.id, serviceCategory: 'AC_REPAIR',
      carModelName: '2018 Honda City', description: 'AC blows warm air', address: 'Johar Town, Lahore',
      location: { type: 'Point', coordinates: HOME }, status: 'CLOSED', agreedPrice: 6500, bookedAt,
      completedAt: new Date(bookedAt.getTime() + 90 * 60_000), requestNumber: 'ANALYTICS-1', statusHistory: [{ status: 'CLOSED', at: new Date() }],
    });

    const data = await admin.ok('GET', '/admin/analytics');
    const step = (name: string) => data.funnel.find((row: any) => row.step === name).count;
    assert.equal(step('REQUESTED'), 2);
    assert.equal(step('GOT_OFFERS'), 1);
    assert.equal(step('BOOKED'), 1);
    assert.equal(step('PAID'), 1);
    assert.equal(data.speed.repairMinutes, 90);
    assert.ok(data.speed.firstOfferMinutes >= 0);

    assert.equal(data.hours.length, 7);
    assert.equal(data.hours.flat().reduce((a: number, b: number) => a + b, 0), 2);
    assert.deepEqual(data.heat[0], { lat: 31.47, lng: 74.27, requests: 2, emergencies: 0 });

    assert.equal(data.topMechanics[0].name, 'Tariq Analytics');
    assert.equal(data.topMechanics[0].jobs, 1);
    assert.equal(data.topMechanics[0].earned, 6500);
    assert.equal(data.satisfaction.warrantyRate, 0);
  });

  it('is only for staff who may read the overview', async () => {
    const ali = await register(server.url, 'Ali Curious', 'CUSTOMER');
    await ali.fails(403, 'GET', '/admin/analytics');
  });
});
