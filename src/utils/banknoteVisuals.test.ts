import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isCoinDenomination,
  formatBanknoteBadgeText,
  buildBanknoteVisualTheme,
} from './banknoteVisuals.ts';

describe('banknoteVisuals', () => {
  it('classifies JPY 100 and 500 as coins and 1000+ as banknotes', () => {
    assert.equal(
      isCoinDenomination({ value: 100, short: '100 ¥', full: '100 ¥', note: 'Moneda plata', band: '#94A3B8' }, 'JPY'),
      true
    );
    assert.equal(
      isCoinDenomination({ value: 500, short: '500 ¥', full: '500 ¥', note: 'Moneda dorada', band: '#D97706' }, 'JPY'),
      true
    );
    assert.equal(
      isCoinDenomination({ value: 1000, short: '1.000 ¥', full: '1.000 ¥', note: 'Billete azul', band: '#2563EB' }, 'JPY'),
      false
    );
  });

  it('classifies all Vietnamese Dong polymer notes as banknotes', () => {
    assert.equal(
      isCoinDenomination({ value: 10000, short: '10k', full: '10.000 ₫', note: 'Ocre oscuro', band: '#A16207' }, 'VND'),
      false
    );
    assert.equal(
      isCoinDenomination({ value: 500000, short: '500k', full: '500.000 ₫', note: 'Cian', band: '#0891B2' }, 'VND'),
      false
    );
  });

  it('formats compact denomination text cleanly without currency symbols', () => {
    assert.equal(
      formatBanknoteBadgeText({ value: 10000, short: '10k', full: '10.000 ₫', note: 'Ocre', band: '#A16207' }),
      '10k'
    );
    assert.equal(
      formatBanknoteBadgeText({ value: 1000, short: '1.000 ¥', full: '1.000 ¥', note: 'Azul', band: '#2563EB' }),
      '1.000'
    );
  });

  it('builds balanced hex tints and metal types for coins and bills', () => {
    const goldCoin = buildBanknoteVisualTheme(
      { value: 500, short: '500 ¥', full: '500 ¥', note: 'Moneda latón', band: '#D97706' },
      'JPY'
    );
    assert.equal(goldCoin.kind, 'coin');
    assert.equal(goldCoin.metalType, 'gold');
    assert.match(goldCoin.borderLight, /^#[0-9A-F]{6}$/);

    const blueBill = buildBanknoteVisualTheme(
      { value: 20000, short: '20k', full: '20.000 ₫', note: 'Azul', band: '#2563EB' },
      'VND'
    );
    assert.equal(blueBill.kind, 'bill');
    assert.equal(blueBill.metalType, undefined);
    assert.equal(blueBill.baseHex, '#2563EB');
    assert.match(blueBill.paperTint, /^#[0-9A-F]{6}$/);
  });
});
