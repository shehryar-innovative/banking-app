const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatMoney = (n) => money.format(n ?? 0);
export const formatDateTime = (s) => (s ? new Date(s).toLocaleString() : '');

/** "Sara Ahmed" -> "SA" (avatar initials). */
export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

/** Greeting by the viewer's local time of day. */
export function greeting(date = new Date()) {
  const h = date.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** e.g. "Thursday, 27 November 2026" in the viewer's locale settings. */
export const longDate = (date = new Date()) =>
  date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** yyyy-mm-dd of a UTC calendar day, offset by whole days from today. */
export function utcDay(offsetDays = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}
