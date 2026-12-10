import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { JPEG, Person, register } from './helpers.js';

describe('spare parts marketplace', () => {
  let server: { url: string; stop: () => Promise<void> };
  let url = '';
  let seller: Person;
  let buyer: Person;
  let other: Person;

  before(async () => {
    const { startServer } = await import('../src/startServer.js');
    server = await startServer(0);
    url = server.url;
    [seller, buyer, other] = [
      await register(url, 'Part Seller', 'CUSTOMER'),
      await register(url, 'Part Buyer', 'CUSTOMER'),
      await register(url, 'Other Buyer', 'CUSTOMER'),
    ];
  });
  after(() => server.stop());

  const listing = (overrides: Record<string, unknown> = {}) => ({
    title: 'Corolla brake pads', description: 'Front set, still boxed', category: 'Brakes', condition: 'NEW',
    price: 4000, compatibleMakes: 'Toyota', compatibleModels: ['Corolla'], partNumber: 'BP-100', ...overrides,
  });
  const delivery = { deliveryAddress: 'House 4, Model Town, Lahore', buyerPhone: '0300 7654321' };

  it('lists parts with photos, filters by car and compares prices', async () => {
    const photo = await seller.upload('PART', JPEG);
    const part = await seller.ok('POST', '/parts', listing({ photoIds: [photo.data.id] }));
    await seller.ok('POST', '/parts', listing({ price: 3500, condition: 'USED' }));
    await seller.ok('POST', '/parts', listing({ title: 'Civic filter', partNumber: 'F-1', compatibleMakes: 'Honda', compatibleModels: 'Civic' }));
    await seller.fails(400, 'POST', '/parts', listing({ price: -1 }));
    await buyer.fails(400, 'POST', '/parts', listing({ photoIds: [photo.data.id] })); // somebody else's photo
    assert.equal((await buyer.download(photo.data.id)).status, 200);

    const anyone = new Person(url);
    assert.equal((await anyone.ok('GET', '/parts?make=toyota&model=COROLLA')).total, 2);
    assert.equal((await anyone.ok('GET', '/parts?condition=USED')).total, 1);
    const similar = await anyone.ok('GET', `/parts/${part._id}/compare`);
    assert.deepEqual(similar.parts.map((p: any) => p.price), [3500]);
  });

  it('reserves a part only when the seller accepts, and for one buyer', async () => {
    const { parts } = await buyer.ok('GET', '/parts?sort=price_desc');
    const id = parts[0]._id;
    await seller.fails(400, 'POST', `/parts/${id}/purchase`, delivery);
    await buyer.fails(400, 'POST', `/parts/${id}/purchase`, { ...delivery, paymentMethod: 'CARD' });
    const first = await buyer.ok('POST', `/parts/${id}/purchase`, delivery);
    await buyer.fails(409, 'POST', `/parts/${id}/purchase`, delivery);
    const second = await other.ok('POST', `/parts/${id}/purchase`, delivery);

    const [asked] = (await seller.ok('GET', '/parts/orders/my')).filter((o: any) => o._id === first._id);
    assert.equal(asked.buyerPhone, undefined); // shared after accepting
    await buyer.fails(409, 'PATCH', `/parts/orders/${first._id}/status`, { status: 'CONFIRMED' });
    await other.fails(404, 'PATCH', `/parts/orders/${first._id}/status`, { status: 'CANCELLED' });

    const replies = await Promise.all(
      [first, second].map((order) => seller.call('PATCH', `/parts/orders/${order._id}/status`, { status: 'CONFIRMED' }))
    );
    assert.deepEqual(replies.map((reply) => reply.status).sort(), [200, 409]);
    const orders = await seller.ok('GET', '/parts/orders/my');
    assert.deepEqual(orders.map((o: any) => o.status).sort(), ['CONFIRMED', 'DECLINED']);
    const accepted = orders.find((o: any) => o.status === 'CONFIRMED');
    assert.ok(accepted.buyerPhone);
    await seller.fails(409, 'DELETE', `/parts/${id}`);
    await seller.fails(409, 'PATCH', `/parts/${id}`, { isAvailable: true });

    // Cancelling puts the part back on sale
    await seller.ok('PATCH', `/parts/orders/${accepted._id}/status`, { status: 'CANCELLED' });
    assert.equal((await buyer.ok('GET', `/parts/${id}`)).isAvailable, true);
  });
});
