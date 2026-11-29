// Marketplace seller fees for US sales, as plain functions with no
// dependencies. Each marketplace's `fees(sale, options)` returns its fee
// lines as { label, amount } in dollars, rounded to the cent the way the
// marketplace bills them. `sale` is { price, shipping, tax }: what the buyer
// pays for the item, for shipping and in sales tax.
//
// Every rate comes from the marketplace's own fee page, listed in `sources`,
// and `checked` is the day those pages were read. Fees change: check the
// source before relying on a number, and open an issue or pull request when
// one is out of date.
//
// Live calculators with the same math: https://listhelm.com/tools

/** To the cent, half up, without binary noise (2.275 rounds to 2.28). */
export const cents = (n) => Math.round(Number(((Number(n) || 0) * 100).toPrecision(12))) / 100;

/** A percentage of a base, to the cent. */
export const pct = (rate, base) => cents((rate * base) / 100);

/**
 * A fee on a tiered rate. `tiers` is [[upTo, ratePercent], ...] with the
 * last tier's upTo Infinity: 13.6% up to $7,500 and 2.35% above is
 * [[7500, 13.6], [Infinity, 2.35]].
 */
export function tiered(tiers, base) {
  let fee = 0;
  let from = 0;
  for (const [upTo, rate] of tiers) {
    if (base <= from) break;
    fee += (rate * (Math.min(base, upTo) - from)) / 100;
    from = upTo;
  }
  return cents(fee);
}

