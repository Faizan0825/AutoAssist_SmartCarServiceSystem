import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, describe, it } from 'node:test';
import './helpers.js';
import {
  cleanCar, cleanComplaint, cleanCosts, cleanPaymentMethod, cleanPlate, cleanState, parseCsv, readAmount,
  readWorkshopSheet, visitDate,
} from '../src/import/workshopRecords.js';

const TODAY = new Date(Date.UTC(2026, 11, 15, 12));
const day = (date: Date | undefined) => date?.toISOString().slice(0, 10);

describe('cleaning the workshop sheet', () => {
  it('reads amounts however they were typed', () => {
    assert.equal(readAmount('Rs 29,050'), 29050);
    assert.equal(readAmount('11k'), 11000);
    assert.equal(readAmount('fifteen thousand'), 15000);
    assert.equal(readAmount('twenty five thousand'), 25000);
    assert.equal(readAmount('-100'), null);
    assert.equal(readAmount(''), null);
  });

  it('reads the four date formats and settles dates that read two ways', () => {
    assert.equal(day(visitDate('2026-07-11', '', TODAY)?.date), '2026-07-11');
    assert.equal(day(visitDate('31/12/2025', '', TODAY)?.date), '2025-12-31');
    assert.equal(day(visitDate('10-21-2026', '', TODAY)?.date), '2026-10-21');
    // 03-01-2025 is the 3rd of January or the 1st of March: the follow-up 60 days later says March
    assert.deepEqual(visitDate('03-01-2025', '30/04/2025', TODAY), { date: new Date(Date.UTC(2025, 2, 1, 7)), guessed: false });
    // The 12th of November 2026 lies in the past, the 11th of December 2026 too, and nothing else helps
    assert.equal(visitDate('12-11-2026', '', TODAY)?.guessed, true);
    // Only one reading lies in the past
    assert.equal(day(visitDate('12-12-2026', '', TODAY)?.date), '2026-12-12');
    assert.equal(day(visitDate('01-12-2026', '', new Date(Date.UTC(2026, 1, 1)))?.date), '2026-01-12');
    assert.equal(visitDate('soon', '', TODAY), null);
  });

  it('cleans the words', () => {
    assert.equal(cleanComplaint('gari start nahi hoti', 'Battery replacement'), 'Car not starting');
    assert.equal(cleanComplaint('oil chng', 'Oil change'), 'Oil change due');
    assert.equal(cleanComplaint('', 'Brake service'), 'Brake service');
    assert.deepEqual(cleanCar('toyota corolla'), { make: 'Toyota', model: 'Corolla' });
    assert.deepEqual(cleanCar('kia picanto'), { make: 'KIA', model: 'Picanto' });
    assert.equal(cleanPlate('ICT AB 9102'), 'ICT-AB-9102');
    assert.equal(cleanState('IN PROGRESS'), 'In progress');
    assert.equal(cleanState('done'), 'Completed');
    assert.equal(cleanPaymentMethod('jazz cash'), 'JAZZCASH');
    assert.equal(cleanPaymentMethod('Bank Transfer'), 'BANK_TRANSFER');
  });

  it('keeps the bill and makes parts and labour add up to it', () => {
    assert.deepEqual(cleanCosts('10950', '8050', '1900'), { total: 10950, partsCost: 8050, laborCost: 2900, costSplitKnown: true });
    assert.deepEqual(cleanCosts('-100', '0', '400'), { total: 400, partsCost: 0, laborCost: 400, costSplitKnown: true });
    assert.deepEqual(cleanCosts('5000', '9000', '1000'), { total: 5000, partsCost: 4000, laborCost: 1000, costSplitKnown: true });
    assert.deepEqual(cleanCosts('5000', '9000', ''), { total: 5000, partsCost: 0, laborCost: 5000, costSplitKnown: false });
  });

  it('reads quoted fields', () => {
    assert.deepEqual(parseCsv('a,b\r\n"Rs 1,050","say ""hi"""\n'), [['a', 'b'], ['Rs 1,050', 'say "hi"']]);
  });
});

describe('loading the workshop sheet', () => {
  let server: { url: string; stop: () => Promise<void> };
  let jobs: ReturnType<typeof readWorkshopSheet>['jobs'];

  before(async () => {
    const { startServer } = await import('../src/startServer.js');
    server = await startServer(0);
    jobs = readWorkshopSheet(await readFile('data/workshop_jobs_raw.csv', 'utf8'), TODAY).jobs;
  });
  after(() => server?.stop());

  it('saves the finished jobs and replaces them when loaded again', async () => {
    const { loadWorkshopJobs } = await import('../src/import/loadWorkshop.js');
    const { PaymentModel } = await import('../src/models/payment.model.js');
    const { UserModel } = await import('../src/models/user.model.js');
    const { comparablePrices, priceStats } = await import('../src/services/pricing.service.js');

    const first = await loadWorkshopJobs(jobs);
    assert.equal(jobs.length, 3000);
    assert.equal(first.customers, 1130);
    assert.equal(first.mechanics, 8);
    assert.equal(first.unfinishedSkipped, 1014);
    assert.ok(first.paidJobs > 1000, `${first.paidJobs} paid jobs`);
    assert.equal(await PaymentModel.countDocuments(), first.paidJobs);

    const again = await loadWorkshopJobs(jobs);
    assert.equal(again.removedEarlierImport, first.customers + first.mechanics);
    assert.equal(await PaymentModel.countDocuments(), first.paidJobs);
    assert.equal(await UserModel.countDocuments({ role: 'MECHANIC', isAvailable: true }), 0);

    // The price guide for brakes in Lahore now rests on the workshop's bills
    const stats = priceStats(await comparablePrices('BRAKE_SERVICE', [74.35, 31.52]));
    assert.ok(stats && stats.repairs >= 10, 'enough brake prices');
  });
});
