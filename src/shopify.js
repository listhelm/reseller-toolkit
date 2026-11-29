// Shopify product CSV (Products > Import / Export), simple products only:
// one variant each, extra images on extra rows with the same URL handle.
// Columns from Shopify's help page:
// https://help.shopify.com/en/manual/products/import-export/using-csv
//
// Writing uses Shopify's current column names. Reading accepts the current
// names and the older ones (Handle, Body (HTML), Variant Price, Image Src...)
// so exports from older stores convert too.

export const SHOPIFY_COLUMNS = [
  'URL handle',
  'Title',
  'Description',
  'Vendor',
  'Type',
  'Tags',
  'Published on online store',
  'Status',
  'SKU',
  'Price',
  'Inventory tracker',
  'Inventory quantity',
  'Continue selling when out of stock',
  'Weight value (grams)',
  'Requires shipping',
  'Product image URL',
  'Image position',
];

/** A URL handle from a title: lower case, letters and digits, hyphens. */
export function handleize(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 255);
}

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const toHtml = (text = '') =>
  /<[a-z][\s\S]*>/i.test(text)
    ? text
    : String(text)
        .trim()
        .split(/\n{2,}/)
        .filter(Boolean)
        .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
        .join('');

/**
 * One listing (common shape) to Shopify rows: the product row, then one row
 * per extra image. `status` is active, draft or archived (default draft, so
 * nothing goes live by surprise).
 */
export function toShopifyRows(listing, { status = 'draft', handle } = {}) {
  const urlHandle = handle || listing.handle || handleize(listing.title || listing.sku);
  const images = listing.images || [];
  const first = {
    'URL handle': urlHandle,
    Title: listing.title || '',
    Description: toHtml(listing.description || ''),
    Vendor: listing.brand || '',
    Type: listing.type || '',
    Tags: (listing.tags || []).join(', '),
    'Published on online store': status === 'active' ? 'true' : 'false',
    Status: status,
    SKU: listing.sku || '',
    Price: listing.price == null || listing.price === '' ? '' : Number(listing.price).toFixed(2),
    'Inventory tracker': 'shopify',
    'Inventory quantity': listing.quantity ?? 1,
    'Continue selling when out of stock': 'deny',
    'Weight value (grams)': listing.weightGrams || '',
    'Requires shipping': 'true',
    'Product image URL': images[0] || '',
    'Image position': images[0] ? 1 : '',
  };
  const extra = images.slice(1).map((url, i) => ({ 'URL handle': urlHandle, 'Product image URL': url, 'Image position': i + 2 }));
  return [first, ...extra];
}

const pick = (row, names) => {
  for (const n of names) if (row[n] != null && row[n] !== '') return row[n];
  return '';
};

const stripHtml = (html = '') =>
  String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();

/**
 * Shopify CSV rows (parsed objects) to listings, one per URL handle. Rows
 * that only add an image are merged into their product. Products with more
 * than one variant keep the first variant's SKU, price and quantity.
 */
export function fromShopifyRows(rows) {
  const byHandle = new Map();
  for (const row of rows) {
    const handle = pick(row, ['URL handle', 'Handle']);
    if (!handle) continue;
    let listing = byHandle.get(handle);
    if (!listing) {
      listing = {
        handle,
        sku: pick(row, ['SKU', 'Variant SKU']),
        title: pick(row, ['Title']),
        description: stripHtml(pick(row, ['Description', 'Body (HTML)'])),
        brand: pick(row, ['Vendor']),
        type: pick(row, ['Type']),
        tags: pick(row, ['Tags']).split(',').map((t) => t.trim()).filter(Boolean),
        price: pick(row, ['Price', 'Variant Price']),
        quantity: Number(pick(row, ['Inventory quantity', 'Variant Inventory Qty'])) || 0,
        upc: pick(row, ['Barcode', 'Barcodes', 'Variant Barcode']),
        weightGrams: Number(pick(row, ['Weight value (grams)', 'Variant Grams'])) || '',
        images: [],
      };
      byHandle.set(handle, listing);
    }
    for (const url of [pick(row, ['Product image URL', 'Image Src'])]) if (url && !listing.images.includes(url)) listing.images.push(url);
  }
  return [...byHandle.values()];
}