/** A money value as a number of dollars: blanks, letters and negatives are 0. */
export const amount = (value) => {
  const n = Number(String(value ?? '').replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const total = (s) => s.price + s.shipping + s.tax;

const EBAY_CATEGORIES = {
  most: { label: 'Most categories', tiers: [[7500, 13.6], [Infinity, 2.35]] },
  media: { label: 'Books, movies, TV and music (not vinyl)', tiers: [[7500, 15.3], [Infinity, 2.35]] },
  cards: { label: 'Trading cards, comics, coins and paper money', tiers: [[7500, 13.25], [Infinity, 2.35]] },
  sneakers: { label: 'Athletic shoes', tiers: [[7500, 13.6], [Infinity, 2.35]] },
  guitars: { label: 'Guitars and basses', tiers: [[7500, 6.7], [Infinity, 2.35]] },
};

const WHATNOT_CATEGORIES = {
  most: { label: 'Most categories', rate: 8, capAt: Infinity },
  collectibles: { label: 'Cards, comics, toys and hobbies', rate: 8, capAt: 1500 },
  coins: { label: 'Coins and money', rate: 4, capAt: 1500 },
};

export const MARKETPLACES = {
  ebay: {
    name: 'eBay',
    checked: '2026-11-28',
    calculator: 'https://listhelm.com/tools/ebay-fee-calculator',
    sources: [
      'https://www.ebay.com/help/selling-fees/selling/selling-fees?id=4822',
      'https://www.ebay.com/help/policies/selling-policies/seller-standards-policy?id=4347',
    ],
    note: 'Sellers without a Basic or higher eBay Store. Final value fee on the total sale: item, shipping and sales tax.',
    options: {
      category: Object.keys(EBAY_CATEGORIES),
      topRated: ['no', 'yes'],
      adRate: 'Promoted Listings ad rate in percent, when the sale came from the ad',
    },
    fees(sale, options = {}) {
      const category = EBAY_CATEGORIES[options.category] || EBAY_CATEGORIES.most;
      const base = total(sale);
      // Athletic shoes with a total sale of $150 or more: 8%, no per-order fee.
      const premiumSneakers = options.category === 'sneakers' && base >= 150;
      // Top Rated Plus: 10% off the percentage part.
      const off = options.topRated === 'yes' ? 0.9 : 1;
      const fvf = premiumSneakers ? pct(8 * off, base) : tiered(category.tiers.map(([upTo, rate]) => [upTo, rate * off]), base);
      const lines = [{ label: options.topRated === 'yes' ? 'Final value fee (Top Rated Plus, 10% off)' : 'Final value fee', amount: fvf }];
      if (!premiumSneakers) lines.push({ label: 'Per-order fee', amount: base > 10 ? 0.4 : 0.3 });
      const ad = Number(options.adRate) || 0;
      if (ad) lines.push({ label: `Promoted Listings ad fee (${ad}%)`, amount: pct(ad, base) });
      return lines;
    },
  },
  depop: {
    name: 'Depop',
    checked: '2026-11-28',
    calculator: 'https://listhelm.com/tools/depop-fee-calculator',
    sources: [
      'https://depophelp.zendesk.com/hc/en-gb/articles/360001791127',
      'https://news.depop.com/depop-removes-selling-fees-in-the-united-states-evolves-fee-structure/',
    ],
    note: 'US sellers: no selling fee, payment processing on the total with shipping and tax.',
    options: { boosted: ['no', 'yes'] },
    fees: (sale, options = {}) => [
      { label: 'Payment processing (3.3% + $0.45)', amount: cents(pct(3.3, total(sale)) + 0.45) },
      ...(options.boosted === 'yes' ? [{ label: 'Boosted listing fee (12%)', amount: pct(12, sale.price + sale.shipping) }] : []),
    ],
  },
  whatnot: {
    name: 'Whatnot',
    checked: '2026-11-28',
    calculator: 'https://listhelm.com/tools/whatnot-fee-calculator',
    sources: ['https://help.whatnot.com/hc/en-us/articles/4847069165965'],
    note: 'Standard rates from the fee page; high-volume seller discounts are not included.',
    options: { category: Object.keys(WHATNOT_CATEGORIES) },
    fees(sale, options = {}) {
      const category = WHATNOT_CATEGORIES[options.category] || WHATNOT_CATEGORIES.most;
      return [
        { label: `Commission (${category.rate}%)`, amount: pct(category.rate, Math.min(sale.price, category.capAt)) },
        { label: 'Payment processing (2.9% + $0.30)', amount: cents(pct(2.9, total(sale)) + 0.3) },
      ];
    },
  },
  poshmark: {
    name: 'Poshmark',
    checked: '2026-11-28',
    calculator: 'https://listhelm.com/tools/poshmark-fee-calculator',
    sources: ['https://poshmark.com/fee_policy'],
    note: 'US sales. The buyer pays shipping, so only the item price counts.',
    options: {},
    fees: (sale) => [
      sale.price <= 15 ? { label: 'Commission (flat $2.95)', amount: Math.min(2.95, sale.price) } : { label: 'Commission (20%)', amount: pct(20, sale.price) },
    ],
  },
  mercari: {
    name: 'Mercari',
    checked: '2026-11-28',
    calculator: 'https://listhelm.com/tools/mercari-fee-calculator',
    sources: ['https://www.mercari.com/us/help_center/article/169/'],
    note: 'Listings created or updated since January 6, 2025.',
    options: { instantPay: ['no', 'yes'] },
    fees: (sale, options = {}) => [
      { label: 'Selling fee (10%)', amount: pct(10, sale.price + sale.shipping) },
      ...(options.instantPay === 'yes' ? [{ label: 'Instant Pay', amount: 3 }] : []),
    ],
  },
  etsy: {
    name: 'Etsy',
    checked: '2026-11-28',
    calculator: 'https://listhelm.com/tools/etsy-fee-calculator',
    sources: ['https://www.etsy.com/legal/fees/', 'https://help.etsy.com/hc/articles/115015628847'],
    note: 'US shops. Offsite Ads are 15%, or 12% for shops over $10,000 a year, capped at $100 an order.',
    options: { offsite: ['0', '12', '15'] },
    fees(sale, options = {}) {
      const lines = [
        { label: 'Listing fee', amount: 0.2 },
        { label: 'Transaction fee (6.5%)', amount: pct(6.5, sale.price + sale.shipping) },
        { label: 'Payment processing (3% + $0.25)', amount: cents(pct(3, total(sale)) + 0.25) },
      ];
      const offsite = Number(options.offsite) || 0;
      if (offsite) lines.push({ label: `Offsite Ads (${offsite}%)`, amount: Math.min(100, pct(offsite, sale.price + sale.shipping)) });
      return lines;
    },
  },
};

function marketplace(key) {
  const m = MARKETPLACES[String(key).toLowerCase()];
  if (!m) throw new Error(`Unknown marketplace "${key}". Known: ${Object.keys(MARKETPLACES).join(', ')}`);
  return m;
}

/**
 * Fees, payout and profit for one sale.
 * inputs: { price, shipping, taxRate (percent), cost, label (your postage),
 * other (packaging and the rest), options (the marketplace's own choices) }.
 */
export function saleResult(key, inputs = {}) {
  const m = marketplace(key);
  const price = amount(inputs.price);
  const shipping = amount(inputs.shipping);
  const tax = cents((amount(inputs.taxRate) / 100) * (price + shipping));
  const sale = { price, shipping, tax };
  const lines = m.fees(sale, inputs.options || {}).filter((line) => line.amount > 0);
  const fees = cents(lines.reduce((sum, line) => sum + line.amount, 0));
  const revenue = cents(price + shipping);
  const payout = cents(revenue - fees);
  const costs = cents(amount(inputs.cost) + amount(inputs.label) + amount(inputs.other));
  const profit = cents(payout - costs);
  return {
    marketplace: m.name,
    sale,
    lines,
    fees,
    revenue,
    payout,
    costs,
    profit,
    margin: revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : 0,
    feeRate: revenue > 0 ? Math.round((fees / revenue) * 1000) / 10 : 0,
  };
}

/**
 * The lowest item price, to the cent, at which the sale stops losing money.
 * Null when there are no costs, or no price up to $100,000 covers them.
 */
export function breakEvenPrice(key, inputs = {}) {
  const at = (price) => saleResult(key, { ...inputs, price }).profit;
  if (amount(inputs.cost) + amount(inputs.label) + amount(inputs.other) <= 0) return null;
  if (at(100000) < 0) return null;
  let low = 0;
  let high = 10000000;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (at(mid / 100) >= 0) high = mid;
    else low = mid;
  }
  return high / 100;
}

/** The same sale on every marketplace, cheapest fees first. */
export function compareMarketplaces(inputs = {}) {
  return Object.keys(MARKETPLACES)
    .map((key) => ({ key, ...saleResult(key, inputs) }))
    .sort((a, b) => a.fees - b.fees);
}
