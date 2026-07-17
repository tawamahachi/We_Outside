// Normalize currency-formatted price strings ("$5.00", "5,50", "1,200") → number.
// parseFloat alone silently drops "$5.00" to null and truncates "5,50" to 5,
// which made CSV menu uploads look right in preview but store null/wrong prices.
export function parsePrice(raw: string): number | null {
  if (!raw) return null;
  let s = raw.replace(/[^0-9.,-]/g, '');
  if (s.includes(',') && !s.includes('.')) s = s.replace(/,(\d{1,2})$/, '.$1'); // comma decimal
  s = s.replace(/,/g, ''); // thousands separators
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}
