import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { approvedMechanic, newRequest, offer, Person, register } from './helpers.js';

/** A mechanic can pass on a request: it leaves their list only, and stays open for the others. */
describe('mechanic declines a request', () => {
  let server: { url: string; stop: () => Promise<void> };
  let admin: Person;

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

  it('staff may approve a new mechanic before any documents are sent', async () => {
    const usman = await register(server.url, 'Usman Ali', 'MECHANIC');
    await usman.fails(403, 'PATCH', '/auth/availability', { isAvailable: true });
    await admin.ok('PATCH', `/admin/mechanics/${usman.id}/verification`, { decision: 'APPROVE' });
    await admin.fails(409, 'PATCH', `/admin/mechanics/${usman.id}/verification`, { decision: 'APPROVE' });
    assert.equal((await usman.ok('GET', '/auth/profile')).verificationStatus, 'VERIFIED');
    await usman.ok('PATCH', '/auth/availability', { isAvailable: true });
    await usman.ok('PATCH', '/auth/availability', { isAvailable: false });
  });

  it('an old mechanic account without the approval field waits for staff, who can approve it', async () => {
    const { UserModel } = await import('../src/models/user.model.js');
    const old = await register(server.url, 'Alex Ramirez', 'MECHANIC');
    await UserModel.collection.updateOne({ _id: new (await import('mongoose')).default.Types.ObjectId(old.id) }, { $unset: { isApproved: 1 } });
    await old.fails(403, 'GET', '/requests');
    assert.equal((await admin.ok('GET', `/admin/people/${old.id}`)).user.isApproved, false);
    await admin.ok('PATCH', `/admin/mechanics/${old.id}/verification`, { decision: 'APPROVE' });
    await old.ok('GET', '/requests');
  });

  it('hides the request from that mechanic only', async () => {
    const ali = await register(server.url, 'Ali Khan', 'CUSTOMER');
    const tariq = await approvedMechanic(server.url, admin, 'Tariq Mahmood');
    const sana = await approvedMechanic(server.url, admin, 'Sana Ullah');
    const request = await ali.ok('POST', '/requests', newRequest({ coordinates: [74.3, 31.48] }));
    const ids = async (p: Person) => (await p.ok('GET', '/requests')).requests.map((r: any) => String(r.id ?? r._id));

    assert.ok((await ids(tariq)).includes(String(request.id ?? request._id)));
    await ali.fails(403, 'POST', `/requests/${request._id ?? request.id}/decline`);
    await tariq.ok('POST', `/requests/${request._id ?? request.id}/decline`);
    assert.ok(!(await ids(tariq)).includes(String(request.id ?? request._id)));
    assert.ok((await ids(sana)).includes(String(request.id ?? request._id)));

    // With a live offer the mechanic withdraws it first
    await sana.ok('POST', '/bids', offer(String(request._id ?? request.id), 3000));
    await sana.fails(409, 'POST', `/requests/${request._id ?? request.id}/decline`);
    // The customer never sees who declined
    const own = await ali.ok('GET', `/requests/${request._id ?? request.id}`);
    assert.equal(JSON.stringify(own).includes('declinedByMechanicIds'), false);
  });
});
