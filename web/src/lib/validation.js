// Client-side rules mirroring the server (Banking.Application DTO attributes). The server re-checks everything.
export const rules = {
  name: (v) => (v.trim().length < 2 || v.trim().length > 100 ? 'Must be 2-100 characters.' : null),
  bankCode: (v) => (/^[A-Za-z0-9]{2,10}$/.test(v.trim()) ? null : 'Code must be 2-10 letters or digits.'),
  email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) && v.trim().length <= 256 ? null : 'Enter a valid email address.'),
  password: (v) =>
    /^(?=.*[A-Za-z])(?=.*\d).{8,100}$/.test(v) ? null : 'Password must be 8-100 characters and contain a letter and a digit.',
  money: (v) => {
    if (v === '' || v == null) return null;
    if (!/^\d+(\.\d{1,2})?$/.test(String(v).trim())) return 'Enter an amount with at most 2 decimal places.';
    return Number(v) > 1e9 ? 'Amount is too large.' : null;
  },
};

/** Oldest date a filter may use (same as the server's DateRules.Earliest). */
export const EARLIEST_DATE = '2000-01-01';
const pad = (n) => String(n).padStart(2, '0');
/** Today as yyyy-mm-dd in UTC (bank reports and logs use UTC days). */
export const todayUtc = () => new Date().toISOString().slice(0, 10);
/** Today as yyyy-mm-dd in the viewer's time zone (audit log filters use local days). */
export const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Checks a { from, to } pair of yyyy-mm-dd strings (empty = not set): no date before 2000-01-01,
 * none after `today`, and from on or before to. Returns { from?, to? } messages.
 */
export function dateRangeErrors({ from, to }, today) {
  const one = (v) => {
    if (!v) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) return 'Enter a valid date.';
    if (v < EARLIEST_DATE) return 'Date must be on or after 1 January 2000.';
    if (v > today) return 'Date cannot be in the future.';
    return null;
  };
  const errs = check({ from: one(from), to: one(to) });
  if (!errs.from && !errs.to && from && to && from > to) errs.to = 'Must be on or after the start date.';
  return errs;
}

/** Runs { field: errorOrNull } and returns only the failures. */
export function check(results) {
  return Object.fromEntries(Object.entries(results).filter(([, e]) => e));
}

/** Server field errors use PascalCase keys ("BankId"); map them to camelCase form keys. */
export function serverFieldErrors(err) {
  const out = {};
  Object.entries(err?.fieldErrors ?? {}).forEach(([k, msgs]) => {
    const key = k.replace(/^\$\./, '');
    out[key.charAt(0).toLowerCase() + key.slice(1)] = Array.isArray(msgs) ? msgs[0] : String(msgs);
  });
  return out;
}
