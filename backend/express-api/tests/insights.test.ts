import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { approvedMechanic, HOME, newRequest, Person, register } from './helpers.js';

/** The fair price and the customer's rating that mechanics and customers see next to a request. */
describe('fair price and customer rating', () => {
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

  /** Paid brake repairs nearby, from Rs. 4,000 to Rs. 6,200, one of them for [customerId] with a rating by the mechanic. */
  async function pastRepairs(customerId: string, mechanicId: string) {
    const { ServiceRequestModel } = await import('../src/models/serviceRequest.model.js');
    const { PaymentModel } = await import('../src/models/payment.model.js');
    for (let i = 0; i < 12; i++) {
      const total = 4000 + i * 200;
      const request = await ServiceRequestModel.create({
        customerId, vehicleId: customerId, serviceCategory: 'BRAKE_SERVICE', description: 'Old brake job', address: 'Johar Town, Lahore',
        location: { type: 'Point', coordinates: HOME }, status: 'CLOSED', offeredBudget: total, agreedPrice: total,
        assignedMechanicId: mechanicId, requestNumber: `OLD-${i}`,
        ...(i < 2 && { customerFeedback: { rating: i ? 4 : 5 } }),
      });
      await PaymentModel.create({
        invoiceNumber: `OLD-INV-${i}`, requestId: request._id, customerId, mechanicId, originalPrice: total,
        laborCost: total, partsCost: 0, inspectionFee: 0, additionalCost: 0, total, serviceFee: 0, commissionPercent: 10, commission: 0, mechanicNet: total,
        method: 'CASH', status: 'PAID', paidAt: new Date(),
      });
    }
  }

  it('shows the usual price, whether the price is fair and the customer rating', async () => {
    const ali = await register(server.url, 'Ali Khan', 'CUSTOMER');
    const tariq = await approvedMechanic(server.url, admin, 'Tariq Mahmood');
    await pastRepairs(ali.id, tariq.id);

    const fair = await ali.ok('POST', '/requests', newRequest({ offeredBudget: 5000 }));
    const tooHigh = await ali.ok('POST', '/requests', newRequest({ offeredBudget: 20000 }));
    const id = (r: any) => String(r._id ?? r.id);

    // The mechanic's job list
    const jobs = (await tariq.ok('GET', '/requests')).requests;
    const fairJob = jobs.find((r: any) => id(r) === id(fair));
    assert.deepEqual(fairJob.priceGuide && [fairJob.priceGuide.low < 5000, fairJob.priceGuide.high > 5000], [true, true]);
    assert.equal(fairJob.priceCheck, 'USUAL');
    assert.equal(jobs.find((r: any) => id(r) === id(tooHigh)).priceCheck, 'HIGH');
    assert.deepEqual(fairJob.customerRating, { rating: 4.5, count: 2 });

    // The customer sees the fair price of their own request, but not their own rating
    const own = await ali.ok('GET', `/requests/${id(fair)}`);
    assert.equal(own.priceCheck, 'USUAL');
    assert.ok(own.priceGuide.median >= 4000);
    assert.equal('customerRating' in own, false);
  });

  it('shows nothing about prices while there are too few paid repairs', async () => {
    const sara = await register(server.url, 'Sara Javed', 'CUSTOMER');
    const request = await sara.ok('POST', '/requests', newRequest({ serviceCategory: 'TRANSMISSION', licensePlate: 'LEB-7' }));
    const own = await sara.ok('GET', `/requests/${String(request._id ?? request.id)}`);
    assert.equal(own.priceGuide, undefined);
    assert.equal(own.priceCheck, undefined);
  });
});
