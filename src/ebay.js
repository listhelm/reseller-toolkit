// eBay Seller Hub "Create drafts" bulk upload template (Reports > Uploads).
// Fields from eBay's uploadable templates page:
// https://pages.ebay.com/sh/reports/help/uploadable-file-feeds
// Action and Category ID are the only required fields for drafts. Photo
// URLs are separated by a pipe and must start with https://.
//
// The first header cell carries the site and template version. The default
// below is the US one; if eBay's downloaded template shows a different first
// cell, pass it as `actionHeader`.

export const EBAY_ACTION_HEADER = 'Action(SiteID=US|Country=US|Currency=USD|Version=1193|CC=UTF-8)';

export const EBAY_DRAFT_COLUMNS = [
  'Custom label (SKU)',
  'Category ID',
  'Title',
  'UPC',
  'Price',
  'Quantity',
  'Item photo URL',
  'Condition ID',
  'Description',
  'Format',
];

// eBay's condition IDs for the two common cases. Many categories accept
// more (1500, 2000, 2500, 4000 and so on); pass `conditionId` to use one.
export const EBAY_CONDITION = { new: 1000, used: 3000 };

const TITLE_MAX = 80;
const PHOTOS_MAX = 24;

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Plain text to the simple HTML eBay asks for: <p> per paragraph, <br> per line. */
export function toEbayHtml(text = '') {
  if (/<[a-z][\s\S]*>/i.test(text)) return text;
  return String(text)
    .trim()
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/**
 * One listing (the toolkit's common shape, see README) to one row of the
 * drafts template. Returns { row, warnings }.
 */
export function toEbayDraft(listing, { actionHeader = EBAY_ACTION_HEADER } = {}) {
  const warnings = [];
  const title = String(listing.title || '').trim();
  if (title.length > TITLE_MAX) warnings.push(`Title is ${title.length} characters; eBay allows ${TITLE_MAX}, so it was cut.`);
  if (!listing.categoryId) warnings.push('No eBay Category ID: eBay needs one to upload a draft.');
  const images = (listing.images || []).filter((u) => /^https:\/\//i.test(u)).map((u) => u.replace(/ /g, '%20'));
  if (images.length < (listing.images || []).length) warnings.push('Photo URLs that do not start with https:// were left out.');
  if (images.length > PHOTOS_MAX) warnings.push(`eBay drafts take up to ${PHOTOS_MAX} photos; the rest were left out.`);
  const upc = String(listing.upc || '').replace(/\D/g, '');
  const row = {
    [actionHeader]: 'Draft',
    'Custom label (SKU)': listing.sku || '',
    'Category ID': listing.categoryId || '',
    Title: title.slice(0, TITLE_MAX),
    UPC: upc.length > 0 && upc.length <= 12 ? upc : '',
    Price: listing.price == null || listing.price === '' ? '' : Number(listing.price).toFixed(2),
    Quantity: listing.quantity ?? 1,
    'Item photo URL': images.slice(0, PHOTOS_MAX).join('|'),
    'Condition ID': listing.conditionId || EBAY_CONDITION[listing.condition] || '',
    Description: toEbayHtml(listing.description || ''),
    Format: listing.format === 'Auction' ? 'Auction' : 'FixedPrice',
  };
  return { row, warnings };
}

/** The header row for the drafts template, Action cell first. */
export const ebayDraftHeader = (actionHeader = EBAY_ACTION_HEADER) => [actionHeader, ...EBAY_DRAFT_COLUMNS];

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

/** One row of an eBay drafts or listings file back to the common shape. */
export function fromEbayRow(row) {
  const conditionId = Number(row['Condition ID']) || 0;
  return {
    sku: row['Custom label (SKU)'] || '',
    title: row.Title || '',
    description: stripHtml(row.Description || ''),
    price: row.Price || row['Start price'] || '',
    quantity: Number(row.Quantity) || 0,
    condition: conditionId === 1000 ? 'new' : conditionId ? 'used' : '',
    conditionId: conditionId || '',
    images: String(row['Item photo URL'] || '').split('|').map((s) => s.trim()).filter(Boolean),
    upc: row.UPC || row['P:UPC'] || '',
    categoryId: row['Category ID'] || '',
    format: row.Format || '',
  };
}

/** True for the #INFO rows eBay puts above the header in its templates. */
export const isEbayInfoRow = (cells) => /^#?INFO/i.test(String(cells[0] || '').trim());
