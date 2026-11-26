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
