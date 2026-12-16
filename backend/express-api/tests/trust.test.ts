import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { approvedMechanic, HOME, Person, register } from './helpers.js';

/** Mechanic badges, the repair warranty and the work gallery. */
describe('trust and warranty', () => {
  let server: { url: string; stop: () => Promise<void> };
  let admin: Person;
  let jobs = 0;

  before(async () => {
    const { startServer } = await import('../src/startServer.js');
    server = await startServer(0);
    const { UserModel } = await import('../src/models/user.model.js');
    const { hashPassword } = await import('../src/services/auth.service.js');
    await UserModel.create({
      name: 'Chief', email: 'chief@example.com', phone: '+923009999999', role: 'ADMIN', adminRole: 'SUPER_ADMIN',
      passwordHash: await hashPassword('admin-pass-123'),
    });
    const session = await new Person(server.url).ok('POST', '/auth/login', { email: 'chief@example.com', password: 'admin-pass-123' });
    admin = new Person(server.url, session.token, session.user.id);
  });
  after(() => server?.stop());

  /** A repair paid [daysAgo] days ago. */
  async function paidJob(customer: Person, mechanic: Person, daysAgo: number, extra: Record<string, unknown> = {}) {
    const { ServiceRequestModel } = await import('../src/models/serviceRequest.model.js');
    const at = new Date(Date.now() - daysAgo * 86_400_000);
    const request = await ServiceRequestModel.create({
      customerId: customer.id, vehicleId: customer.id, assignedMechanicId: mechanic.id, serviceCategory: 'BRAKE_SERVICE',
      carModelName: '2019 Toyota Corolla', description: 'Brakes squeak', address: 'Johar Town, Lahore',
      location: { type: 'Point', coordinates: HOME }, status: 'CLOSED', agreedPrice: 5000, completedAt: at,
      requestNumber: `TRUST-${++jobs}`, statusHistory: [{ status: 'CLOSED', at }], ...extra,
    });
    return String(request._id);
  }

  it('gives a database from before the warranty the default warranty days', async () => {
    const { PlatformSettingsModel } = await import('../src/models/platformSettings.model.js');
    await PlatformSettingsModel.collection.updateOne({ _id: 'platform' as any }, { $unset: { warrantyDays: '' } }, { upsert: true });
    const config = await new Person(server.url).ok('GET', '/config');
    assert.equal(config.warrantyDays, 7);
  });

  it('lets the customer claim the warranty once, and the mechanic fix it', async () => {
    const ali = await register(server.url, 'Ali Warranty', 'CUSTOMER');
    const sara = await register(server.url, 'Sara Other', 'CUSTOMER');
    const tariq = await approvedMechanic(server.url, admin, 'Tariq Warranty');
    const id = await paidJob(ali, tariq, 2);

    const view = await ali.ok('GET', `/requests/${id}`);
    assert.ok(new Date(view.warrantyUntil) > new Date(), 'a 7-day warranty is shown');
    assert.deepEqual(view.assignedMechanicId.badges, ['VERIFIED']);

    const photo = (await ali.upload('COMPLAINT')).data.id;
    await sara.fails(404, 'POST', `/requests/${id}/warranty`, { description: 'The squeak came back again' });
    await ali.fails(400, 'POST', `/requests/${id}/warranty`, { description: 'short' });
    await ali.ok('POST', `/requests/${id}/warranty`, { description: 'The squeak came back again', photoIds: [photo] });
    await ali.fails(409, 'POST', `/requests/${id}/warranty`, { description: 'The squeak came back again' });

    // The mechanic is told, can open the photo, and fixes it; only staff can turn a claim down
    const notes = await tariq.ok('GET', '/notifications');
    assert.ok(JSON.stringify(notes).includes('Warranty claim'));
    assert.equal((await tariq.download(photo)).status, 200);
    await tariq.fails(403, 'PATCH', `/requests/${id}/warranty`, { status: 'REJECTED', note: 'No' });
    await tariq.ok('PATCH', `/requests/${id}/warranty`, { status: 'FIXED', note: 'Pads seated again' });
    assert.equal((await ali.ok('GET', `/requests/${id}`)).warrantyClaim.status, 'FIXED');
    await tariq.fails(409, 'PATCH', `/requests/${id}/warranty`, { status: 'FIXED' });

    const list = await admin.ok('GET', '/admin/warranty-claims');
    assert.ok(list.claims.some((claim: any) => String(claim._id) === id));
  });

  it('refuses a claim after the warranty days and when staff switched it off', async () => {
    const ali = await register(server.url, 'Ali Late', 'CUSTOMER');
    const tariq = await approvedMechanic(server.url, admin, 'Tariq Late');
    const old = await paidJob(ali, tariq, 10);
    await ali.fails(409, 'POST', `/requests/${old}/warranty`, { description: 'The squeak came back again' });

    await admin.ok('PATCH', '/admin/settings', { warrantyDays: 0 });
    const fresh = await paidJob(ali, tariq, 1);
    assert.equal((await ali.ok('GET', `/requests/${fresh}`)).warrantyUntil, null);
    await ali.fails(409, 'POST', `/requests/${fresh}/warranty`, { description: 'The squeak came back again' });
    await admin.ok('PATCH', '/admin/settings', { warrantyDays: 7 });
  });

  it('shows a finished job in the gallery only when the mechanic chooses to', async () => {
    const ali = await register(server.url, 'Ali Gallery', 'CUSTOMER');
    const zara = await register(server.url, 'Zara Viewer', 'CUSTOMER');
    const tariq = await approvedMechanic(server.url, admin, 'Tariq Gallery');
    const [before, after] = [(await tariq.upload('JOB')).data.id, (await tariq.upload('JOB')).data.id];
    const id = await paidJob(ali, tariq, 3, { beforePhotoIds: [before], afterPhotoIds: [after] });
    const bare = await paidJob(ali, tariq, 3);

    assert.equal((await zara.download(after)).status, 404);
    await tariq.fails(409, 'PATCH', `/requests/${bare}/showcase`, { show: true });
    await zara.fails(403, 'PATCH', `/requests/${id}/showcase`, { show: true });
    await tariq.ok('PATCH', `/requests/${id}/showcase`, { show: true });

    const profile = await zara.ok('GET', `/auth/mechanics/${tariq.id}`);
    assert.equal(profile.gallery.length, 1);
    assert.equal(String(profile.gallery[0].after), after);
    assert.ok(Array.isArray(profile.mechanic.badges));
    assert.equal((await zara.download(after)).status, 200);

    await tariq.ok('PATCH', `/requests/${id}/showcase`, { show: false });
    assert.equal((await zara.download(after)).status, 404);
  });
});
