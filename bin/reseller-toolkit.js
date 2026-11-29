#!/usr/bin/env node
// reseller-toolkit fees ebay --price 40 --shipping 8 --tax-rate 8 --cost 10
// reseller-toolkit compare --price 40 --shipping 8 --cost 10
// reseller-toolkit convert shopify ebay products.csv --category-id 11483 > drafts.csv
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { breakEvenPrice, compareMarketplaces, MARKETPLACES, saleResult } from '../src/fees.js';
import { convert } from '../src/convert.js';

const HELP = `reseller-toolkit: marketplace fees and listing CSV conversion

  reseller-toolkit fees <marketplace> --price 40 [--shipping 8] [--tax-rate 8] [--cost 10] [--label 8] [--other 1] [--category media]
  reseller-toolkit compare --price 40 [--shipping 8] [--cost 10]
  reseller-toolkit convert <from> <to> <file.csv> [--category-id 11483] [--status draft]

Marketplaces: ${Object.keys(MARKETPLACES).join(', ')}
Formats: shopify, ebay (Seller Hub drafts template)
Calculators in the browser: https://listhelm.com/tools`;

export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[key] = 'yes';
      else {
        flags[key] = next;
        i += 1;
      }
    } else positional.push(a);
  }
  return { positional, flags };
}

const money = (n) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`;
const SALE_KEYS = ['price', 'shipping', 'taxRate', 'cost', 'label', 'other'];
const split = (flags) => {
  const inputs = { options: {} };
  for (const [k, v] of Object.entries(flags)) (SALE_KEYS.includes(k) ? inputs : inputs.options)[k] = v;
  return inputs;
};

export function run(argv, out = (s) => process.stdout.write(s), err = (s) => process.stderr.write(s)) {
  const { positional, flags } = parseArgs(argv);
  const [command, ...rest] = positional;
  if (command === 'fees') {
    const inputs = split(flags);
    const r = saleResult(rest[0], inputs);
    const be = breakEvenPrice(rest[0], inputs);
    out(
      [
        r.marketplace,
        ...r.lines.map((l) => `  ${l.label}: ${money(l.amount)}`),
        `  Fees: ${money(r.fees)} (${r.feeRate}%)`,
        `  Payout: ${money(r.payout)}`,
        `  Profit: ${money(r.profit)} (${r.margin}%)`,
        ...(be == null ? [] : [`  Break-even price: ${money(be)}`]),
      ].join('\n') + '\n',
    );
    return 0;
  }
  if (command === 'compare') {
    const rows = compareMarketplaces(split(flags));
    out(rows.map((r) => `${r.marketplace.padEnd(9)} fees ${money(r.fees).padStart(9)}  payout ${money(r.payout).padStart(9)}  profit ${money(r.profit).padStart(9)}`).join('\n') + '\n');
    return 0;
  }
  if (command === 'convert') {
    const [from, to, file] = rest;
    if (!from || !to || !file) {
      err(`${HELP}\n`);
      return 1;
    }
    const { csv, warnings, count } = convert(readFileSync(file, 'utf8'), from, to, flags);
    out(csv);
    for (const w of warnings) err(`warning: ${w}\n`);
    err(`${count} listing(s) converted from ${from} to ${to}\n`);
    return 0;
  }
  out(`${HELP}\n`);
  return command && command !== 'help' ? 1 : 0;
}

const isMain = (() => {
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isMain) {
  try {
    process.exitCode = run(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`error: ${e.message}\n`);
    process.exitCode = 1;
  }
}
