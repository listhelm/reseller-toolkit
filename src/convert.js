// Convert a whole CSV file between formats, through the common listing shape.
import { parse, stringify } from './csv.js';
import { ebayDraftHeader, fromEbayRow, isEbayInfoRow, toEbayDraft } from './ebay.js';
import { SHOPIFY_COLUMNS, fromShopifyRows, toShopifyRows } from './shopify.js';

export const FORMATS = ['shopify', 'ebay'];

const unknown = (format) => new Error(`Unknown format "${format}". Known: ${FORMATS.join(', ')}`);

/** Read CSV text in `format` into listings. */
export function read(text, format) {
  if (format === 'shopify') return fromShopifyRows(parse(text));
  if (format === 'ebay') return parse(text, { skip: isEbayInfoRow }).map(fromEbayRow);
  throw unknown(format);
}

/** Write listings as CSV text in `format`. Returns { csv, warnings }. */
export function write(listings, format, options = {}) {
  const warnings = [];
  if (format === 'shopify') {
    const rows = listings.flatMap((l) => toShopifyRows(l, options));
    return { csv: stringify(rows, SHOPIFY_COLUMNS), warnings };
  }
  if (format === 'ebay') {
    const rows = listings.map((l, i) => {
      const { row, warnings: w } = toEbayDraft({ ...l, categoryId: l.categoryId || options.categoryId, condition: l.condition || options.condition }, options);
      for (const msg of w) warnings.push(`Row ${i + 1} (${l.sku || l.title || 'no title'}): ${msg}`);
      return row;
    });
    return { csv: stringify(rows, ebayDraftHeader(options.actionHeader)), warnings };
  }
  throw unknown(format);
}

/** CSV text from one format to another. Returns { csv, warnings, count }. */
export function convert(text, from, to, options = {}) {
  const listings = read(text, from);
  return { ...write(listings, to, options), count: listings.length };
}
