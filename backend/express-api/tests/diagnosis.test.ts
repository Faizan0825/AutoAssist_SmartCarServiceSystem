import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DIAGNOSIS_RULES } from '../src/config/diagnosisRules.js';
import { highestSeverity, matchRules, words } from '../src/services/diagnosis.service.js';
import { assertMinimumOffer, judgePrice, minimumOfferOf, priceStats } from '../src/services/pricing.service.js';
import { PriorityQueue } from '../src/utils/priorityQueue.js';

const rules = DIAGNOSIS_RULES as any[];
const categoryOf = (text: string) => matchRules(rules, [text])[0]?.rule.serviceCategory;

describe('rule-based diagnosis', () => {
  it('understands misspelled complaints', () => {
    for (const text of ['Brake Falure', 'brake faliure', 'brakes are not working']) assert.equal(categoryOf(text), 'BRAKE_SERVICE', text);
    for (const text of ['Engin Knok', 'Enjin Knockin', 'engine knoking']) assert.equal(categoryOf(text), 'ENGINE_DIAGNOSTIC', text);
    for (const text of ['Suspensn Noise', 'Suspenshun Noise', 'suspension noiz']) assert.equal(categoryOf(text), 'WHEEL_ALIGNMENT', text);
    for (const text of ['Oill Change', 'oilchng', 'Oil chang']) assert.equal(categoryOf(text), 'ROUTINE_MAINTENANCE', text);
  });

  it('ranks by complaints explained, then by danger, and ignores unrelated text', () => {
    const found = matchRules(rules, ['AC not cooling. The brakes are squeaking and I hear brake noise']);
    assert.deepEqual(found.map((r) => r.rule.serviceCategory), ['BRAKE_SERVICE', 'AC_SERVICE']);
    assert.equal(highestSeverity(found.map((r) => r.rule.severity)), 'HIGH');
    assert.equal(matchRules(rules, ['I want to repaint my car']).length, 0);
    // Words of two different complaints are not put together
    assert.equal(matchRules(rules, ['brake light', 'failure of the radio']).length, 0);
    assert.deepEqual(words("Engine won't start"), words('engine will not start'));
  });

  it('serves the priority queue in order', () => {
    assert.deepEqual(PriorityQueue.take([5, 1, 4, 1, 3, 2], (a, b) => a - b), [1, 1, 2, 3, 4, 5]);
    assert.deepEqual(PriorityQueue.take([5, 1, 4], (a, b) => b - a, 2), [5, 4]);
  });
});
describe('unusual prices', () => {
  it('judges with median and inter-quartile range, and not at all from few repairs', () => {
    assert.equal(priceStats([1000, 2000, 3000]), null);
    const stats = priceStats([4000, 4200, 4400, 4600, 4800, 5000, 5200, 5400, 5600, 50000])!;
    assert.equal(stats.median, 4900);
    assert.equal(judgePrice(5600, stats), 'USUAL');
    assert.equal(judgePrice(12000, stats), 'HIGH');
    assert.equal(judgePrice(1000, stats), 'LOW');
  });

  it('sets the lowest offer at the lower quarter of paid prices, rounded down', () => {
    const stats = priceStats([4000, 4200, 4400, 4600, 4800, 5000, 5200, 5400, 5600, 50000])!;
    // The lower quarter is 4450
    assert.equal(minimumOfferOf(stats), 4400);
    assert.equal(minimumOfferOf(null), null);
    assert.doesNotThrow(() => assertMinimumOffer(4400, 4400, 'MECHANIC'));
    assert.doesNotThrow(() => assertMinimumOffer(100, null, 'MECHANIC'));
    assert.throws(() => assertMinimumOffer(4399, 4400, 'MECHANIC'), /at least Rs\. 4,400/);
    assert.throws(() => assertMinimumOffer(3000, 4400, 'CUSTOMER'), /Mechanics here can't/);
  });
});