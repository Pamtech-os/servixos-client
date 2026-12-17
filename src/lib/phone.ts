import type { TranslationKey } from '@/i18n/translate';

// ISO 3166-1 alpha-2 → ITU calling code, for every region with its own dialling plan.
const DIAL_CODES_RAW =
  'AF93 AX358 AL355 DZ213 AS1 AD376 AO244 AI1 AG1 AR54 AM374 AW297 AU61 AT43 AZ994 BS1 BH973 ' +
  'BD880 BB1 BY375 BE32 BZ501 BJ229 BM1 BT975 BO591 BA387 BW267 BR55 IO246 VG1 BN673 BG359 ' +
  'BF226 BI257 KH855 CM237 CA1 CV238 BQ599 KY1 CF236 TD235 CL56 CN86 CX61 CC61 CO57 KM269 ' +
  'CG242 CD243 CK682 CR506 CI225 HR385 CU53 CW599 CY357 CZ420 DK45 DJ253 DM1 DO1 EC593 EG20 ' +
  'SV503 GQ240 ER291 EE372 SZ268 ET251 FK500 FO298 FJ679 FI358 FR33 GF594 PF689 GA241 GM220 ' +
  'GE995 DE49 GH233 GI350 GR30 GL299 GD1 GP590 GU1 GT502 GG44 GN224 GW245 GY592 HT509 HN504 ' +
  'HK852 HU36 IS354 IN91 ID62 IR98 IQ964 IE353 IM44 IL972 IT39 JM1 JP81 JE44 JO962 KZ7 KE254 ' +
  'KI686 XK383 KW965 KG996 LA856 LV371 LB961 LS266 LR231 LY218 LI423 LT370 LU352 MO853 MG261 ' +
  'MW265 MY60 MV960 ML223 MT356 MH692 MQ596 MR222 MU230 YT262 MX52 FM691 MD373 MC377 MN976 ' +
  'ME382 MS1 MA212 MZ258 MM95 NA264 NR674 NP977 NL31 NC687 NZ64 NI505 NE227 NG234 NU683 NF672 ' +
  'KP850 MK389 MP1 NO47 OM968 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PH63 PL48 PT351 PR1 ' +
  'QA974 RE262 RO40 RU7 RW250 BL590 SH290 KN1 LC1 MF590 PM508 VC1 WS685 SM378 ST239 SA966 ' +
  'SN221 RS381 SC248 SL232 SG65 SX1 SK421 SI386 SB677 SO252 ZA27 KR82 SS211 ES34 LK94 SD249 ' +
  'SR597 SJ47 SE46 CH41 SY963 TW886 TJ992 TZ255 TH66 TL670 TG228 TK690 TO676 TT1 TN216 TR90 ' +
  'TM993 TC1 TV688 VI1 UG256 UA380 AE971 GB44 US1 UY598 UZ998 VU678 VA39 VE58 VN84 WF681 ' +
  'EH212 YE967 ZM260 ZW263';

/** Which region a shared calling code resolves to when reading a stored number. */
const PRIMARY_REGION_FOR_CODE: Record<string, string> = {
  '1': 'US',
  '7': 'RU',
  '39': 'IT',
  '44': 'GB',
  '47': 'NO',
  '61': 'AU',
  '212': 'MA',
  '262': 'RE',
  '358': 'FI',
  '590': 'GP',
  '599': 'CW',
};

// These plans keep the leading 0 in international format, so it must not be stripped.
const KEEPS_LEADING_ZERO = new Set(['IT', 'SM', 'VA']);

export const DEFAULT_PHONE_COUNTRY = 'NG';

const MAX_CALLING_CODE_LENGTH = 3;
const MIN_NATIONAL_DIGITS = 4;
const MAX_E164_DIGITS = 15;

export interface PhoneCountry {
  iso: string;
  dialCode: string;
  name: string;
  flag: string;
}

const dialCodeByIso = new Map<string, string>();
for (const entry of DIAL_CODES_RAW.split(' ')) {
  dialCodeByIso.set(entry.slice(0, 2), entry.slice(2));
}

const isoByDialCode = new Map<string, string>(Object.entries(PRIMARY_REGION_FOR_CODE));
for (const [iso, code] of dialCodeByIso) {
  if (!isoByDialCode.has(code)) isoByDialCode.set(code, iso);
}

const toFlag = (iso: string): string =>
  String.fromCodePoint(...[...iso].map((char) => 0x1f1a5 + char.charCodeAt(0)));

let cachedCountries: PhoneCountry[] | null = null;

/** Built once on first use: Intl.DisplayNames is comparatively slow. */
export const getPhoneCountries = (): PhoneCountry[] => {
  if (cachedCountries) return cachedCountries;

  const names = new Intl.DisplayNames(undefined, { type: 'region' });
  cachedCountries = [...dialCodeByIso]
    .map(([iso, dialCode]) => ({ iso, dialCode, name: names.of(iso) ?? iso, flag: toFlag(iso) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return cachedCountries;
};

export const getDialCode = (iso: string): string => dialCodeByIso.get(iso) ?? '';

export const isSupportedPhoneCountry = (iso: string): boolean => dialCodeByIso.has(iso);

/** Picks the region from the browser locale (e.g. en-GB → GB), else the default. */
export const guessPhoneCountry = (): string => {
  if (typeof navigator === 'undefined') return DEFAULT_PHONE_COUNTRY;
  const region = navigator.language.split('-')[1]?.toUpperCase();
  return region && dialCodeByIso.has(region) ? region : DEFAULT_PHONE_COUNTRY;
};

export interface PhoneParts {
  country: string;
  national: string;
}

/**
 * Splits an E.164 number into region and national digits. Calling codes are
 * prefix-free, so trying the 1–3 digit prefixes finds the only match: O(1).
 */
export const parsePhone = (value: string | null, fallbackCountry: string): PhoneParts => {
  const digits = value?.replace(/\D/g, '') ?? '';
  if (!digits) return { country: fallbackCountry, national: '' };

  for (let length = 1; length <= MAX_CALLING_CODE_LENGTH; length += 1) {
    const country = isoByDialCode.get(digits.slice(0, length));
    if (country) {
      // Keep the user's region when it shares the code (e.g. CA and US are both +1).
      const preferred = getDialCode(fallbackCountry) === digits.slice(0, length) ? fallbackCountry : country;
      return { country: preferred, national: digits.slice(length) };
    }
  }

  return { country: fallbackCountry, national: digits };
};

const toNationalDigits = (country: string, national: string): string => {
  const digits = national.replace(/\D/g, '');
  // Drop the domestic trunk prefix people type out of habit (0802… → 802…).
  return KEEPS_LEADING_ZERO.has(country) ? digits : digits.replace(/^0/, '');
};

/** E.164 number, or null when no national number was entered. */
export const composePhone = ({ country, national }: PhoneParts): string | null => {
  const digits = toNationalDigits(country, national);
  return digits ? `+${getDialCode(country)}${digits}` : null;
};

/** Shape check only; the server does the authoritative per-country validation. */
export const validatePhone = (parts: PhoneParts): TranslationKey | null => {
  const digits = toNationalDigits(parts.country, parts.national);
  if (!digits) return null;

  const total = getDialCode(parts.country).length + digits.length;
  return digits.length >= MIN_NATIONAL_DIGITS && total <= MAX_E164_DIGITS
    ? null
    : 'profileForm.phoneInvalid';
};
