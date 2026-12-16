import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { overpassQuery, readAddress, readPlaces, roundPosition } from '../src/services/places.service.js';

describe('nearby places for the maps', () => {
  it('asks only for workshops, spare-parts shops and petrol stations', () => {
    const query = overpassQuery(31.52, 74.36);
    for (const tag of ['"shop"="car_repair"', '"shop"="car_parts"', '"amenity"="fuel"']) assert.ok(query.includes(tag), tag);
    assert.ok(!query.includes('restaurant'));
    assert.ok(!query.includes('hospital'));
    assert.ok(query.includes('around:5000,31.52,74.36'));
  });

  it('rounds the position to about one kilometre', () => {
    assert.equal(roundPosition(31.520412), 31.52);
    assert.equal(roundPosition(74.35871), 74.36);
  });

  it('reads nodes and buildings, and leaves out unknown or unplaced elements', () => {
    const places = readPlaces({
      elements: [
        { type: 'node', id: 1, lat: 31.5, lon: 74.3, tags: { shop: 'car_repair', name: 'Ali Motors' } },
        { type: 'way', id: 2, center: { lat: 31.6, lon: 74.4 }, tags: { amenity: 'fuel' } },
        { type: 'node', id: 6, lat: 31.5, lon: 74.3, tags: { amenity: 'hospital', name: 'Hospital' } },
        { type: 'node', id: 3, lat: 31.5, lon: 74.3, tags: { shop: 'car_parts', 'name:en': 'Parts House' } },
        { type: 'node', id: 4, lat: 31.5, lon: 74.3, tags: { amenity: 'restaurant', name: 'Food' } },
        { type: 'relation', id: 5, tags: { amenity: 'fuel' } },
      ],
    });
    assert.deepEqual(places, [
      { id: 'node/1', kind: 'WORKSHOP', type: 'Car workshop', name: 'Ali Motors', lat: 31.5, lng: 74.3 },
      { id: 'way/2', kind: 'FUEL', type: 'Petrol station', name: 'Petrol station', lat: 31.6, lng: 74.4 },
      { id: 'node/3', kind: 'PARTS', type: 'Spare parts shop', name: 'Parts House', lat: 31.5, lng: 74.3 },
    ]);
    assert.deepEqual(readPlaces(null), []);
  });

  it('makes a short address from the point a customer tapped', () => {
    assert.deepEqual(
      readAddress({ address: { house_number: '12', road: 'Street 4', suburb: 'Johar Town', city: 'Lahore', postcode: '54000', country: 'Pakistan' } }),
      { address: '12 Street 4, Johar Town, Lahore', area: 'Johar Town' }
    );
    // A town is named once, even when it is both the area and the city
    assert.deepEqual(readAddress({ address: { town: 'Murree', county: 'Rawalpindi' } }), { address: 'Murree', area: 'Murree' });
    assert.equal(readAddress({}), null);
    assert.equal(readAddress({ address: { country: 'Pakistan' } }), null);
  });
});
