// Intl.NumberFormat construction is costly; cache one per language + currency + digits.
const formatters = new Map<string, Intl.NumberFormat>();

const formatterFor = (language: string, currency: string, digits?: number) => {
  const key = `${language}|${currency}|${digits ?? ''}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(language, {
      style: 'currency',
      currency,
      ...(digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    });
    formatters.set(key, formatter);
  }
  return formatter;
};

// The API's rule for minor units: these currencies have none, every other one is ×100
// (OMR included, though it has three decimals). Hash set for O(1) lookup.
const ZERO_DECIMAL_CURRENCIES: ReadonlySet<string> = new Set([
  'BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA',
  'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF',
]);

/** How many minor units make one major unit, as the API counts them: 1 for JPY, else 100. */
export function minorUnitFactor(currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 1 : 100;
}

export function fromMinorUnits(amount: number, currency: string): number {
  return amount / minorUnitFactor(currency);
}

/** Major units the client typed (e.g. 12.5) to whole minor units (1250, or 12 for JPY). */
export function toMinorUnits(amount: number, currency: string): number {
  return Math.round(amount * minorUnitFactor(currency));
}

/** Formats a minor-unit amount (20000 → "$200.00"; 20000 JPY → "¥20,000"). */
export function formatMinorAmount(amount: number, currency: string, language: string): string {
  const code = currency.toUpperCase();
  const factor = minorUnitFactor(code);
  try {
    return formatterFor(language, code, factor === 1 ? 0 : 2).format(amount / factor);
  } catch {
    return `${code} ${(amount / factor).toFixed(factor === 1 ? 0 : 2)}`;
  }
}
