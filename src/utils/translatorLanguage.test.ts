import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_PREDEFINED_COUNTRIES } from '../data/countries';
import {
  getSmartTargetLanguages,
  getTranslatorStarterExamples,
} from './translatorLanguage';

function byCode(code: string) {
  const found = ALL_PREDEFINED_COUNTRIES.find((c) => c.code === code);
  assert.ok(found, `Country ${code} should exist`);
  return found;
}

test('non-Spanish destinations pair directly with their local language', () => {
  const jp = byCode('JP');
  const jpTargets = getSmartTargetLanguages(jp);
  assert.equal(jpTargets.length, 1);
  assert.equal(jpTargets[0].code, 'ja');
  assert.equal(jpTargets[0].nameEs, 'Japonés');

  const vn = byCode('VN');
  const vnTargets = getSmartTargetLanguages(vn);
  assert.equal(vnTargets.length, 1);
  assert.equal(vnTargets[0].code, 'vi');
});

test('Spain defaults to English instead of Spanish-to-Spanish and offers regional languages', () => {
  const es = byCode('ES');
  const esTargets = getSmartTargetLanguages(es);
  assert.equal(esTargets[0].code, 'en');
  assert.equal(esTargets[0].nameEs, 'Inglés');
  assert.deepEqual(
    esTargets.map((t) => t.code),
    ['en', 'ca', 'eu', 'gl']
  );
});

test('other Spanish-speaking countries default to English instead of Español-to-Español', () => {
  const mx = byCode('MX');
  const mxTargets = getSmartTargetLanguages(mx);
  assert.equal(mxTargets.length, 1);
  assert.equal(mxTargets[0].code, 'en');
  assert.equal(mxTargets[0].nameEs, 'Inglés');
});

test('starter examples match selected target language for Spain regional languages and English', () => {
  const es = byCode('ES');
  const targets = getSmartTargetLanguages(es);

  const enStarters = getTranslatorStarterExamples(es, targets[0]);
  assert.ok(enStarters.length >= 4);
  assert.equal(enStarters[0].target, 'How much is this?');

  const caTarget = targets.find((t) => t.code === 'ca')!;
  const caStarters = getTranslatorStarterExamples(es, caTarget);
  assert.equal(caStarters[0].target, 'Bon dia');

  const euTarget = targets.find((t) => t.code === 'eu')!;
  const euStarters = getTranslatorStarterExamples(es, euTarget);
  assert.ok(euStarters[0].target.includes('Kaixo'));
});
