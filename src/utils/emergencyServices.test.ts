import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_PREDEFINED_COUNTRIES } from '../data/countries';
import { groupEmergencyServices } from './emergencyServices';

function byCode(code: string) {
  const c = ALL_PREDEFINED_COUNTRIES.find((item) => item.code === code);
  assert.ok(c, `Country ${code} must exist`);
  return c;
}

test('Japan merges 119 ambulance+fire and keeps 110 police separate', () => {
  const grouped = groupEmergencyServices(byCode('JP').emergency);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].number, '119');
  assert.match(grouped[0].title, /Ambulancia y Bomberos/);
  assert.equal(grouped[1].number, '110');
  assert.equal(grouped[1].title, 'Policía');
});

test('Spain merges 112 ambulance+fire and keeps 091 police separate', () => {
  const grouped = groupEmergencyServices(byCode('ES').emergency);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].number, '112');
  assert.equal(grouped[1].number, '091');
});

test('United States collapses identical 911 services into one unified card', () => {
  const grouped = groupEmergencyServices(byCode('US').emergency);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].number, '911');
  assert.equal(grouped[0].kind, 'all');
});

test('Vietnam keeps all three distinct emergency numbers', () => {
  const grouped = groupEmergencyServices(byCode('VN').emergency);
  assert.equal(grouped.length, 3);
  assert.deepEqual(
    grouped.map((g) => g.number),
    ['115', '113', '114']
  );
});
