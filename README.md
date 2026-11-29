# reseller-toolkit

Free, open-source tools for people who resell on online marketplaces:

- **Fee and profit math** for eBay, Depop, Whatnot, Poshmark, Mercari and Etsy (US), with the source page and the date each fee was checked.
- **Listing CSV conversion** between a Shopify product export and eBay's Seller Hub bulk drafts template, in both directions.
- A small **command line tool** and a **JavaScript library** with no dependencies.

Prefer a page in the browser? The same fee math runs in the free calculators at **[listhelm.com/tools](https://listhelm.com/tools)**.

## Install

Needs Node.js 18 or later.

```sh
git clone https://github.com/listhelm/reseller-toolkit.git
cd reseller-toolkit
node bin/reseller-toolkit.js help
```

Or run it straight from GitHub:

```sh
npx github:listhelm/reseller-toolkit compare --price 40 --shipping 8 --cost 10
```

## What a sale costs you

```sh
$ reseller-toolkit fees ebay --price 40 --shipping 8 --tax-rate 8 --cost 10 --label 8 --other 1
eBay
  Final value fee: $7.05
  Per-order fee: $0.40
  Fees: $7.45 (15.5%)
  Payout: $40.55
  Profit: $21.55 (44.9%)
  Break-even price: $14.74
```

| Flag | Meaning |
| --- | --- |
| `--price` | What the buyer pays for the item |
| `--shipping` | Shipping the buyer pays |
| `--tax-rate` | The buyer's sales tax rate, in percent (some marketplaces charge fees on it) |
| `--cost` | What the item cost you |
| `--label` | What you pay to ship it |
| `--other` | Packaging and anything else |

Marketplace options:

| Marketplace | Options |
| --- | --- |
| `ebay` | `--category most\|media\|cards\|sneakers\|guitars`, `--top-rated yes`, `--ad-rate 5` |
| `depop` | `--boosted yes` |
| `whatnot` | `--category most\|collectibles\|coins` |
| `poshmark` | none |
| `mercari` | `--instant-pay yes` |
| `etsy` | `--offsite 12\|15` |

The same sale on every marketplace, cheapest first:

```sh
$ reseller-toolkit compare --price 40 --shipping 8 --cost 10
Depop     fees     $2.03  payout    $45.97  profit    $35.97
Mercari   fees     $4.80  payout    $43.20  profit    $33.20
Whatnot   fees     $4.89  payout    $43.11  profit    $33.11
Etsy      fees     $5.01  payout    $42.99  profit    $32.99
eBay      fees     $6.93  payout    $41.07  profit    $31.07
Poshmark  fees     $8.00  payout    $40.00  profit    $30.00
```

### Where the fees come from

Every rate is taken from the marketplace's own fee page. `MARKETPLACES.<name>.sources` lists the pages and `checked` is the day they were read (2026-11-28 for all of them). Marketplaces change fees: check the source before you rely on a number, and open an issue or pull request when one is out of date.

| Marketplace | Fee page |
| --- | --- |
| eBay | [Selling fees](https://www.ebay.com/help/selling-fees/selling/selling-fees?id=4822) |
| Depop | [Selling fees](https://depophelp.zendesk.com/hc/en-gb/articles/360001791127) |
| Whatnot | [Seller fees](https://help.whatnot.com/hc/en-us/articles/4847069165965) |
| Poshmark | [Fee policy](https://poshmark.com/fee_policy) |
| Mercari | [Selling fees](https://www.mercari.com/us/help_center/article/169/) |
| Etsy | [Fees and payments policy](https://www.etsy.com/legal/fees/) |

Not included: eBay Store subscriber rates, Whatnot's high-volume discounts, international fees.

## Convert listing CSVs

Shopify product export to eBay bulk drafts:

```sh
reseller-toolkit convert shopify ebay products_export.csv --category-id 11483 --condition used > ebay-drafts.csv
```

Then upload `ebay-drafts.csv` in eBay Seller Hub under Reports > Uploads. The listings arrive as drafts, so nothing goes live until you review them.

eBay file back to a Shopify import file:

```sh
reseller-toolkit convert ebay ebay-drafts.csv shopify > shopify-import.csv
```

Shopify products are written as drafts (`--status active` to publish them on import).

| Flag | Meaning |
| --- | --- |
| `--category-id` | eBay category ID for rows that have none. eBay needs one for every draft. |
| `--condition` | `new` (1000) or `used` (3000) for rows that have none |
| `--action-header` | The first header cell from your own eBay template, if it differs from the US default |
| `--status` | Shopify status: `draft` (default), `active` or `archived` |

What the converter takes care of:

- Shopify image rows (same URL handle, one image per row) become eBay's pipe-separated photo list, and back.
- Titles over eBay's 80 characters are cut, with a warning.
- Photo URLs that are not `https://` are dropped, with a warning; spaces become `%20`.
- Plain-text descriptions become the simple HTML eBay and Shopify expect; HTML is turned back into text when reading.
- Both Shopify's current column names (`URL handle`, `Description`, `Price`, `Product image URL`) and the older ones (`Handle`, `Body (HTML)`, `Variant Price`, `Image Src`) are read.
- eBay's `#INFO` rows above the header are skipped.

Warnings go to stderr, the CSV to stdout. Products with several variants keep the first variant only.

Column references: [Shopify product CSV](https://help.shopify.com/en/manual/products/import-export/using-csv), [eBay uploadable templates](https://pages.ebay.com/sh/reports/help/uploadable-file-feeds).

## As a library

```js
import { saleResult, breakEvenPrice, compareMarketplaces, convert } from './src/index.js';

saleResult('mercari', { price: 30, shipping: 7, cost: 6 }).profit; // 27.3
breakEvenPrice('poshmark', { cost: 12 }); // 14.95
const { csv, warnings } = convert(shopifyCsvText, 'shopify', 'ebay', { categoryId: '11483' });
```

Every listing passes through one shape:

```js
{ sku, title, description, price, quantity, condition, conditionId, images: [], upc, brand, type, tags: [], categoryId, weightGrams, format }
```

## Tests

```sh
npm test
```

## Contributing

Fee changes, new marketplaces and new CSV formats are welcome. A fee change needs a link to the marketplace's own page and an updated worked example in `test/fees.test.js`.

## About

Made by [ListHelm](https://listhelm.com), which identifies each item from one scan, writes the listing and publishes it to eBay, Amazon, Walmart, Shopify and more, keeping inventory in sync across channels.

MIT licensed.
