// A small RFC 4180 CSV reader and writer: quoted fields, doubled quotes,
// commas and line breaks inside quotes, CRLF or LF, and a byte order mark.

/** Parse CSV text into an array of rows (arrays of strings). */
export function parseRows(text) {
  const src = String(text).replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (quoted) throw new Error('CSV ends inside a quoted field');
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

/**
 * Parse CSV text with a header row into objects keyed by header.
 * `skip(row)` can drop rows before the header (eBay templates start with
 * #INFO lines).
 */
export function parse(text, { skip = () => false } = {}) {
  const rows = parseRows(text).filter((r) => !skip(r));
  if (!rows.length) return [];
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

const quote = (value) => {
  const s = value == null ? '' : String(value);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Write objects as CSV with the given header order, CRLF line ends. */
export function stringify(records, header) {
  const lines = [header.map(quote).join(',')];
  for (const r of records) lines.push(header.map((h) => quote(r[h])).join(','));
  return `${lines.join('\r\n')}\r\n`;
}
