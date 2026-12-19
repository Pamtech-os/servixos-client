// Intl.NumberFormat construction is costly; cache one per language + currency.
const formatters = new Map<string, Intl.NumberFormat>();

const formatterFor = (language: string, currency: string) => {
  const key = `${language}|${currency}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(language, { style: 'currency', currency });
    formatters.set(key, formatter);
  }
  return formatter;
};

/**
 * Formats a minor-unit amount (20000 → "$200.00"). Not always ÷100: the currency's own
 * minor unit decides, so OMR amounts are thousandths and JPY has none.
 */
export function formatMinorAmount(amount: number, currency: string, language: string): string {
  const code = currency.toUpperCase();
  try {
    const formatter = formatterFor(language, code);
    const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
    return formatter.format(amount / 10 ** digits);
  } catch {
    return `${code} ${(amount / 100).toFixed(2)}`;
  }
}
