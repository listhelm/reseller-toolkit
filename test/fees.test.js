import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amount, breakEvenPrice, cents, compareMarketplaces, MARKETPLACES, pct, saleResult, tiered } from '../src/fees.js';

const lines = (key, inputs) => saleResult(key, inputs).lines;

test('rounds to the cent, half up, without binary noise', () => {
  assert.equal(cents(2.275), 2.28);
  assert.equal(cents(1.005), 1.01);
  assert.equal(cents('x'), 0);
  assert.equal(pct(6.5, 35), 2.28);
});

test('reads money values, and anything else as 0', () => {
  assert.equal(amount('$1,250.50'), 1250.5);
  assert.equal(amount(''), 0);
  assert.equal(amount('-5'), 0);
  assert.equal(amount('abc'), 0);
});

test('works out tiered rates on each part', () => {
  const tiers = [[7500, 13.6], [Infinity, 2.35]];
  assert.equal(tiered(tiers, 100), 13.6);
  assert.equal(tiered(tiers, 10000), 1078.75);
  assert.equal(tiered(tiers, 0), 0);
});

test('adds up payout, profit, margin and fee rate from the rounded lines', () => {
  const r = saleResult('ebay', { price: 40, shipping: 8, taxRate: 8, cost: 10, label: 8, other: 1 });
  assert.deepEqual(r.sale, { price: 40, shipping: 8, tax: 3.84 });
  assert.equal(r.fees, 7.45);
  assert.equal(r.payout, 40.55);
  assert.equal(r.profit, 21.55);
  assert.equal(r.margin, 44.9);
  assert.equal(r.feeRate, 15.5);
});

test('finds the exact break-even price, or none', () => {
  const inputs = { shipping: 8, taxRate: 8, cost: 10, label: 8, other: 1 };
  const at = breakEvenPrice('ebay', inputs);
  assert.equal(at, 14.74);
  assert.ok(saleResult('ebay', { ...inputs, price: at }).profit >= 0);
  assert.ok(saleResult('ebay', { ...inputs, price: at - 0.01 }).profit < 0);
  assert.equal(breakEvenPrice('ebay', { price: 40 }), null);
  assert.equal(breakEvenPrice('poshmark', { cost: 1e9 }), null);
});

test('eBay: category rates, per-order fee, sneakers, Top Rated Plus and ads', () => {
  assert.deepEqual(lines('ebay', { price: 10 })[1], { label: 'Per-order fee', amount: 0.3 });
  const fvf = (category) => lines('ebay', { price: 100, options: { category } })[0].amount;
  assert.equal(fvf('media'), 15.3);
  assert.equal(fvf('cards'), 13.25);
  assert.equal(fvf('guitars'), 6.7);
  assert.equal(fvf('unknown'), 13.6);
  assert.deepEqual(lines('ebay', { price: 150, options: { category: 'sneakers' } }), [{ label: 'Final value fee', amount: 12 }]);
  assert.equal(lines('ebay', { price: 100, options: { topRated: 'yes' } })[0].amount, 12.24);
  assert.deepEqual(lines('ebay', { price: 100, options: { adRate: '5' } })[2], { label: 'Promoted Listings ad fee (5%)', amount: 5 });
});

test('Depop: 3.3% + $0.45 on the total, 12% when boosted', () => {
  assert.deepEqual(lines('depop', { price: 35, shipping: 6, taxRate: 8 }), [{ label: 'Payment processing (3.3% + $0.45)', amount: 1.91 }]);
  assert.equal(lines('depop', { price: 35, shipping: 6, options: { boosted: 'yes' } })[1].amount, 4.92);
});

test('Whatnot: 8% on the price, capped categories, 2.9% + $0.30 on the order', () => {
  assert.deepEqual(lines('whatnot', { price: 50, shipping: 5, taxRate: 8 }), [
    { label: 'Commission (8%)', amount: 4 },
    { label: 'Payment processing (2.9% + $0.30)', amount: 2.02 },
  ]);
  assert.equal(lines('whatnot', { price: 2000, options: { category: 'collectibles' } })[0].amount, 120);
  assert.equal(lines('whatnot', { price: 2000, options: { category: 'coins' } })[0].amount, 60);
  assert.equal(saleResult('whatnot', { price: 1000, shipping: 5, options: { category: 'collectibles' } }).fees, 109.45);
});

test('Poshmark: $2.95 up to $15, 20% above', () => {
  assert.equal(lines('poshmark', { price: 15 })[0].amount, 2.95);
  assert.equal(lines('poshmark', { price: 15.01 })[0].amount, 3);
  assert.equal(saleResult('poshmark', { price: 2 }).fees, 2);
});

test('Mercari: 10% of item and shipping, $3 Instant Pay', () => {
  assert.deepEqual(lines('mercari', { price: 30, shipping: 7 }), [{ label: 'Selling fee (10%)', amount: 3.7 }]);
  assert.equal(saleResult('mercari', { price: 30, options: { instantPay: 'yes' } }).fees, 6);
});

test('Etsy: listing, transaction and processing fees, Offsite Ads capped at $100', () => {
  assert.equal(saleResult('etsy', { price: 30, shipping: 5, taxRate: 8 }).fees, 3.86);
  assert.equal(lines('etsy', { price: 100, options: { offsite: '15' } })[3].amount, 15);
  assert.equal(lines('etsy', { price: 2000, options: { offsite: '15' } })[3].amount, 100);
});

test('compares every marketplace, cheapest first', () => {
  const rows = compareMarketplaces({ price: 40, shipping: 8 });
  assert.equal(rows.length, Object.keys(MARKETPLACES).length);
  for (let i = 1; i < rows.length; i += 1) assert.ok(rows[i - 1].fees <= rows[i].fees);
});

test('rejects an unknown marketplace, and every marketplace cites its sources', () => {
  assert.throws(() => saleResult('nope', {}), /Unknown marketplace/);
  for (const m of Object.values(MARKETPLACES)) {
    assert.ok(m.sources.length && m.sources.every((s) => s.startsWith('https://')));
    assert.match(m.checked, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(m.calculator.startsWith('https://listhelm.com/tools/'));
  }
});
