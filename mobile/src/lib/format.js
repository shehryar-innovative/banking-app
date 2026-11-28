const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatMoney = (n) => money.format(n ?? 0);
export const formatDateTime = (s) => (s ? new Date(s).toLocaleString() : '');
/** 123456789012 -> 1234 5678 9012 */
export const formatAccount = (n) => (n ? n.replace(/(\d{4})(?=\d)/g, '$1 ') : '');
