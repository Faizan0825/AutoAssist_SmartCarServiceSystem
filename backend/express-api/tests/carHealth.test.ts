import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { HOME, Person, register } from './helpers.js';

/** Car health: the score, the service plan, services noted by the owner, and reminders. */
describe('car health and reminders', () => {
  let server: { url: string; stop: () => Promise<void> };

  before(async () => {
    const { startServer } = await import('../src/startServer.js');
    server = await startServer(0);
  });
  after(() => server?.stop());

  const monthsAgo = (months: number) => {
    const date = new Date();
    date.setMonth(date.getMonth() - months);
    return date;
  };
  const item = (health: any, key: string) => health.items.find((row: any) => row.item === key);

  it('scores a car from its services and the owner can note one', async () => {
    const ali = await register(server.url, 'Ali Health', 'CUSTOMER');
    const sara = await register(server.url, 'Sara Health', 'CUSTOMER');
    const car = await ali.ok('POST', '/vehicles', { make: 'Toyota', model: 'Corolla', year: 2018, licensePlate: 'LEB-77', mileage: 60_000 });

    // Nothing known yet: every item is unknown, which costs a little
    const fresh = await ali.ok('GET', `/vehicles/${car._id}/health`);
    assert.equal(fresh.items.length, 6);
    assert.ok(fresh.items.every((row: any) => row.status === 'UNKNOWN'));
    assert.equal(fresh.score, 70);
    await sara.fails(404, 'GET', `/vehicles/${car._id}/health`);

    // An oil change 4000 km ago is due soon (the limit is 5000 km); brakes seven months ago are fine
    let health = await ali.ok('POST', `/vehicles/${car._id}/maintenance`, { item: 'OIL_CHANGE', doneAt: monthsAgo(2), mileage: 56_000 });
    assert.equal(item(health, 'OIL_CHANGE').status, 'DUE_SOON');
    assert.equal(item(health, 'OIL_CHANGE').dueMileage, 61_000);
    health = await ali.ok('POST', `/vehicles/${car._id}/maintenance`, { item: 'BRAKES', doneAt: monthsAgo(7) });
    assert.equal(item(health, 'BRAKES').status, 'OK');

    // A higher reading moves the car past the oil limit; noting the same item again replaces the old entry
    health = await ali.ok('POST', `/vehicles/${car._id}/maintenance`, { item: 'TYRES', doneAt: monthsAgo(1), mileage: 62_000 });
    assert.equal(health.mileage, 62_000);
    assert.equal(item(health, 'OIL_CHANGE').status, 'OVERDUE');
    assert.equal(health.items[0].item, 'OIL_CHANGE', 'overdue items come first');
    health = await ali.ok('POST', `/vehicles/${car._id}/maintenance`, { item: 'OIL_CHANGE', doneAt: new Date(), mileage: 62_000 });
    assert.equal(item(health, 'OIL_CHANGE').status, 'OK');

    await ali.fails(400, 'POST', `/vehicles/${car._id}/maintenance`, { item: 'WINDSCREEN', doneAt: new Date() });
    await ali.fails(400, 'POST', `/vehicles/${car._id}/maintenance`, { item: 'AC', doneAt: new Date(Date.now() + 5 * 86_400_000) });
  });

  it('counts repairs booked through AutoAssist and skips oil for electric cars', async () => {
    const ali = await register(server.url, 'Ali Electric', 'CUSTOMER');
    const car = await ali.ok('POST', '/vehicles', { make: 'MG', model: 'ZS EV', year: 2023, licensePlate: 'EV-1', fuelType: 'ELECTRIC' });
    const { ServiceRequestModel } = await import('../src/models/serviceRequest.model.js');
    await ServiceRequestModel.create({
      customerId: ali.id, vehicleId: car._id, serviceCategory: 'AC_SERVICE', carModelName: '2023 MG ZS EV', description: 'AC gas refill',
      address: 'Johar Town, Lahore', location: { type: 'Point', coordinates: HOME }, status: 'CLOSED', completedAt: monthsAgo(3),
      requestNumber: 'HEALTH-1', statusHistory: [{ status: 'CLOSED', at: new Date() }],
    });
    const health = await ali.ok('GET', `/vehicles/${car._id}/health`);
    assert.equal(item(health, 'OIL_CHANGE'), undefined);
    assert.equal(item(health, 'AC').status, 'OK');
    assert.equal(item(health, 'AC').source, 'AUTOASSIST');
  });

  it('reminds the owner once when a service is due, and again when it is overdue', async () => {
    const ali = await register(server.url, 'Ali Reminder', 'CUSTOMER');
    const car = await ali.ok('POST', '/vehicles', { make: 'Suzuki', model: 'Cultus', year: 2017, licensePlate: 'REM-1', mileage: 40_000 });
    await ali.ok('POST', `/vehicles/${car._id}/maintenance`, { item: 'BATTERY', doneAt: new Date(monthsAgo(23).getTime() - 10 * 86_400_000) });
    const { sendMaintenanceReminders } = await import('../src/services/carHealth.service.js');

    const count = async () => (await ali.ok('GET', '/notifications')).notifications?.length ?? (await ali.ok('GET', '/notifications')).length;
    const before = await count();
    await sendMaintenanceReminders();
    await sendMaintenanceReminders();
    assert.equal((await count()) - before, 1, 'one reminder, not two');
    assert.ok(JSON.stringify(await ali.ok('GET', '/notifications')).includes('Battery check due'));

    // Two months later the battery is overdue: one more reminder
    const later = new Date(Date.now() + 60 * 86_400_000);
    await sendMaintenanceReminders(later);
    await sendMaintenanceReminders(later);
    assert.equal((await count()) - before, 2);
    assert.ok(JSON.stringify(await ali.ok('GET', '/notifications')).includes('Battery check overdue'));
  });
});
