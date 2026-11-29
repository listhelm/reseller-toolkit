import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, parseRows, stringify } from '../src/csv.js';
import { convert, read, write } from '../src/convert.js';
import { EBAY_ACTION_HEADER, fromEbayRow, toEbayDraft, toEbayHtml } from '../src/ebay.js';
import { fromShopifyRows, handleize, toShopifyRows } from '../src/shopify.js';
import { parseArgs, run } from '../bin/reseller-toolkit.js';

const example = readFileSync(new URL('../examples/shopify-products.csv', import.meta.url), 'utf8');

test('parses quotes, doubled quotes, line breaks in fields, CRLF and a BOM', () => {
  assert.deepEqual(parseRows('﻿a,b\r\n"x, y","say ""hi""\nthere"\n'), [
    ['a', 'b'],
    ['x, y', 'say "hi"\nthere'],
  ]);
  assert.deepEqual(parse('a,b\n1\n'), [{ a: '1', b: '' }]);
  assert.deepEqual(parse(''), []);
  assert.throws(() => parseRows('"open'), /quoted field/);
});

test('writes CSV that reads back the same', () => {
  const records = [{ a: 'x, y', b: 'say "hi"' }, { a: ' pad', b: null }];
  assert.deepEqual(parse(stringify(records, ['a', 'b'])), [
    { a: 'x, y', b: 'say "hi"' },
    { a: ' pad', b: '' },
  ]);
});

test('reads a Shopify export, merging image rows into their product', () => {
  const [jeans, shoes] = read(example, 'shopify');
  assert.equal(jeans.title, "Vintage Levi's 501 Jeans W32 L30");
  assert.equal(jeans.description, 'Medium wash, button fly.\nLight fading at the knees.');
  assert.deepEqual(jeans.images, ['https://example.com/img/den-001-front.jpg', 'https://example.com/img/den-001-back.jpg']);
  assert.deepEqual(jeans.tags, ['vintage', 'denim']);
  assert.equal(shoes.sku, 'SNK-014');
});

test('reads older Shopify column names too', () => {
  const [l] = fromShopifyRows([{ Handle: 'h', Title: 'T', 'Body (HTML)': '<p>A &amp; B</p>', 'Variant SKU': 'S1', 'Variant Price': '9.5', 'Image Src': 'https://x/1.jpg' }, { Handle: '' }]);
  assert.deepEqual([l.sku, l.price, l.description, l.images[0]], ['S1', '9.5', 'A & B', 'https://x/1.jpg']);
});

test('writes Shopify rows as drafts by default, one extra row per image', () => {
  const rows = toShopifyRows({ title: 'Blue Mug & Saucer', price: 12, images: ['https://x/1.jpg', 'https://x/2.jpg'], description: 'One\n\nTwo < 3' });
  assert.equal(rows.length, 2);
  assert.equal(rows[0]['URL handle'], 'blue-mug-and-saucer');
  assert.equal(rows[0].Status, 'draft');
  assert.equal(rows[0]['Published on online store'], 'false');
  assert.equal(rows[0].Price, '12.00');
  assert.equal(rows[0].Description, '<p>One</p><p>Two &lt; 3</p>');
  assert.deepEqual(rows[1], { 'URL handle': 'blue-mug-and-saucer', 'Product image URL': 'https://x/2.jpg', 'Image position': 2 });
  assert.equal(toShopifyRows({ title: 'A' }, { status: 'active' })[0]['Published on online store'], 'true');
  assert.equal(handleize('Café Crème!'), 'cafe-creme');
});

test('writes eBay draft rows with warnings for what eBay would reject', () => {
  const { row, warnings } = toEbayDraft({
    title: 'x'.repeat(90),
    price: '20',
    condition: 'used',
    images: ['https://x/a b.jpg', 'http://insecure/1.jpg'],
    upc: '0123-4567-8905',
  });
  assert.equal(row[EBAY_ACTION_HEADER], 'Draft');
  assert.equal(row.Title.length, 80);
  assert.equal(row['Condition ID'], 3000);
  assert.equal(row['Item photo URL'], 'https://x/a%20b.jpg');
  assert.equal(row.UPC, '012345678905');
  assert.equal(row.Price, '20.00');
  assert.equal(row.Format, 'FixedPrice');
  assert.equal(warnings.length, 3);
  assert.equal(toEbayDraft({ format: 'Auction', images: Array(30).fill('https://x/1.jpg'), categoryId: 1 }).warnings.length, 1);
  assert.equal(toEbayHtml('<p>kept</p>'), '<p>kept</p>');
});

test('reads eBay files, skipping #INFO rows', () => {
  const text = `#INFO,Version=1.0\n${EBAY_ACTION_HEADER},Custom label (SKU),Category ID,Title,Price,Quantity,Item photo URL,Condition ID,Description\nDraft,S1,11483,Jeans,45.00,2,https://x/1.jpg|https://x/2.jpg,1000,<p>A<br>B</p>\n`;
  const [l] = read(text, 'ebay');
  assert.deepEqual([l.sku, l.categoryId, l.quantity, l.condition, l.description], ['S1', '11483', 2, 'new', 'A\nB']);
  assert.deepEqual(l.images, ['https://x/1.jpg', 'https://x/2.jpg']);
  assert.equal(fromEbayRow({ 'Condition ID': '3000' }).condition, 'used');
  assert.equal(fromEbayRow({}).condition, '');
});

test('converts a Shopify export to eBay drafts and back', () => {
  const ebay = convert(example, 'shopify', 'ebay', { categoryId: '11483', condition: 'used' });
  assert.equal(ebay.count, 2);
  assert.deepEqual(ebay.warnings, []);
  const back = read(ebay.csv, 'ebay');
  assert.equal(back[0].images.length, 2);
  assert.equal(back[1].condition, 'used');
  const shopify = write(back, 'shopify');
  assert.equal(read(shopify.csv, 'shopify')[0].title, "Vintage Levi's 501 Jeans W32 L30");
  assert.match(convert(example, 'shopify', 'ebay').warnings[0], /Category ID/);
  assert.throws(() => read('', 'amazon'), /Unknown format/);
  assert.throws(() => write([], 'amazon'), /Unknown format/);
});

test('command line: fees, compare, convert and help', () => {
  let out = '';
  let err = '';
  const o = (s) => (out += s);
  const e = (s) => (err += s);
  assert.deepEqual(parseArgs(['fees', 'ebay', '--tax-rate', '8', '--flag']), { positional: ['fees', 'ebay'], flags: { taxRate: '8', flag: 'yes' } });
  assert.equal(run(['fees', 'ebay', '--price', '40', '--shipping', '8', '--tax-rate', '8', '--cost', '10', '--label', '8', '--other', '1'], o, e), 0);
  assert.match(out, /Profit: \$21\.55/);
  assert.match(out, /Break-even price: \$14\.74/);
  out = '';
  assert.equal(run(['compare', '--price', '40'], o, e), 0);
  assert.equal(out.trim().split('\n').length, 6);
  out = '';
  const file = new URL('../examples/shopify-products.csv', import.meta.url).pathname;
  assert.equal(run(['convert', 'shopify', 'ebay', file, '--category-id', '11483'], o, e), 0);
  assert.match(out, /^Action\(SiteID=US/);
  assert.match(err, /2 listing\(s\) converted/);
  assert.equal(run(['convert'], o, e), 1);
  assert.equal(run([], o, e), 0);
  assert.equal(run(['bogus'], o, e), 1);
});
