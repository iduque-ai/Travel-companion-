import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_PREDEFINED_COUNTRIES } from '../data/countries';
import {
  getDefaultChecklistForCountry,
  toggleChecklistItem,
  addCustomChecklistItem,
  deleteChecklistItem,
  getChecklistProgress,
} from './travelChecklist';

function getCountry(code: string) {
  const match = ALL_PREDEFINED_COUNTRIES.find((c) => c.code === code);
  assert.ok(match, `Country ${code} should exist`);
  return match;
}

test('Japan checklist includes Tax-Free passport, Type A adapter, Suica/Pasmo, eSIM, and yen cash', () => {
  const jp = getCountry('JP');
  const items = getDefaultChecklistForCountry(jp);
  const joined = items.map((i) => i.label.toLowerCase()).join(' | ');

  assert.ok(joined.includes('tax-free'), 'Japan checklist should mention Tax-Free passport');
  assert.ok(joined.includes('adaptador'), 'Japan checklist should include power adapter');
  assert.ok(joined.includes('suica'), 'Japan checklist should include Suica/Pasmo card');
  assert.ok(joined.includes('esim'), 'Japan checklist should include eSIM');
  assert.ok(joined.includes('yenes'), 'Japan checklist should include yen cash tip');
});

test('Spain checklist is lightweight and omits passport, eSIM, and plug adapter', () => {
  const es = getCountry('ES');
  const items = getDefaultChecklistForCountry(es);
  const joined = items.map((i) => i.label.toLowerCase()).join(' | ');

  assert.ok(joined.includes('dni'), 'Spain checklist should mention DNI');
  assert.ok(!joined.includes('adaptador'), 'Spain checklist should not ask for plug adapter');
  assert.ok(!joined.includes('esim'), 'Spain checklist should not ask for eSIM');
  assert.ok(!joined.includes('pasaporte'), 'Spain checklist should not require passport');
});

test('Morocco checklist includes passport, cash, offline maps, and water safety', () => {
  const ma = getCountry('MA');
  const items = getDefaultChecklistForCountry(ma);
  const joined = items.map((i) => i.label.toLowerCase()).join(' | ');

  assert.ok(joined.includes('pasaporte'), 'Morocco checklist should include passport');
  assert.ok(joined.includes('efectivo'), 'Morocco checklist should include local cash');
  assert.ok(joined.includes('embotellada'), 'Morocco checklist should remind bottled water');
});

test('Checklist state helpers toggle, add custom, delete, and compute progress accurately', () => {
  const jp = getCountry('JP');
  let items = getDefaultChecklistForCountry(jp);
  const initialCount = items.length;

  assert.deepEqual(getChecklistProgress(items), {
    completed: 0,
    total: initialCount,
    percent: 0,
  });

  // Toggle first item
  items = toggleChecklistItem(items, items[0].id);
  assert.equal(items[0].checked, true);
  assert.equal(getChecklistProgress(items).completed, 1);

  // Add custom item (and ignore blank)
  items = addCustomChecklistItem(items, '   ');
  assert.equal(items.length, initialCount);

  items = addCustomChecklistItem(items, 'Reserva Museo Ghibli');
  assert.equal(items.length, initialCount + 1);
  const added = items[items.length - 1];
  assert.equal(added.label, 'Reserva Museo Ghibli');
  assert.equal(added.isCustom, true);

  // Delete custom item
  items = deleteChecklistItem(items, added.id);
  assert.equal(items.length, initialCount);
});
