import { createHash } from 'node:crypto';

export const hash = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const jsonLd = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
export function decode(value) {
  return String(value ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&#(x[\da-f]+|\d+);/gi, (_, n) => {
    const num = n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : +n;
    return num > 0 && num <= 0x10ffff ? String.fromCodePoint(num) : '';
  }).replace(/&(amp|lt|gt|quot|apos|nbsp|ndash|mdash);/g, (_, n) => ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—'}[n]));
}
export function plain(value) {
  return decode(decode(value).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '').replace(/<br\s*\/?>|<\/(p|li|h[1-6]|div)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n/g, '\n').trim();
}
export function httpUrl(value) {
  try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; }
}
export function canonicalJobUrl(value) {
  const clean = httpUrl(value);
  if (!clean) return null;
  const u = new URL(clean);
  for (const key of [...u.searchParams.keys()]) if (/^utm_(source|medium|campaign|term|content)$|^(gclid|fbclid|msclkid)$/i.test(key)) u.searchParams.delete(key);
  u.hash = '';
  u.searchParams.sort();
  return u.href;
}
export const keyText = value => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').toLowerCase();
export const slugify = value => keyText(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 88).replace(/-$/, '');
export const sortById = rows => [...rows].sort((a,b) => a.id.localeCompare(b.id));
export function isoDate(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(String(value))) return null;
  const date = new Date(value);
  return Number.isFinite(+date) ? date.toISOString() : null;
}
