/** Show an integer with a thousands separator and an explicit sign for positives. Pure integer formatting. */
export function fmt(n: number): string {
  const body = Math.abs(n).toLocaleString('en-US');
  return n > 0 ? `+${body}` : n < 0 ? `-${body}` : body;
}

export const plain = (n: number): string => n.toLocaleString('en-US');

/** Abbreviate a number for display in a seat tile: at most five characters (9,999 or 12k or 1.2M). Display only, never used for scoring; the exact value is always in the Points sheet. */
export function formatCompact(n: number): string {
  const magnitude = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (magnitude < 10_000) return sign + magnitude.toLocaleString('en-US');
  const units = ['k', 'M', 'B', 'T'];
  let unit = 0;
  let value = magnitude / 1_000;
  while (value >= 999.5 && unit < units.length - 1) {
    value /= 1_000;
    unit++;
  }
  const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return `${sign}${rounded}${units[unit]}`;
}

/** Player names are formatted for display only. */
export const displayName = (name: string): string => name.toLocaleUpperCase('en-US');
