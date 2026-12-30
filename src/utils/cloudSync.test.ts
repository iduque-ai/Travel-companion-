import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCountrySnapshotPayload,
  buildSharedExpensePayload,
  buildSharedStopPayload,
  generateInviteCode,
  normalizeInviteCode,
} from './cloudSyncHelpers';

describe('cloudSyncHelpers', () => {
  it('generates Firestore-safe invite codes prefixed by country', () => {
    const code = generateInviteCode('jp', () => 0.1);
    assert.match(code, /^JP-[A-Z2-9]{6}$/);
    assert.equal(normalizeInviteCode(`  ${code.toLowerCase()}  `), code);
    assert.equal(normalizeInviteCode('bad code!'), null);
    assert.equal(normalizeInviteCode('ab'), null);
  });

  it('builds CountrySnapshot payload with only whitelisted fields and bounded arrays', () => {
    const payload = buildCountrySnapshotPayload('user_123', 'jp', {
      hotelName: 'Hotel Granbell Shinjuku',
      hotelAddress: '2-14-5 Kabukicho, Shinjuku',
      hotelLat: 35.6956,
      hotelLng: 139.7044,
      allergyIds: ['gluten', 'gluten', 'peanuts'],
      checklistDoneIds: ['docs-jp', 'tech-adapter'],
      customChecklistLabels: ['Pasaporte copia'],
      favoriteRestaurantIds: ['rest-1', 'rest-2'],
    });

    assert.equal(payload.countryCode, 'JP');
    assert.equal(payload.ownerId, 'user_123');
    assert.equal(payload.hotelName, 'Hotel Granbell Shinjuku');
    assert.deepEqual(payload.allergyIds, ['gluten', 'peanuts']);
    assert.equal('hotelLocalAddress' in payload, false);
    assert.equal('hotelCity' in payload, false);
  });

  it('omits out-of-range coordinates from CountrySnapshot payload', () => {
    const payload = buildCountrySnapshotPayload('user_123', 'VN', {
      hotelLat: 120,
      hotelLng: -250,
    });
    assert.equal('hotelLat' in payload, false);
    assert.equal('hotelLng' in payload, false);
  });

  it('validates and clamps shared expense payloads', () => {
    const exp = buildSharedExpensePayload('uid_1', 'Ana', {
      label: '  Ramen Ichiran  ',
      category: 'food',
      amountLocal: 2400,
      amountHome: 14.823,
      currencyCode: 'jpy',
    });
    assert.equal(exp.label, 'Ramen Ichiran');
    assert.equal(exp.category, 'food');
    assert.equal(exp.amountLocal, 2400);
    assert.equal(exp.amountHome, 14.82);
    assert.equal(exp.currencyCode, 'JPY');

    assert.throws(() =>
      buildSharedExpensePayload('uid_1', 'Ana', {
        label: '   ',
        category: 'food',
        amountLocal: 100,
        amountHome: 1,
        currencyCode: 'EUR',
      })
    );
  });

  it('validates shared stop payloads and omits empty optional fields', () => {
    const stop = buildSharedStopPayload('uid_2', {
      dayNumber: 3,
      title: 'Templo Senso-ji',
      notes: '   ',
      timeSlot: '09:00',
    });
    assert.equal(stop.dayNumber, 3);
    assert.equal(stop.title, 'Templo Senso-ji');
    assert.equal(stop.timeSlot, '09:00');
    assert.equal('notes' in stop, false);
    assert.equal(stop.isVisited, false);
  });
});
