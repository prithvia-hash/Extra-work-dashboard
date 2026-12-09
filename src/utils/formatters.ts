/**
 * Formats an INR amount using Indian units:
 * - >= 1 Crore (1,00,00,000): "₹1.25 Cr"
 * - < 1 Crore: "₹90.26L"
 */
export function formatIndianAmount(amountInr: number, withRupee = true): string {
  const prefix = withRupee ? '₹' : '';
  const abs = Math.abs(amountInr);
  const sign = amountInr < 0 ? '-' : '';
  if (abs >= 10_000_000) {
    const cr = abs / 10_000_000;
    return `${sign}${prefix}${cr.toFixed(2)} Cr`;
  }
  const lakhs = abs / 100_000;
  return `${sign}${prefix}${lakhs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}L`;
}

export function formatLakhs(amountInr: number): string {
  return formatIndianAmount(amountInr, true);
}

export function formatLakhsShort(amountInr: number): string {
  return formatIndianAmount(amountInr, true);
}

export function formatLakhsNumber(amountInr: number): string {
  return formatIndianAmount(amountInr, false);
}

export function formatCrores(amountInr: number): string {
  return formatIndianAmount(amountInr, true);
}

export function formatInr(amountInr: number): string {
  const rounded = Math.round(amountInr);
  if (rounded < 0) {
    return `-₹${Math.abs(rounded).toLocaleString('en-IN')}`;
  }
  return `₹${rounded.toLocaleString('en-IN')}`;
}

export function formatPct(ratio: number, decimals = 1): string {
  return `${(ratio * 100).toFixed(decimals)}%`;
}

export function formatInt(val: number): string {
  return Math.round(val).toLocaleString('en-IN');
}

export function formatDateShort(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[m - 1]} ${y}`;
}
