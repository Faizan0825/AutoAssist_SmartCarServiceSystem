import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { io, Socket } from 'socket.io-client';
import { application, approvedMechanic, JPEG, newPhone, newRequest, offer, Person, register } from './helpers.js';

/** The 23 scenarios of the upgrade instructions: 2 customers, 3 mechanics and 1 administrator. */
describe('AutoAssist marketplace', () => {
  let server: { url: string; stop: () => Promise<void> };
  let nobody: Person;
  let admin: Person;
  let ali: Person;
  let sara: Person;
  let tariq: Person;
  let sana: Person;
  let bilal: Person;
  let models: any;
  const sockets: Socket[] = [];

  const listen = async (person: Person) => {
    const socket = io(server.url, { auth: { token: person.token }, transports: ['websocket'] });
    sockets.push(socket);
    const events: { name: string; data: any }[] = [];
    socket.onAny((name, data) => events.push({ name, data }));
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    return { socket, events, has: (name: string) => events.some((event) => event.name === name) };
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

  before(async () => {
    const { startServer } = await import('../src/startServer.js');
    server = await startServer(0);
    nobody = new Person(server.url);
    const { UserModel } = await import('../src/models/user.model.js');
    const { ServiceRequestModel } = await import('../src/models/serviceRequest.model.js');
    const { PaymentModel } = await import('../src/models/payment.model.js');
    const { BidModel } = await import('../src/models/bid.model.js');
    const { hashPassword } = await import('../src/services/auth.service.js');
    models = { UserModel, ServiceRequestModel, PaymentModel, BidModel };
    await UserModel.create({
      name: 'Chief', email: 'chief@example.com', phone: '+923009999999', role: 'ADMIN', adminRole: 'SUPER_ADMIN',
      passwordHash: await hashPassword('admin-pass-123'),
    });
    const session = await nobody.ok('POST', '/auth/login', { email: 'chief@example.com', password: 'admin-pass-123' });
    admin = new Person(server.url, session.token, session.user.id, 'chief@example.com');
  });

  after(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await server?.stop();
  });

  it('1. a customer registers and signs in with email', async () => {
    ali = await register(server.url, 'Ali Khan', 'CUSTOMER');
    sara = await register(server.url, 'Sara Malik', 'CUSTOMER');
    const session = await nobody.ok('POST', '/auth/login', { email: 'ALI.khan@example.com', password: 'secret-pass-1' });
    assert.equal(session.user.role, 'CUSTOMER');
    assert.equal(session.user.passwordHash, undefined);
    await nobody.fails(401, 'POST', '/auth/login', { email: ali.email, password: 'wrong' });

    const base = { name: 'Copy', password: 'secret-pass-1', phone: newPhone(), acceptedTerms: true };
    await nobody.fails(409, 'POST', '/auth/register', { ...base, email: ali.email });
    const { phone } = await ali.ok('GET', '/auth/profile');
    assert.match(phone, /^\+923\d{9}$/);
    await nobody.fails(409, 'POST', '/auth/register', { ...base, email: 'other@example.com', phone });
    await nobody.fails(400, 'POST', '/auth/register', { ...base, email: 'other@example.com', acceptedTerms: false });
    await nobody.fails(400, 'POST', '/auth/register', { ...base, email: 'evil@example.com', role: 'ADMIN' });
  });

  it('1b. codes confirm the email and phone, and reset the password', async () => {
    const { devCode } = await ali.ok('POST', '/auth/verification-code', { channel: 'SMS' });
    await ali.fails(429, 'POST', '/auth/verification-code', { channel: 'SMS' });
    await ali.fails(400, 'POST', '/auth/verify', { channel: 'SMS', code: devCode === '000000' ? '000001' : '000000' });
    assert.equal((await ali.ok('POST', '/auth/verify', { channel: 'SMS', code: devCode })).phoneVerified, true);
    await ali.fails(400, 'POST', '/auth/verify', { channel: 'SMS', code: devCode });

    const { devCode: emailCode } = await sara.ok('POST', '/auth/verification-code', { channel: 'EMAIL' });
    const wrong = emailCode === '000000' ? '000001' : '000000';
    for (let i = 0; i < 5; i++) await sara.fails(400, 'POST', '/auth/verify', { channel: 'EMAIL', code: wrong });
    await sara.fails(400, 'POST', '/auth/verify', { channel: 'EMAIL', code: emailCode });

    assert.deepEqual(await nobody.ok('POST', '/auth/forgot-password', { email: 'unknown@example.com' }), {});
    const { devCode: token } = await nobody.ok('POST', '/auth/forgot-password', { email: sara.email });
    await nobody.ok('POST', '/auth/reset-password', { email: sara.email, token, newPassword: 'another-pass-2' });
    await sara.fails(401, 'GET', '/auth/profile'); // signed out everywhere
    await nobody.fails(401, 'POST', '/auth/login', { email: sara.email, password: 'secret-pass-1' });
    sara.token = (await nobody.ok('POST', '/auth/login', { email: sara.email, password: 'another-pass-2' })).token;
  });

  it('1c. sessions: two devices, rotation and signing out', async () => {
    const login = () => nobody.ok('POST', '/auth/login', { email: ali.email, password: 'secret-pass-1' });
    const [first, second] = [await login(), await login()];
    const renewed = await nobody.ok('POST', '/auth/refresh', { refreshToken: first.refreshToken });
    await nobody.fails(401, 'POST', '/auth/refresh', { refreshToken: first.refreshToken });
    await new Person(server.url, renewed.token).ok('POST', '/auth/logout');
    await new Person(server.url, renewed.token).fails(401, 'GET', '/auth/profile');
    await new Person(server.url, second.token).ok('GET', '/auth/profile');
  });

  it('2. Google sign-in: new person, returning person, and an address registered by somebody else', async () => {
    await nobody.fails(503, 'POST', '/auth/google', { idToken: 'x' }); // no client ID is configured
    const { google } = await import('../src/services/auth.service.js');
    const real = google.verify;
    google.verify = async (token: string) => JSON.parse(token);
    try {
      const idToken = JSON.stringify({ sub: 'g1', email: 'new.person@example.com', name: 'New Person' });
      const first = await nobody.ok('POST', '/auth/google', { idToken });
      assert.equal(first.needsProfile, true);
      assert.equal(first.token, undefined);
      const details = { role: 'CUSTOMER', phone: newPhone(), acceptedTerms: true };
      await nobody.fails(400, 'POST', '/auth/google', { idToken, ...details, role: 'ADMIN' });
      const created = await nobody.ok('POST', '/auth/google', { idToken, ...details });
      const again = await nobody.ok('POST', '/auth/google', { idToken });
      assert.equal(again.user.id, created.user.id);

      const squatter = await register(server.url, 'Squat Ter', 'CUSTOMER');
      const owner = await nobody.ok('POST', '/auth/google', {
        idToken: JSON.stringify({ sub: 'g2', email: squatter.email, name: 'Owner' }),
      });
      assert.equal(owner.user.id, squatter.id);
      await squatter.fails(401, 'GET', '/auth/profile');
      await nobody.fails(401, 'POST', '/auth/login', { email: squatter.email, password: 'secret-pass-1' });

      await nobody.fails(403, 'POST', '/auth/google', {
        idToken: JSON.stringify({ sub: 'g3', email: admin.email, name: 'Chief' }),
      });
    } finally {
      google.verify = real;
    }
  });

  it('3. a mechanic applies and staff approve', async () => {
    const applicant = await register(server.url, 'Tariq Mahmood', 'MECHANIC');
    await applicant.fails(403, 'GET', '/requests');
    await applicant.fails(403, 'PATCH', '/auth/availability', { isAvailable: true });
    await admin.fails(409, 'PATCH', `/admin/mechanics/${applicant.id}/verification`, { decision: 'APPROVE' });
    const form = await application(applicant);
    await applicant.fails(400, 'POST', '/auth/mechanic-verification', { ...form, documents: [] });
    for (const missing of ['WORKSHOP_PHOTO', 'CNIC_SELFIE']) {
      await applicant.fails(400, 'POST', '/auth/mechanic-verification', {
        ...form, documents: form.documents.filter((d: any) => d.kind !== missing),
      });
    }
    assert.equal((await applicant.ok('POST', '/auth/mechanic-verification', form)).verificationStatus, 'PENDING');

    // Identity documents: only the owner and the people who verify
    const documentId = form.documents[0].fileId;
    assert.equal((await ali.download(documentId)).status, 404);
    assert.equal((await applicant.download(documentId)).status, 200);
    assert.equal((await admin.download(documentId)).status, 200);

    await admin.fails(400, 'PATCH', `/admin/mechanics/${applicant.id}/verification`, { decision: 'REJECT' });
    await admin.ok('PATCH', `/admin/mechanics/${applicant.id}/verification`, {
      decision: 'REQUEST_DOCUMENTS', reason: 'The photo of the CNIC is not sharp',
    });
    assert.match((await applicant.ok('GET', '/auth/profile')).verificationNote, /not sharp/);
    await applicant.ok('POST', '/auth/mechanic-verification', await application(applicant));
    assert.equal((await applicant.download(documentId)).status, 404); // replaced documents are deleted
    await admin.ok('PATCH', `/admin/mechanics/${applicant.id}/verification`, { decision: 'APPROVE' });
    await applicant.ok('PATCH', '/auth/availability', { isAvailable: true });
    await applicant.fails(409, 'POST', '/auth/mechanic-verification', await application(applicant));
    tariq = applicant;
    sana = await approvedMechanic(server.url, admin, 'Sana Khan');
    bilal = await approvedMechanic(server.url, admin, 'Bilal Ahmed');
  });

  let carId: string;
  let requestId: string;
  it('4. the customer adds a car and sends a request with a photo', async () => {
    const photo = await ali.upload('VEHICLE');
    const car = await ali.ok('POST', '/vehicles', {
      make: 'Honda', model: 'Civic', year: 2020, licensePlate: 'abc-123', transmission: 'AUTOMATIC', photoId: photo.data.id,
    });
    assert.equal(car.isDefault, true);
    assert.equal(car.licensePlate, 'ABC-123');
    await ali.fails(409, 'POST', '/vehicles', { make: 'Honda', model: 'City', year: 2018, licensePlate: 'ABC-123' });
    const second = await ali.ok('POST', '/vehicles', { make: 'Suzuki', model: 'Alto', year: 2021, licensePlate: 'XYZ-9', isDefault: true });
    await ali.ok('DELETE', `/vehicles/${second.id}`);
    assert.deepEqual((await ali.ok('GET', '/vehicles')).map((v: any) => [v.id, v.isDefault]), [[car.id, true]]);
    await sara.fails(404, 'PATCH', `/vehicles/${car.id}`, { year: 1999 });
    carId = car.id;

    const requestPhoto = await ali.upload('REQUEST');
    await sara.fails(400, 'POST', '/requests', newRequest({ attachmentIds: [requestPhoto.data.id] }));
    await ali.fails(400, 'POST', '/requests', newRequest({ vehicleId: carId, serviceCategory: 'NONSENSE' }));
    await ali.fails(400, 'POST', '/requests', newRequest({ vehicleId: carId, coordinates: [10, 50] }));
    const mechanicEvents = await Promise.all([tariq, sana, bilal].map(listen));
    const request = await ali.ok('POST', '/requests', newRequest({ vehicleId: carId, attachmentIds: [requestPhoto.data.id] }));
    requestId = request.id;
    assert.match(request.requestNumber, /^AA-\d{6}$/);
    assert.equal(request.mechanicsNotified, 3);

    // 5. Multiple mechanics receive the same request
    await settle();
    for (const events of mechanicEvents) assert.ok(events.has('new_bidding_request') && events.has('notification'));
  });

  it('5. mechanics see the request without the address, phone number or place of the photo', async () => {
    for (const mechanic of [tariq, sana, bilal]) {
      const { requests } = await mechanic.ok('GET', '/requests');
      assert.deepEqual(requests.map((r: any) => r.id), [requestId]);
    }
    const view = await tariq.ok('GET', `/requests/${requestId}`);
    const text = JSON.stringify(view);
    for (const secret of ['Street 4', 'House 12', 'mosque', '1234567', 'ali.khan', 'ABC-123', 'Khan', '31.4697']) {
      assert.ok(!text.includes(secret), `"${secret}" is visible before booking`);
    }
    assert.equal(view.customerId.name, 'Ali');
    assert.equal(view.startCode, undefined);
    assert.ok(view.distanceKm > 0);
    const photo = await tariq.download(view.attachmentIds[0]);
    assert.equal(photo.type, 'image/jpeg');
    assert.ok(!photo.data.includes('GPS'));
    assert.ok(photo.data.includes(Buffer.from('011200030000000100060000', 'hex'))); // still rotated correctly
    assert.ok(photo.data.length < JPEG.length);
  });

  let offers: Record<'tariq' | 'sana' | 'bilal', any>;
  it('6–8. one mechanic accepts the price, others send their own, and the customer sees all of them live', async () => {
    const customer = await listen(ali);
    await ali.fails(403, 'POST', '/bids', offer(requestId, 100));
    offers = {
      tariq: await tariq.ok('POST', '/bids', offer(requestId, 0, { acceptCustomerBudget: true })),
      sana: await sana.ok('POST', '/bids', offer(requestId, 3000, { partsCost: 3500, inspectionFee: 500, totalCost: 1, note: 'Call 0321-7654321' })),
      bilal: await bilal.ok('POST', '/bids', offer(requestId, 4200, { estimatedArrivalMinutes: 60 })),
    };
    assert.equal(offers.tariq.totalCost, 5000);
    assert.equal(offers.sana.totalCost, 7000); // added up by the server
    assert.ok(!offers.sana.note.includes('7654321'));
    await tariq.fails(409, 'POST', '/bids', offer(requestId, 1));
    await settle();
    assert.equal(customer.events.filter((event) => event.name === 'bid_received').length, 3);

    const list = await ali.ok('GET', `/bids/request/${requestId}`);
    assert.equal(list.length, 3);
    assert.ok(list.every((bid: any) => bid.mechanicId.name && !bid.mechanicId.phone && !bid.mechanicId.location && bid.distanceKm > 0));
    assert.ok(list.some((bid: any) => bid.recommendationLabel === 'Best Match'));
    assert.equal((await tariq.ok('GET', `/bids/request/${requestId}`)).length, 1); // only their own
    await sara.fails(404, 'GET', `/bids/request/${requestId}`);
    await sara.fails(404, 'GET', `/requests/${requestId}`);
  });

  it('9. counter-offers are structured and both sides must agree', async () => {
    const path = `/bids/${offers.sana.id}`;
    await sara.fails(404, 'POST', `${path}/counter`, { amount: 10 });
    await ali.ok('POST', `${path}/counter`, { amount: 6000, note: 'Is this possible?' });
    const unchanged = (await ali.ok('GET', `/bids/request/${requestId}`)).find((bid: any) => bid.id === offers.sana.id);
    assert.deepEqual([unchanged.totalCost, unchanged.counterAmount], [7000, 6000]);
    await bilal.fails(404, 'POST', `${path}/counter/answer`, { accept: true, amount: 6000 });
    await sana.fails(409, 'POST', `${path}/counter/answer`, { accept: true, amount: 5900 });
    const agreed = await sana.ok('POST', `${path}/counter/answer`, { accept: true, amount: 6000 });
    assert.deepEqual([agreed.totalCost, agreed.laborCost, agreed.partsCost], [6000, 2000, 3500]);
    assert.deepEqual(agreed.negotiation.map((step: any) => step.action), ['OFFER', 'COUNTER', 'ACCEPT_COUNTER']);

    // Changing, withdrawing and sending again
    const edited = await bilal.ok('PATCH', `/bids/${offers.bilal.id}`, { laborCost: 4400, estimatedArrivalMinutes: 30 });
    assert.equal(edited.totalCost, 4400);
    await bilal.ok('POST', `/bids/${offers.bilal.id}/withdraw`);
    await ali.fails(409, 'POST', '/bids/accept', { bidId: offers.bilal.id });
    await bilal.ok('POST', '/bids', offer(requestId, 4500));
    await ali.ok('PATCH', `/bids/${offers.tariq.id}/reject`);
    await tariq.ok('POST', '/bids', offer(requestId, 4800));
  });

  it('13. a mechanic receives requests of several customers', async () => {
    const other = await sara.ok('POST', '/requests', newRequest({ description: 'Engine is hot', serviceCategory: 'ENGINE_DIAGNOSTIC' }));
    const { requests } = await tariq.ok('GET', '/requests');
    assert.equal(requests.length, 2);
    const ac = await sara.ok('POST', '/requests', newRequest({ description: 'AC is warm', serviceCategory: 'AC_SERVICE' }));
    assert.equal(ac.mechanicsNotified, 0); // nobody here repairs air conditioning
    await tariq.fails(404, 'GET', `/requests/${ac.id}`);
    await tariq.fails(403, 'POST', '/bids', offer(ac.id, 100));
    await sara.ok('PATCH', `/requests/${ac.id}/cancel`);
    await sara.ok('PATCH', `/requests/${other.id}/cancel`);
  });

  it('14a. before booking only offers and their customer can chat, without phone numbers', async () => {
    const conversationId = `req_${requestId}_${sana.id}`;
    const message = await ali.ok('POST', '/chat', { conversationId, text: 'Original parts? My number is 0300 1234567' });
    assert.equal(message.receiverId._id, sana.id);
    assert.ok(!message.text.includes('1234567'));
    await ali.fails(403, 'POST', '/chat', { conversationId, coordinates: [74, 31] });
    for (const stranger of [sara, bilal, tariq]) {
      await stranger.fails(404, 'GET', `/chat/${conversationId}`);
      await stranger.fails(404, 'POST', '/chat', { conversationId, text: 'Hello' });
    }
    await admin.fails(403, 'GET', `/chat/${conversationId}`);
    const eavesdropper = await listen(bilal);
    eavesdropper.socket.emit('join_chat', conversationId);
    eavesdropper.socket.emit('join_request', requestId);
    await settle();
    await sana.ok('POST', '/chat', { conversationId, text: 'Yes, original' });
    await settle();
    assert.ok(!eavesdropper.has('new_message'));
  });

  it('10–12. the customer books one mechanic; other offers close; nothing can be booked twice', async () => {
    await sara.fails(404, 'POST', '/bids/accept', { bidId: offers.sana.id });
    await ali.fails(409, 'POST', '/bids/accept', { bidId: offers.sana.id, expectedTotal: 5500 });
    const bids = await ali.ok('GET', `/bids/request/${requestId}`);
    const attempts = await Promise.all(
      [...bids, ...bids, ...bids].map((bid: any) => ali.call('POST', '/bids/accept', { bidId: bid.id, expectedTotal: bid.totalCost }))
    );
    assert.equal(attempts.filter((reply) => reply.status === 200).length, 1);
    assert.ok(attempts.every((reply) => [200, 409].includes(reply.status)));
    const stored = await models.BidModel.find({ requestId }).lean();
    assert.deepEqual(stored.map((bid: any) => bid.status).sort(), ['ACCEPTED', 'NOT_SELECTED', 'NOT_SELECTED']);
    const busy = await models.UserModel.find({ role: 'MECHANIC', activeJobs: { $gt: 0 } }).lean();
    assert.deepEqual(busy.map((m: any) => m.activeJobs), [1]);

    // The rest of the test goes on with the mechanic who won
    const winner = busy[0]._id.toString();
    const all = [tariq, sana, bilal];
    [tariq, sana, bilal] = [...all.filter((m) => m.id === winner), ...all.filter((m) => m.id !== winner)];
    await sana.fails(409, 'POST', '/bids', offer(requestId, 1));
    const mine = await sana.ok('GET', '/bids/my');
    assert.equal(mine[0].status, 'NOT_SELECTED');
    assert.ok(!JSON.stringify(mine).includes('Street 4'));
  });

  it('14b. after booking both sides see the contact details and can share photos and places', async () => {
    const forMechanic = await tariq.ok('GET', `/requests/${requestId}`);
    assert.ok(forMechanic.customerId.phone && forMechanic.address.includes('Street 4') && forMechanic.landmark);
    assert.equal(forMechanic.startCode, undefined);
    const forCustomer = await ali.ok('GET', `/requests/${requestId}`);
    assert.ok(forCustomer.assignedMechanicId.phone);
    assert.match(forCustomer.startCode, /^\d{4}$/);
    const list = await ali.ok('GET', '/requests');
    assert.ok(!JSON.stringify(list).includes('commissionSettled'));

    const conversationId = `req_${requestId}_${tariq.id}`;
    const reader = await listen(tariq);
    const photo = await ali.upload('CHAT');
    await ali.ok('POST', '/chat', { conversationId, fileId: photo.data.id });
    await ali.ok('POST', '/chat', { conversationId, text: 'I am here: 0300 1234567', coordinates: [74.27, 31.47] });
    assert.equal((await tariq.download(photo.data.id)).status, 200);
    assert.equal((await sana.download(photo.data.id)).status, 404);
    const [conversation] = await tariq.ok('GET', '/chat/conversations');
    assert.ok(conversation.unread >= 2);
    const messages = await tariq.ok('GET', `/chat/${conversationId}`);
    assert.ok(messages.at(-1).text.includes('1234567'));
    assert.equal((await tariq.ok('GET', '/chat/conversations'))[0].unread, 0);
    await settle();
    assert.ok(reader.has('new_message'));

    await tariq.ok('PUT', `/auth/blocks/${ali.id}`);
    await ali.fails(403, 'POST', '/chat', { conversationId, text: 'Hello?' });
    await tariq.ok('DELETE', `/auth/blocks/${ali.id}`);
  });

  it('15. the mechanic updates the status step by step, and the place is shared only on the way', async () => {
    const path = `/requests/${requestId}`;
    const step = (status: string, startCode?: string) => tariq.ok('PATCH', `${path}/status`, { status, startCode });
    await sana.fails(404, 'PATCH', `${path}/status`, { status: 'CONFIRMED' });
    await ali.fails(403, 'PATCH', `${path}/status`, { status: 'COMPLETED' });
    await tariq.fails(409, 'PATCH', `${path}/status`, { status: 'COMPLETED' });
    await step('CONFIRMED');
    await tariq.fails(409, 'PATCH', `${path}/location`, { coordinates: [74.3, 31.5] });
    await step('EN_ROUTE');
    const customer = await listen(ali);
    await tariq.ok('PATCH', `${path}/location`, { coordinates: [74.29, 31.475] });
    await settle();
    assert.deepEqual(customer.events.find((event) => event.name === 'mechanic_location')?.data.coordinates, [74.29, 31.475]);
    assert.ok((await ali.ok('GET', path)).mechanicLocation);
    await step('ARRIVED');
    assert.equal((await ali.ok('GET', path)).mechanicLocation, undefined);
    await tariq.fails(409, 'PATCH', `${path}/location`, { coordinates: [74.3, 31.5] });

    const { startCode } = await ali.ok('GET', path);
    await tariq.fails(400, 'PATCH', `${path}/status`, { status: 'INSPECTION' });
    const wrong = startCode === '0000' ? '0001' : '0000';
    for (let i = 0; i < 5; i++) await tariq.fails(400, 'PATCH', `${path}/status`, { status: 'INSPECTION', startCode: wrong });
    await tariq.fails(429, 'PATCH', `${path}/status`, { status: 'INSPECTION', startCode });
    const renewed = await ali.ok('POST', `${path}/start-code`);
    await step('INSPECTION', renewed.startCode);
    const photo = await tariq.upload('JOB');
    await tariq.ok('POST', `${path}/photos`, { kind: 'BEFORE', fileIds: [photo.data.id] });
    assert.equal((await ali.download(photo.data.id)).status, 200);
    await ali.fails(409, 'PATCH', `${path}/cancel`, { reason: 'Too late to cancel' });
  });

  let agreed: number;
  it('16–17. extra costs change the price only when the customer approves', async () => {
    const path = `/requests/${requestId}`;
    const before = (await ali.ok('GET', path)).agreedPrice;
    const extra = { laborCost: 500, partsCost: 1500, reason: 'The disc is cracked' };
    await sana.fails(409, 'POST', `${path}/revisions`, extra);
    const asked = await tariq.ok('POST', `${path}/revisions`, extra);
    assert.equal(asked.agreedPrice, before);
    await tariq.fails(409, 'POST', `${path}/revisions`, extra);
    await tariq.fails(403, 'PATCH', `${path}/revisions/${asked.priceRevisions[0]._id}`, { approve: true });
    await sara.fails(404, 'PATCH', `${path}/revisions/${asked.priceRevisions[0]._id}`, { approve: true });
    const rejected = await ali.ok('PATCH', `${path}/revisions/${asked.priceRevisions[0]._id}`, { approve: false });
    assert.equal(rejected.agreedPrice, before);

    const again = await tariq.ok('POST', `${path}/revisions`, { ...extra, laborCost: 0 });
    await tariq.ok('PATCH', `${path}/status`, { status: 'IN_PROGRESS' });
    await tariq.fails(409, 'PATCH', `${path}/status`, { status: 'COMPLETED' }); // still waiting for an answer
    const revision = again.priceRevisions.at(-1)._id;
    const approved = await ali.ok('PATCH', `${path}/revisions/${revision}`, { approve: true });
    assert.equal(approved.agreedPrice, before + 1500);
    await ali.fails(409, 'PATCH', `${path}/revisions/${revision}`, { approve: true });
    assert.deepEqual(approved.priceRevisions.map((r: any) => r.status), ['REJECTED', 'APPROVED']);
    agreed = approved.agreedPrice;
  });

  it('18–19. the repair is finished and both sides confirm the cash; the invoice adds up', async () => {
    const path = `/requests/${requestId}`;
    const done = await Promise.all([1, 2, 3].map(() => tariq.call('PATCH', `${path}/status`, { status: 'COMPLETED', finalCost: 99999, confirmedFault: 'Front pads were worn out' })));
    assert.equal(done.filter((reply) => reply.status === 200).length, 1);
    assert.equal(await models.PaymentModel.countDocuments({ requestId }), 1);

    const { payment } = await ali.ok('GET', path);
    assert.equal(payment.total, agreed);
    assert.equal(payment.laborCost + payment.partsCost + payment.inspectionFee + payment.additionalCost + payment.serviceFee, payment.total);
    assert.equal(payment.commission, undefined); // between the platform and the mechanic
    await tariq.fails(409, 'POST', `/payments/${payment.id}/confirm`);
    await ali.fails(503, 'POST', `/payments/${payment.id}/paid`, { method: 'EASYPAISA' });
    await sara.fails(404, 'POST', `/payments/${payment.id}/paid`, { method: 'CASH' });
    await ali.ok('POST', `/payments/${payment.id}/paid`, { method: 'CASH' });
    await tariq.ok('POST', `/payments/${payment.id}/not-received`);
    await ali.ok('POST', `/payments/${payment.id}/paid`, { method: 'CASH' });
    await sana.fails(409, 'POST', `/payments/${payment.id}/confirm`);
    const confirmed = await tariq.ok('POST', `/payments/${payment.id}/confirm`);
    assert.equal(confirmed.status, 'PAID');
    assert.equal(confirmed.commission, Math.round(agreed * 0.1));
    await tariq.fails(409, 'POST', `/payments/${payment.id}/confirm`);
    await sara.fails(404, 'GET', `/payments/${payment.id}`);

    const closed = await ali.ok('GET', path);
    assert.equal(closed.status, 'CLOSED');
    assert.equal(closed.assignedMechanicId.phone, undefined); // contact details end with the job
    const earnings = await tariq.ok('GET', '/payments/earnings');
    assert.deepEqual(earnings.today, { jobs: 1, gross: agreed, commission: confirmed.commission, net: agreed - confirmed.commission });
    assert.equal((await models.UserModel.findById(tariq.id)).activeJobs, 0);
    const [record] = await ali.ok('GET', '/repair-history');
    assert.equal(record.confirmedFault, 'Front pads were worn out');
    assert.equal(record.totalCost, agreed);
    assert.equal((await sara.ok('GET', '/repair-history')).length, 0);
  });

  it('20. only the customer of a finished job can review, once, and the rating is calculated', async () => {
    const review = { requestId, mechanicId: sana.id, rating: 4, comment: 'Good work', punctuality: 5 };
    await sara.fails(404, 'POST', '/reviews', review);
    const saved = await ali.ok('POST', '/reviews', review);
    assert.equal(saved.mechanicId, tariq.id); // not the one the sender named
    await ali.fails(409, 'POST', '/reviews', review);
    const profile = await nobody.ok('GET', `/auth/mechanics/${tariq.id}`);
    assert.deepEqual([profile.mechanic.avgRating, profile.mechanic.totalReviews], [4, 1]);
    assert.equal(profile.mechanic.phone, undefined);
    assert.equal(profile.reviews[0].customerId.name, 'Ali');
    await tariq.ok('POST', `/requests/${requestId}/customer-feedback`, { rating: 5 });
    await tariq.fails(409, 'POST', `/requests/${requestId}/customer-feedback`, { rating: 1 });
    await tariq.ok('POST', `/reviews/${saved.id}/report`, { reason: 'This is not fair' });
    await admin.ok('PATCH', `/admin/reviews/${saved.id}`, { isHidden: true, reason: 'Insulting words' });
    assert.equal((await nobody.ok('GET', `/auth/mechanics/${tariq.id}`)).mechanic.avgRating, 0);
  });

  it('21. the admin dashboard, search and exports show the finished job', async () => {
    const overview = await admin.ok('GET', '/admin/overview');
    assert.equal(overview.period.completedJobs, 1);
    assert.equal(overview.finance.gross, agreed);
    assert.equal(overview.finance.revenue, Math.round(agreed * 0.1));
    assert.equal(overview.now.verifiedMechanics, 3);
    const detail = await admin.ok('GET', `/admin/requests/${requestId}`);
    assert.equal(detail.bids.length, 3);
    assert.ok(detail.bids.some((bid: any) => bid.negotiation.length > 1));
    assert.equal((await admin.ok('GET', `/admin/search?q=${detail.request.requestNumber}`))[0].id, requestId);
    await admin.ok('GET', '/admin/live');
    await admin.ok('GET', '/admin/suspicious');
    await admin.ok('GET', `/admin/people/${tariq.id}`);
    for (const kind of ['customers', 'mechanics', 'requests', 'payments', 'tickets']) {
      for (const format of ['csv', 'xlsx']) {
        const response = await fetch(`${server.url}/api/v1/admin/export/${kind}?format=${format}`, {
          headers: { Authorization: `Bearer ${admin.token}` },
        });
        const start = Buffer.from(await response.arrayBuffer()).subarray(0, 2).toString('hex');
        assert.equal(response.status, 200);
        assert.equal(start, format === 'csv' ? 'efbb' : '504b');
      }
    }
    assert.equal((await admin.ok('GET', '/admin/logs/verify')).intact, true);
  });

  /** A booked job for the tests below. */
  const book = async (customer: Person, mechanic: Person, price = 3000) => {
    const request = await customer.ok('POST', '/requests', newRequest());
    const bid = await mechanic.ok('POST', '/bids', offer(request.id, price));
    await customer.ok('POST', '/bids/accept', { bidId: bid.id, expectedTotal: price });
    return request.id as string;
  };

  it('22a. cancelling before and after booking', async () => {
    const open = await ali.ok('POST', '/requests', newRequest({ vehicleId: carId }));
    const bid = await sana.ok('POST', '/bids', offer(open.id, 100));
    await ali.fails(409, 'PATCH', `/requests/${open.id}`, { description: 'Something else' }); // an offer exists
    await ali.ok('PATCH', `/requests/${open.id}/cancel`);
    await ali.fails(409, 'POST', '/bids/accept', { bidId: bid.id });
    const again = await ali.ok('POST', `/requests/${open.id}/repost`, {});
    assert.notEqual(again.id, open.id);
    await ali.ok('PATCH', `/requests/${again.id}`, { description: 'Brakes are worse now' });
    await ali.ok('PATCH', `/requests/${again.id}/cancel`);

    const booked = await book(ali, sana);
    await sana.fails(400, 'PATCH', `/requests/${booked}/cancel`, {});
    await bilal.fails(404, 'PATCH', `/requests/${booked}/cancel`, { reason: 'Not mine' });
    await sana.ok('PATCH', `/requests/${booked}/cancel`, { reason: 'My van broke down' });
    const cancelled = await ali.ok('GET', `/requests/${booked}`);
    assert.deepEqual([cancelled.status, cancelled.startCode], ['CANCELLED', undefined]);
    assert.equal((await models.UserModel.findById(sana.id)).activeJobs, 0);
  });

  it('22b. expired requests close, can be opened again, and refuse late bookings', async () => {
    const { expireRequests } = await import('../src/services/booking.service.js');
    const request = await ali.ok('POST', '/requests', newRequest());
    const bid = await sana.ok('POST', '/bids', offer(request.id, 4000));
    await models.ServiceRequestModel.updateOne({ _id: request.id }, { expiresAt: new Date(Date.now() - 1000) });
    await ali.fails(409, 'POST', '/bids/accept', { bidId: bid.id });
    await bilal.fails(409, 'POST', '/bids', offer(request.id, 100));
    assert.equal(await expireRequests(), 1);
    assert.equal((await ali.ok('GET', `/requests/${request.id}`)).status, 'EXPIRED');
    assert.equal((await sana.ok('GET', '/bids/my'))[0].status, 'EXPIRED');
    const reopened = await ali.ok('PATCH', `/requests/${request.id}/offer`, { offeredBudget: 6000 });
    assert.deepEqual([reopened.status, reopened.offeredBudget], ['OPEN', 6000]);
    await sana.ok('POST', '/bids', offer(request.id, 0, { acceptCustomerBudget: true }));
    await ali.ok('PATCH', `/requests/${request.id}/cancel`);
  });

  it('22c. an offline or full mechanic gets no new work', async () => {
    await sana.ok('PATCH', '/auth/availability', { isAvailable: false });
    const request = await sara.ok('POST', '/requests', newRequest());
    assert.equal(request.mechanicsNotified, 2);
    await sana.fails(403, 'POST', '/bids', offer(request.id, 100));
    await sana.ok('PATCH', '/auth/availability', { isAvailable: true });
    await models.UserModel.updateOne({ _id: sana.id }, { activeJobs: 3 });
    await sana.fails(409, 'POST', '/bids', offer(request.id, 100));
    await models.UserModel.updateOne({ _id: sana.id }, { activeJobs: 2 });

    // Two customers want the last free place of the same mechanic at the same moment
    const second = await ali.ok('POST', '/requests', newRequest());
    const [a, b] = [await sana.ok('POST', '/bids', offer(request.id, 100)), await sana.ok('POST', '/bids', offer(second.id, 100))];
    const replies = await Promise.all([
      sara.call('POST', '/bids/accept', { bidId: a.id }),
      ali.call('POST', '/bids/accept', { bidId: b.id }),
    ]);
    assert.deepEqual(replies.map((reply) => reply.status).sort(), [200, 409]);
    for (const [person, id] of [[sara, request.id], [ali, second.id]] as const) {
      await person.ok('PATCH', `/requests/${id}/cancel`, { reason: 'End of the test' });
    }
    await models.UserModel.updateOne({ _id: sana.id }, { activeJobs: 0 });
  });

  it('22d. emergencies and planned repairs', async () => {
    const emergency = { serviceCategory: 'EMERGENCY_ROADSIDE_ASSISTANCE', description: 'Flat tyre' };
    const urgent = await ali.ok('POST', '/requests', newRequest(emergency));
    assert.deepEqual([urgent.isEmergency, urgent.urgency], [true, 'URGENT']);
    await ali.fails(400, 'POST', '/requests', newRequest({ ...emergency, coordinates: undefined, address: '' }));
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
    await ali.fails(400, 'POST', '/requests', newRequest({ ...emergency, scheduledDate: tomorrow }));
    await ali.fails(400, 'POST', '/requests', newRequest({ scheduledDate: '2020-01-01' }));
    const planned = await ali.ok('POST', '/requests', newRequest({ scheduledDate: tomorrow }));
    assert.equal(planned.scheduledDate, tomorrow);
    for (const { id } of [urgent, planned]) await ali.ok('PATCH', `/requests/${id}/cancel`);
  });

  it('22e. a dispute stops the booking until support decides; refunds need a confirmed payment', async () => {
    const id = await book(sara, bilal, 2000);
    await ali.fails(404, 'POST', `/requests/${id}/dispute`, { description: 'I want to interfere here' });
    const ticket = await sara.ok('POST', `/requests/${id}/dispute`, { category: 'BEHAVIOR', description: 'The mechanic never came' });
    assert.match(ticket.ticketNumber, /^TKT-/);
    await bilal.fails(409, 'PATCH', `/requests/${id}/status`, { status: 'CONFIRMED' });
    await admin.fails(400, 'PATCH', `/admin/tickets/${ticket.id}`, { status: 'RESOLVED' });
    await admin.ok('PATCH', `/admin/tickets/${ticket.id}`, { status: 'RESOLVED', answer: 'The mechanic is on the way', note: 'Called both' });
    const [mine] = await sara.ok('GET', '/complaints/my');
    assert.ok(mine.adminNote && !JSON.stringify(mine).includes('Called both'));
    await admin.ok('POST', `/admin/requests/${id}/dispute`, { outcome: 'CONTINUE', reason: 'Both sides agreed' });

    for (const status of ['CONFIRMED', 'ARRIVED']) await bilal.ok('PATCH', `/requests/${id}/status`, { status });
    const { startCode } = await sara.ok('GET', `/requests/${id}`);
    for (const status of ['INSPECTION', 'IN_PROGRESS', 'COMPLETED']) await bilal.ok('PATCH', `/requests/${id}/status`, { status, startCode });
    const { payment } = await sara.ok('GET', `/requests/${id}`);
    await admin.fails(409, 'POST', `/admin/payments/${payment.id}/refund`, { amount: 100, reason: 'Not paid yet' });
    await sara.ok('POST', `/payments/${payment.id}/paid`, { method: 'CASH' });
    await bilal.ok('POST', `/payments/${payment.id}/confirm`);
    await admin.fails(400, 'POST', `/admin/payments/${payment.id}/refund`, { amount: 2001, reason: 'Too much money' });
    const refunded = await admin.ok('POST', `/admin/payments/${payment.id}/refund`, { amount: 1000, reason: 'Half of the work was redone' });
    assert.deepEqual([refunded.status, refunded.commission, refunded.mechanicNet], ['REFUNDED', 100, 900]);
    assert.equal((await sara.ok('GET', `/requests/${id}`)).status, 'REFUNDED');
  });

  it('23a. protected routes need a valid, active account', async () => {
    for (const path of ['/requests', '/bids/my', '/vehicles', '/chat/conversations', '/admin/overview', '/payments/my', '/notifications']) {
      await nobody.fails(401, 'GET', path);
    }
    await new Person(server.url, 'invalid').fails(401, 'GET', '/requests');
    for (const person of [ali, tariq]) {
      for (const path of ['/admin/overview', '/admin/customers', '/admin/settings', '/admin/logs', `/admin/people/${sara.id}`, '/admin/export/customers']) {
        await person.fails(403, 'GET', path);
      }
    }
    await nobody.fails(400, 'POST', '/auth/login', { email: { $ne: null }, password: 'x' });
    await assert.rejects(listen(nobody));
  });

  it('23b. staff can only do what their role allows', async () => {
    const staff = async (adminRole: string) => {
      const email = `${adminRole.toLowerCase()}@example.com`;
      await admin.ok('POST', '/admin/staff', { name: adminRole, email, phone: newPhone(), adminRole, password: 'staff-password-1' });
      const session = await nobody.ok('POST', '/auth/login', { email, password: 'staff-password-1' });
      return new Person(server.url, session.token, session.user.id, email);
    };
    const analyst = await staff('ANALYST');
    await analyst.ok('GET', '/admin/overview');
    await analyst.fails(403, 'PATCH', `/admin/people/${sara.id}/suspension`, { suspended: true, reason: 'Testing' });
    await analyst.fails(403, 'PATCH', '/admin/settings', { commissionPercent: 0 });
    await analyst.fails(403, 'POST', '/diagnosis/rules', {});
    assert.equal((await analyst.ok('GET', `/admin/people/${tariq.id}`)).user.cnic, undefined);
    const verifier = await staff('VERIFICATION');
    assert.ok((await verifier.ok('GET', `/admin/people/${tariq.id}`)).user.cnic);
    await verifier.fails(403, 'GET', '/admin/requests');
    await verifier.fails(403, 'GET', '/requests');
    await verifier.fails(404, 'GET', `/admin/people/${ali.id}`);
    const finance = await staff('FINANCE');
    await finance.ok('GET', '/admin/payments');
    await finance.fails(403, 'GET', '/admin/staff');
    const support = await staff('SUPPORT');
    await support.ok('GET', '/admin/tickets');
    await support.fails(403, 'GET', '/admin/payments');
    await admin.ok('PATCH', `/admin/staff/${support.id}`, { active: false });
    await support.fails(401, 'GET', '/admin/tickets');
    await admin.fails(409, 'PATCH', `/admin/staff/${admin.id}`, { adminRole: 'ANALYST' });
  });

  it('23c. suspension works at once, and the audit log notices changes', async () => {
    await admin.ok('PATCH', `/admin/people/${bilal.id}/suspension`, { suspended: true, reason: 'Several complaints' });
    await bilal.fails(401, 'GET', '/requests');
    await nobody.fails(403, 'POST', '/auth/login', { email: bilal.email, password: 'secret-pass-1' });
    assert.equal((await admin.ok('GET', '/admin/logs/verify')).intact, true);
    const { ActivityLogModel } = await import('../src/models/activityLog.model.js');
    const entry = (await ActivityLogModel.findOne({ action: 'REFUND_RECORDED' }))!;
    await assert.rejects(ActivityLogModel.updateOne({ _id: entry._id }, { details: 'nothing' }).exec());
    await ActivityLogModel.collection.updateOne({ _id: entry._id }, { $set: { details: 'nothing' } });
    const check = await admin.ok('GET', '/admin/logs/verify');
    assert.deepEqual([check.intact, check.firstProblemId], [false, entry._id!.toString()]);
  });

  it('settings take effect: maintenance, required phone number, fee and areas', async () => {
    await admin.ok('PATCH', '/admin/settings', { maintenanceMode: true });
    await ali.fails(503, 'POST', '/requests', newRequest());
    await ali.ok('GET', '/requests');
    await admin.ok('PATCH', '/admin/settings', { maintenanceMode: false, requirePhoneVerification: true, serviceFee: 50 });
    await sara.fails(403, 'POST', '/requests', newRequest());
    await admin.ok('PATCH', '/admin/settings', { requirePhoneVerification: false });
    await admin.fails(400, 'PATCH', '/admin/settings', { minOfferMinutes: 500 });
    assert.equal((await nobody.ok('GET', '/config')).serviceFee, 50);
    const category = await admin.ok('POST', '/admin/categories', { key: 'body_work', name: 'Body work' });
    assert.ok((await nobody.ok('GET', '/config')).categories.some((c: any) => c.key === 'BODY_WORK'));
    await admin.ok('PATCH', `/admin/categories/${category.id}`, { isActive: false });
    await ali.fails(400, 'POST', '/requests', newRequest({ serviceCategory: 'BODY_WORK' }));
    assert.equal((await nobody.ok('GET', '/config')).categories.some((c: any) => c.key === 'BODY_WORK'), false);
  });

  it('files: wrong types are refused, whatever they are called', async () => {
    assert.equal((await ali.upload('AVATAR', Buffer.from('<script>alert(1)</script>'))).status, 415);
    assert.equal((await ali.upload('AVATAR', Buffer.from('%PDF-1.7'))).status, 415);
    assert.equal((await ali.upload('CATEGORY')).status, 403);
    assert.equal((await ali.upload('REQUEST', Buffer.concat([JPEG, Buffer.alloc(6 * 1024 * 1024)]))).status, 413);
    const video = Buffer.from('\0\0\0\x18ftypisom\0\0\0\0isom place +31.5204+074.3587/ end', 'latin1');
    const stored = await ali.upload('REQUEST', video);
    assert.equal(stored.data.contentType, 'video/mp4');
    assert.ok(!(await ali.download(stored.data.id)).data.includes('31.5204'));
  });

  it('account deletion removes personal data and keeps the bookings', async () => {
    await ali.fails(400, 'POST', '/auth/deletion', { password: 'wrong' });
    await ali.ok('POST', '/auth/deletion', { password: 'secret-pass-1' });
    await admin.fails(409, 'DELETE', `/admin/people/${sara.id}`); // has not asked
    await admin.ok('DELETE', `/admin/people/${ali.id}`);
    await ali.fails(401, 'GET', '/auth/profile');
    const stored = JSON.stringify([
      await models.UserModel.findById(ali.id).lean(),
      await models.ServiceRequestModel.find({ customerId: ali.id }).lean(),
    ]);
    for (const secret of ['ali.khan', 'Street 4', 'mosque']) assert.ok(!stored.includes(secret));
    assert.ok(await models.PaymentModel.exists({ customerId: ali.id }));
  });
});
