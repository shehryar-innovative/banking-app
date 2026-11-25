const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatMoney = (n) => money.format(n ?? 0);
export const formatDateTime = (s) => (s ? new Date(s).toLocaleString() : '');
