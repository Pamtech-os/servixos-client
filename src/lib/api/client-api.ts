import { type ClientBusinessOption, type ClientProfile } from '@/lib/api/client-session';
import type { Language } from '@/i18n/languages';
import { getRequestLanguage } from '@/i18n/request-language';

export interface ApiMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
}

interface ApiEnvelope<T> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
  meta?: ApiMeta;
}

interface ClientTokenData {
  token: string;
  expiresAt?: number;
}

interface JwtPayload {
  exp?: number;
}

const DEFAULT_API_BASE_URL = 'https://api-dev.servixos.com/api';
const CLIENT_TOKEN_PATH = '/auth/client-token';
const CLIENT_TOKEN_EXPIRY_BUFFER_MS = 5_000;

const rawApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

const normalizeApiBaseUrl = (value: string | undefined): string => {
  if (!value) return DEFAULT_API_BASE_URL;
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return withProtocol.replace(/\/+$/, '');
};

const API_BASE_URL = normalizeApiBaseUrl(rawApiBaseUrl);

type ApiErrorCodeListener = (error: ApiError) => void;

// Hash map of listeners by error code, so app-level code can react to a coded refusal
// (e.g. a portal an admin shut down) without every call site handling it.
const apiErrorListeners = new Map<string, Set<ApiErrorCodeListener>>();

const emitApiErrorCode = (code: string, error: ApiError) => {
  apiErrorListeners.get(code)?.forEach((listener) => listener(error));
};

/** Calls `listener` for every API error carrying `code`; returns the unsubscribe. */
export const onApiErrorCode = (code: string, listener: ApiErrorCodeListener): (() => void) => {
  let set = apiErrorListeners.get(code);
  if (!set) {
    set = new Set();
    apiErrorListeners.set(code, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
  };
};

export class ApiError extends Error {
  statusCode: number;
  /** Every message the server sent; validation failures can carry several. */
  messages: string[];
  /**
   * The same messages in English, whatever language the client reads. Branch
   * on these, never on `message(s)`, which are shown and translated.
   */
  englishMessages: string[];

  constructor(
    statusCode: number,
    message: string,
    messages: string[] = [message],
    englishMessages: string[] = messages
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.messages = messages;
    // Paired by index with `messages`; fall back if the server's counts differ
    this.englishMessages = englishMessages.length === messages.length ? englishMessages : messages;
  }

  /** The API's machine-readable code, e.g. MODULE_DISABLED. Branch on this, never on text. */
  code: string | null = null;
  details: Record<string, unknown> | null = null;

  /** The whole message in English, for matching against known server texts. */
  get englishMessage(): string {
    return this.englishMessages.join('. ') || this.message;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const asNonEmptyString = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value : null;

const isApiEnvelope = <T>(value: unknown): value is ApiEnvelope<T> => {
  return (
    isObject(value) &&
    typeof value.success === 'boolean' &&
    typeof value.statusCode === 'number' &&
    typeof value.message === 'string' &&
    'data' in value
  );
};

const decodeJwtPayload = (token: string): JwtPayload | null => {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return null;

    const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    return JSON.parse(atob(padded)) as JwtPayload;
  } catch {
    return null;
  }
};

const getTokenExpiryMs = (token: string): number | null => {
  const payload = decodeJwtPayload(token);
  if (!payload?.exp || typeof payload.exp !== 'number') return null;
  return payload.exp * 1000;
};

const isAccessTokenExpired = (token: string): boolean => {
  const expiryMs = getTokenExpiryMs(token);
  if (!expiryMs) return true;
  // 30-second buffer to avoid using a token that's about to expire
  return Date.now() >= expiryMs - 30_000;
};

const pathWithQuery = (path: string): string => {
  if (/^https?:\/\//i.test(path)) {
    const parsed = new URL(path);
    return `${parsed.pathname}${parsed.search}`;
  }

  return path.startsWith('/') ? path : `/${path}`;
};

const buildCanonicalBody = (body: unknown): string => {
  if (body == null) return '';

  if (typeof body === 'string') {
    const trimmed = body.trim();
    if (!trimmed) return '';

    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (isObject(parsed) && Object.keys(parsed).length === 0) return '';
      return JSON.stringify(parsed);
    } catch {
      return trimmed;
    }
  }

  if (isObject(body) && Object.keys(body).length === 0) return '';
  return JSON.stringify(body);
};

const buildCanonicalString = (
  method: string,
  path: string,
  timestamp: string,
  body: string
): string => [method.toUpperCase(), path, timestamp, body].join('\n');

const hmacSha256Hex = async (payload: string, secret: string): Promise<string> => {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable for request signing.');
  }

  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(payload));

  return Array.from(new Uint8Array(signatureBuffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
};

let cachedClientToken: ClientTokenData | null = null;
let clientTokenPromise: Promise<ClientTokenData> | null = null;
let sessionRefreshPromise: Promise<void> | null = null;

// In-memory access token for socket auth — not persisted to localStorage.
// Tokens in httpOnly cookies can't be read by JS, so we keep a copy in memory
// solely for the Socket.io handshake. Cleared on logout and page refresh.
let inMemoryAccessToken: string | null = null;

export const clientInMemoryAuth = {
  get: () => inMemoryAccessToken,
  set: (token: string) => { inMemoryAccessToken = token; },
  clear: () => { inMemoryAccessToken = null; },
};

const isClientTokenValid = (tokenData: ClientTokenData | null): tokenData is ClientTokenData => {
  if (!tokenData) return false;

  const expiryMs =
    tokenData.expiresAt ??
    (tokenData.token ? getTokenExpiryMs(tokenData.token) : null) ??
    Date.now() + 60_000;

  return Date.now() < expiryMs - CLIENT_TOKEN_EXPIRY_BUFFER_MS;
};

const fetchJson = async (url: string, init: RequestInit): Promise<unknown> => {
  const response = await fetch(url, { ...init, credentials: 'include' });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const toMessages = (raw: unknown) =>
      (Array.isArray(raw) ? raw : [raw]).filter(
        (entry): entry is string => typeof entry === 'string' && entry.trim().length > 0
      );
    const messages = toMessages(isObject(payload) ? payload.message : undefined);
    const englishMessages = toMessages(isObject(payload) ? payload.englishMessage : undefined);
    const fallback = response.statusText || 'Request failed';
    const shown = messages.length ? messages : [fallback];

    const error = new ApiError(
      response.status,
      messages.join('. ') || fallback,
      shown,
      englishMessages.length ? englishMessages : shown
    );
    if (isObject(payload)) {
      error.code = asNonEmptyString(payload.code);
      error.details = isObject(payload.details) ? payload.details : null;
    }
    if (error.code) emitApiErrorCode(error.code, error);
    throw error;
  }

  return payload;
};

const isSignatureTokenError = (error: unknown): boolean => {
  if (!(error instanceof ApiError) || error.statusCode !== 401) return false;

  const message = error.englishMessage.toLowerCase();
  if (!message) return true;
  if (message.includes('signature')) return true;
  if (message.includes('client token')) return true;
  if (message.includes('invalid') && message.includes('token')) return true;
  if (message.includes('expired') && message.includes('token')) return true;
  return false;
};

const getClientToken = async (forceRefresh = false): Promise<ClientTokenData> => {
  if (!forceRefresh && isClientTokenValid(cachedClientToken)) {
    return cachedClientToken;
  }

  if (clientTokenPromise) return clientTokenPromise;

  clientTokenPromise = (async () => {
    const payload = await fetchJson(`${API_BASE_URL}${CLIENT_TOKEN_PATH}`, {
      method: 'GET',
    });

    if (!isApiEnvelope<ClientTokenData>(payload) || !isObject(payload.data)) {
      throw new ApiError(500, 'Failed to initialise request signing token.');
    }

    const tokenData = payload.data;
    cachedClientToken = {
      token: tokenData.token,
      expiresAt: tokenData.expiresAt,
    };

    return cachedClientToken;
  })().finally(() => {
    clientTokenPromise = null;
  });

  return clientTokenPromise;
};

interface RequestEnvelopeOptions {
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
  skipSigning?: boolean;
}

const requestEnvelope = async <T>({
  method,
  path,
  body,
  headers = {},
  skipSigning = false,
}: RequestEnvelopeOptions): Promise<ApiEnvelope<T>> => {
  const urlPath = pathWithQuery(path);
  const url = `${API_BASE_URL}${urlPath}`;
  // A file upload goes as multipart; the API checks the signature before it reads the parts,
  // so it is signed with an empty body.
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const bodyString = body === undefined || isForm ? undefined : JSON.stringify(body);

  const send = async (forceRefreshClientToken = false): Promise<ApiEnvelope<T>> => {
    const requestHeaders: Record<string, string> = {
      Accept: 'application/json',
      'Accept-Language': getRequestLanguage(),
      'x-channel': 'web',
      ...headers,
    };

    if (bodyString !== undefined) {
      requestHeaders['Content-Type'] = 'application/json';
    }

    if (!skipSigning) {
      const { token } = await getClientToken(forceRefreshClientToken);
      const timestamp = Date.now().toString();
      const canonical = buildCanonicalString(
        method,
        pathWithQuery(url),
        timestamp,
        isForm ? '' : buildCanonicalBody(body)
      );

      requestHeaders['x-client-token'] = token;
      requestHeaders['x-timestamp'] = timestamp;
      requestHeaders['x-signature'] = await hmacSha256Hex(canonical, token);
    }

    const payload = await fetchJson(url, {
      method,
      headers: requestHeaders,
      body: isForm ? (body as FormData) : bodyString,
    });

    if (!isApiEnvelope<T>(payload)) {
      throw new ApiError(500, 'Invalid server response.');
    }

    return payload;
  };

  try {
    return await send(false);
  } catch (error) {
    if (!skipSigning && isSignatureTokenError(error)) {
      return send(true);
    }

    throw error;
  }
};

// Refreshes the session by calling the refresh endpoint. The server rotates the
// c_refresh_token cookie and sets a new c_access_token cookie automatically.
// Returns the new access token from the response body (used for socket auth).
const refreshClientSession = async (): Promise<string> => {
  if (sessionRefreshPromise) return sessionRefreshPromise as unknown as Promise<string>;

  let resolvedToken = '';

  sessionRefreshPromise = (async () => {
    const envelope = await requestEnvelope<Record<string, unknown>>({
      method: 'POST',
      path: '/client-auth/refresh',
    });

    const accessToken = asNonEmptyString(envelope.data.accessToken);
    if (!accessToken) throw new ApiError(500, 'Invalid refresh response payload.');

    inMemoryAccessToken = accessToken;
    resolvedToken = accessToken;
  })().finally(() => {
    sessionRefreshPromise = null;
  });

  await sessionRefreshPromise;
  return resolvedToken;
};

// Makes an authenticated request. Cookies are sent automatically by the browser.
// On 401, refreshes the session once (rotating the refresh cookie) and retries.
const withAuth = async <T>(
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  body?: unknown
): Promise<ApiEnvelope<T>> => {
  const makeRequest = () => requestEnvelope<T>({ method, path, body });

  try {
    return await makeRequest();
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 401) {
      await refreshClientSession();
      return makeRequest();
    }

    throw error;
  }
};

export interface ClientAuthLoginInput {
  email: string;
  password: string;
}

export interface ClientAuthVerifyResetOtpInput {
  email: string;
  otp: string;
}

export interface ClientAuthResetPasswordInput {
  /** Single-use token from `verifyResetOtp`, valid for 10 minutes. */
  resetToken: string;
  newPassword: string;
}

export interface ClientAuthLoginResult {
  accessToken: string;
  client: ClientProfile;
}

export type ClientAuthMeData = ClientProfile;

export type ClientTwoFactorMethod = 'totp' | 'recovery_code';

export interface ClientTwoFactorChallenge {
  challengeToken: string;
  /** Seconds until the challenge expires. */
  expiresIn: number;
  methods: ClientTwoFactorMethod[];
}

export type ClientAuthLoginOutcome =
  | ({ type: 'session' } & ClientAuthLoginResult)
  | ({ type: 'two_factor_required' } & ClientTwoFactorChallenge);

export interface ClientAuthVerifyTwoFactorInput {
  challengeToken: string;
  /** 6-digit app code or a recovery code. */
  code: string;
}

export interface ClientTwoFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesRemaining: number;
}

export interface ClientTwoFactorSetup {
  manualEntryKey: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
  /** Seconds the pending setup stays valid. */
  expiresIn: number;
}

export interface ClientTwoFactorDisableInput {
  password: string;
  code: string;
}

const normalizeClientProfile = (value: unknown): ClientProfile => {
  if (!isObject(value)) {
    throw new ApiError(500, 'Invalid client profile payload.');
  }

  const clientId =
    asNonEmptyString(value.clientId) ??
    asNonEmptyString(value._id) ??
    asNonEmptyString(value.id);
  const name = asNonEmptyString(value.name);
  const email = asNonEmptyString(value.email);
  const businessId = asNonEmptyString(value.businessId);

  if (!clientId || !name || !email || !businessId) {
    throw new ApiError(500, 'Invalid client profile payload.');
  }

  return {
    _id: clientId,
    id: asNonEmptyString(value.id) ?? clientId,
    clientId,
    name,
    email,
    businessId,
    phone: asNonEmptyString(value.phone) ?? undefined,
    timezone: asNonEmptyString(value.timezone) ?? undefined,
    mustChangePassword:
      typeof value.mustChangePassword === 'boolean' ? value.mustChangePassword : undefined,
    businesses: normalizeBusinesses(value.businesses),
  };
};

const normalizeBusinesses = (value: unknown): ClientBusinessOption[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isObject(entry)) return [];
    const id = asNonEmptyString(entry.id);
    const name = asNonEmptyString(entry.name);
    return id && name ? [{ id, name }] : [];
  });
};

const normalizeLoginResponse = (value: unknown): ClientAuthLoginResult => {
  if (!isObject(value)) {
    throw new ApiError(500, 'Invalid login response payload.');
  }

  // accessToken is returned in the body for all channels; we keep it in memory for socket auth.
  const accessToken = asNonEmptyString(value.accessToken);
  const rawProfile = value.user ?? value.client;

  if (!accessToken || rawProfile == null) {
    throw new ApiError(500, 'Invalid login response payload.');
  }

  return {
    accessToken,
    client: normalizeClientProfile(rawProfile),
  };
};

const DEFAULT_CHALLENGE_TTL_SECONDS = 300;

const normalizeLoginOutcome = (value: unknown): ClientAuthLoginOutcome => {
  if (isObject(value) && value.twoFactorRequired === true) {
    const challengeToken = asNonEmptyString(value.challengeToken);
    if (!challengeToken) throw new ApiError(500, 'Invalid login response payload.');

    const methods = Array.isArray(value.methods)
      ? value.methods.filter(
          (method): method is ClientTwoFactorMethod =>
            method === 'totp' || method === 'recovery_code'
        )
      : [];

    return {
      type: 'two_factor_required',
      challengeToken,
      expiresIn:
        typeof value.expiresIn === 'number' && value.expiresIn > 0
          ? value.expiresIn
          : DEFAULT_CHALLENGE_TTL_SECONDS,
      methods: methods.length > 0 ? methods : ['totp', 'recovery_code'],
    };
  }

  return { type: 'session', ...normalizeLoginResponse(value) };
};

const TWO_FACTOR_PATH = '/client-auth/2fa';

export const clientAuthApi = {
  /** Returns a session, or a challenge when the account has 2FA on (no cookies are set then). */
  login: async (input: ClientAuthLoginInput): Promise<ClientAuthLoginOutcome> => {
    const envelope = await requestEnvelope<unknown>({
      method: 'POST',
      path: '/client-auth/login',
      body: input,
    });

    return normalizeLoginOutcome(envelope.data);
  },

  /** Finishes a 2FA sign-in. 401 for a wrong code or an expired/used challenge. */
  verifyTwoFactor: async (input: ClientAuthVerifyTwoFactorInput): Promise<ClientAuthLoginResult> => {
    const envelope = await requestEnvelope<unknown>({
      method: 'POST',
      path: `${TWO_FACTOR_PATH}/verify`,
      body: input,
    });

    return normalizeLoginResponse(envelope.data);
  },

  getTwoFactorStatus: async (): Promise<ClientTwoFactorStatus> => {
    const envelope = await withAuth<Partial<ClientTwoFactorStatus> | null>('GET', TWO_FACTOR_PATH);
    const data = envelope.data ?? {};
    return {
      enabled: Boolean(data.enabled),
      enabledAt: asNonEmptyString(data.enabledAt),
      recoveryCodesRemaining:
        typeof data.recoveryCodesRemaining === 'number' ? data.recoveryCodesRemaining : 0,
    };
  },

  setupTwoFactor: async (password: string): Promise<ClientTwoFactorSetup> => {
    const envelope = await withAuth<ClientTwoFactorSetup>('POST', `${TWO_FACTOR_PATH}/setup`, {
      password,
    });
    return envelope.data;
  },

  /** Returns the 10 recovery codes; the only time they are ever shown. */
  enableTwoFactor: async (code: string): Promise<string[]> => {
    const envelope = await withAuth<{ recoveryCodes: string[] }>(
      'POST',
      `${TWO_FACTOR_PATH}/enable`,
      { code }
    );
    return envelope.data.recoveryCodes;
  },

  disableTwoFactor: async (input: ClientTwoFactorDisableInput): Promise<void> => {
    await withAuth<null>('POST', `${TWO_FACTOR_PATH}/disable`, input);
  },

  /** Invalidates every previous recovery code. */
  regenerateRecoveryCodes: async (code: string): Promise<string[]> => {
    const envelope = await withAuth<{ recoveryCodes: string[] }>(
      'POST',
      `${TWO_FACTOR_PATH}/recovery-codes`,
      { code }
    );
    return envelope.data.recoveryCodes;
  },

  // Rotates the refresh cookie and returns the new access token for socket auth.
  refresh: async (): Promise<{ accessToken: string }> => {
    const accessToken = await refreshClientSession();
    return { accessToken };
  },

  // Clears auth cookies server-side. Cookies are sent automatically for x-channel: web.
  logout: async (): Promise<void> => {
    await requestEnvelope<null>({
      method: 'POST',
      path: '/client-auth/logout',
    });
  },

  forgotPassword: async (email: string): Promise<void> => {
    await requestEnvelope<null>({
      method: 'POST',
      path: '/client-auth/forgot-password',
      body: { email },
    });
  },

  /** 400 for a wrong, expired or cancelled code (cancelled after 5 wrong tries); 429 past 5 req/min. */
  verifyResetOtp: async (input: ClientAuthVerifyResetOtpInput): Promise<string> => {
    const envelope = await requestEnvelope<{ resetToken: string }>({
      method: 'POST',
      path: '/client-auth/verify-reset-otp',
      body: input,
    });
    return envelope.data.resetToken;
  },

  resetPassword: async (input: ClientAuthResetPasswordInput): Promise<void> => {
    await requestEnvelope<null>({
      method: 'POST',
      path: '/client-auth/reset-password',
      body: input,
    });
  },

  /**
   * Moves the session to another business this login is a client of. Spends the refresh cookie
   * and sets new cookies; 403 when the client has no account with that business.
   */
  switchBusiness: async (businessId: string): Promise<ClientAuthLoginResult> => {
    const envelope = await requestEnvelope<unknown>({
      method: 'POST',
      path: '/client-auth/switch-business',
      body: { businessId },
    });
    return normalizeLoginResponse(envelope.data);
  },

  me: async (): Promise<ClientAuthMeData> => {
    const envelope = await withAuth<unknown>('GET', '/client-auth/me');
    return normalizeClientProfile(envelope.data);
  },
};

export interface ClientProfileDetails {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  isEmailVerified: boolean;
  lastLoginAt?: string | null;
  serviceProvider: { id: string; businessName: string };
  /** The account's chosen language; the portal switches to it on sign-in. */
  language?: Language;
}

/** Only changed fields; the server rejects unknown fields (email included) and an empty body. */
export interface ClientProfileUpdateInput {
  firstName?: string;
  lastName?: string;
  /** null removes the number. */
  phone?: string | null;
}

export interface ClientEmailChangeRequestInput {
  newEmail: string;
  currentPassword: string;
  /** Required only when two-factor authentication is on. */
  twoFactorCode?: string;
}

export interface BookingConfirmation {
  businessName: string;
  service: string;
  /** ISO date-time. */
  requestedDate: string;
  clientEmail: string;
  /** The email already has a client login: sign in with its password, none is sent. */
  hasAccount?: boolean;
}

/**
 * The public pay page, opened from the invoice email. The token in the link is the only
 * credential; requests are still signed. Throttled to 20 requests a minute.
 */
/** A feature area an admin can switch off for the client portal. */
export type ClientModuleKey =
  | 'jobs'
  | 'reviews'
  | 'invoices'
  | 'contracts'
  | 'messaging'
  | 'files'
  | 'activity';

export interface AppAvailability {
  available: boolean;
  /** The admin's message while the portal is shut down, shown as written. */
  notice: string | null;
  disabledModules: ClientModuleKey[];
}

export const appAccessApi = {
  /** Never refused itself, so a shut-down portal can still say why. */
  get: async (): Promise<AppAvailability> => {
    const envelope = await requestEnvelope<AppAvailability>({
      method: 'GET',
      path: '/app-access?portal=client',
    });
    return envelope.data;
  },
};

export const publicPayApi = {
  get: async (token: string): Promise<PayableInvoice> => {
    const envelope = await requestEnvelope<PayableInvoice>({
      method: 'GET',
      path: `/client/api/pay/${encodeURIComponent(token)}`,
    });
    return envelope.data;
  },

  /**
   * `amount` is a whole number of minor units between the invoice's limits; omitted charges the
   * whole balance. The server checks it again.
   */
  checkout: async (token: string, amount?: number): Promise<CheckoutSession> => {
    const envelope = await requestEnvelope<CheckoutSession>({
      method: 'POST',
      path: `/client/api/pay/${encodeURIComponent(token)}/checkout`,
      body: amount === undefined ? {} : { amount },
    });
    return envelope.data;
  },

  /** Records the payment from the Checkout session Stripe returned with. Safe to repeat. */
  confirm: async (token: string, sessionId: string): Promise<CheckoutConfirmation> => {
    const envelope = await requestEnvelope<CheckoutConfirmation>({
      method: 'POST',
      path: `/client/api/pay/${encodeURIComponent(token)}/confirm`,
      body: { sessionId },
    });
    return envelope.data;
  },
};

/** Public, unsigned booking routes reached from emailed links (no portal session yet). */
export const publicBookingApi = {
  /** Single use: a second call with the same token is rejected as invalid. */
  confirmEmail: async (token: string): Promise<BookingConfirmation> => {
    const envelope = await requestEnvelope<BookingConfirmation>({
      method: 'POST',
      path: '/requests/confirm-email',
      body: { token },
      skipSigning: true,
    });
    return envelope.data;
  },
};

export interface ClientDashboardData {
  outstandingBalance: number;
  totalPaid: number;
  pendingContractsCount: number;
  recentActivities: ClientActivity[];
}

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export enum ClientInvoiceSortBy {
  DUE_DATE = 'dueDate',
  AMOUNT = 'amount',
  ISSUED_DATE = 'issuedDate',
}

export interface ClientInvoiceFilter {
  status?: 'paid' | 'partial' | 'unpaid';
  from?: string;
  to?: string;
  sort?: ClientInvoiceSortBy;
  order?: SortOrder;
}

export interface ClientInvoice {
  id: string;
  invoiceNumber: string;
  issuedDate: string;
  dueDate?: string;
  amount: number;
  status: 'paid' | 'partial' | 'unpaid';
  currency: string;
}

/** An invoice's price lines, in minor units. */
export interface InvoiceCharges {
  /** Null on invoices made before charges existed: they only have `legacyTaxRate`. */
  subtotal: number | null;
  discount: { type: 'percent' | 'fixed'; value: number; amount: number } | null;
  deliveryFee: number;
  taxes: { code: string; name: string; type: 'percent' | 'fixed'; value: number; amount: number }[];
  taxAmount: number;
  legacyTaxRate: number | null;
}

/** What the client may pay now, in minor units. The server checks the amount again. */
export interface InvoicePaymentLimits {
  balanceDue: number;
  minUpfrontPercent: number | null;
  minUpfrontAmount: number | null;
  upfrontMet: boolean;
  /** The upfront part is paid; the rest is due when the work is done (paying early is fine). */
  balanceDueAfterWork: boolean;
  /** Null when nothing can be paid online (the balance is below Stripe's smallest charge). */
  minimumPayment: number | null;
  /** Null when only the full balance can be paid. */
  maximumPartialPayment: number | null;
  minimumCharge: number;
}

/** Amounts are in minor units (cents), like `amount`. */
export interface ClientInvoiceDetail extends ClientInvoice {
  amountPaid: number;
  balanceDue: number;
  /** The business takes online payments and something can be paid now: show "Pay now". */
  canPayOnline: boolean;
  charges?: InvoiceCharges;
  payment?: InvoicePaymentLimits;
  notes?: string;
  lineItems: { description: string; quantity: number; unitPrice: number; total: number }[];
  serviceProvider: { businessName: string; supportEmail?: string };
}

/** What the public pay page shows. Amounts are in minor units. */
export interface PayableInvoice {
  invoiceNumber: string;
  businessName: string;
  currency: string;
  dueDate: string | null;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: 'paid' | 'partial' | 'unpaid';
  canPayOnline: boolean;
  charges?: InvoiceCharges;
  payment?: InvoicePaymentLimits;
}

export interface CheckoutSession {
  /** Stripe Checkout; redirect the browser here. */
  url: string;
}

export type JobStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';

export interface ClientJobFilter {
  status?: JobStatus;
  page?: number;
  limit?: number;
}

export interface ClientJob {
  id: string;
  title: string;
  description?: string;
  scheduledDate: string;
  location?: string;
  price?: number;
  status: JobStatus;
}

export interface ClientJobDetail extends ClientJob {
  notes?: string;
  startedAt?: string;
  completedAt?: string;
}

/** Result of confirming a returned Checkout. */
export interface CheckoutConfirmation {
  paid: boolean;
  /** Set when this payment settled a finished job that can now be reviewed. */
  review?: { jobId: string; businessId: string } | null;
}

export type ClientNotificationType = 'review_request';

export interface ClientNotification {
  id: string;
  type: ClientNotificationType;
  jobId: string | null;
  jobTitle: string | null;
  read: boolean;
  resolved: boolean;
  createdAt: string | null;
}

export interface ClientNotificationList {
  items: ClientNotification[];
  unreadCount: number;
}

export interface PendingReview {
  notificationId: string;
  jobId: string;
  jobTitle: string | null;
  requestedAt: string | null;
}

export interface ClientReview {
  _id: string;
  businessId: string;
  clientId: string;
  jobId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment?: string;
}

export interface ClientSubmitReviewInput {
  rating: 1 | 2 | 3 | 4 | 5;
  comment?: string;
}

export interface ClientContract {
  id: string;
  name: string;
  dateSent?: string;
  amount: number;
  status: 'awaiting_signature' | 'signed' | 'expired' | 'cancelled';
  currency: string;
  content?: string;
  signedAt?: string | null;
}

export interface ClientActivity {
  id: string;
  description: string;
  type: 'invoice' | 'payment' | 'contract' | 'file' | 'message';
  referenceId?: string;
  date: string;
}

export interface ClientContact {
  id: string;
  businessName: string;
  supportEmail?: string;
  phone?: string;
  address?: string;
  website?: string;
  logoUrl: null;
}

export interface ClientFile {
  id: string;
  filename: string;
  format: 'pdf' | 'doc' | 'docx' | 'xlsx' | 'png' | 'jpg';
  filesizeBytes: number;
  generatedDate: string;
  /** Invoices only: the payment state the PDF shows. */
  paymentStatus?: 'pending' | 'partial' | 'paid';
  /** Invoices only: 1 for the first PDF; an invoice keeps every earlier copy. */
  version?: number;
  /** Invoices only: false for an earlier copy kept for the record. */
  latest?: boolean;
}

export interface ClientConversation {
  id: string;
  serviceProvider: {
    id: string;
    businessName: string;
    supportEmail?: string;
    avatarInitials: string;
  };
  lastMessageContent: string;
  lastMessageAt?: string;
  clientUnreadCount: number;
}

export interface ClientConversationMessage {
  id: string;
  sender: 'business' | 'client';
  senderName: string;
  content?: string;
  isRead: boolean;
  attachments: Array<{
    url: string;
    fileName?: string;
    mimeType?: string;
  }>;
  createdAt: string;
}

/** The client's signature: a PNG or JPEG data URL, their full name and the date (YYYY-MM-DD). */
export interface ContractSignatureInput {
  signatureData: string;
  fullName: string;
  date: string;
}

export interface ClientUploadedAttachment {
  attachmentUrl: string;
  publicId: string;
  mimeType: string;
  fileName: string;
  fileSize: number;
}

export interface ClientChangePasswordInput {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const PROFILE_PATH = '/client/api/profile';

export const clientPortalApi = {
  getDashboard: async (): Promise<ClientDashboardData> => {
    const envelope = await withAuth<ClientDashboardData>('GET', '/client/api/dashboard');
    return envelope.data;
  },

  getInvoice: async (id: string): Promise<ClientInvoiceDetail> => {
    const envelope = await withAuth<ClientInvoiceDetail>('GET', `/client/api/invoices/${encodeURIComponent(id)}`);
    return envelope.data;
  },

  /** `amount` in minor units; omitted charges the whole balance. */
  payInvoice: async (id: string, amount?: number): Promise<CheckoutSession> => {
    const envelope = await withAuth<CheckoutSession>(
      'POST',
      `/client/api/invoices/${encodeURIComponent(id)}/pay`,
      amount === undefined ? {} : { amount }
    );
    return envelope.data;
  },

  /** Records the payment from the Checkout session Stripe returned with. Safe to repeat. */
  confirmInvoicePayment: async (id: string, sessionId: string): Promise<CheckoutConfirmation> => {
    const envelope = await withAuth<CheckoutConfirmation>(
      'POST',
      `/client/api/invoices/${encodeURIComponent(id)}/pay/confirm`,
      { sessionId }
    );
    return envelope.data;
  },

  listInvoices: async (filter?: ClientInvoiceFilter): Promise<ClientInvoice[]> => {
    const params = new URLSearchParams();
    if (filter?.status) params.set('status', filter.status);
    if (filter?.from) params.set('from', filter.from);
    if (filter?.to) params.set('to', filter.to);
    if (filter?.sort) params.set('sort', filter.sort);
    if (filter?.order) params.set('order', filter.order);

    const qs = params.toString();
    const envelope = await withAuth<ClientInvoice[]>('GET', qs ? `/client/api/invoices?${qs}` : '/client/api/invoices');
    return envelope.data;
  },

  listJobs: async (filter?: ClientJobFilter): Promise<{ jobs: ClientJob[]; meta?: ApiMeta }> => {
    const params = new URLSearchParams();
    if (filter?.status) params.set('status', filter.status);
    if (filter?.page) params.set('page', String(filter.page));
    if (filter?.limit) params.set('limit', String(filter.limit));

    const qs = params.toString();
    const envelope = await withAuth<ClientJob[]>('GET', qs ? `/client/api/jobs?${qs}` : '/client/api/jobs');
    return { jobs: envelope.data, meta: envelope.meta };
  },

  getJob: async (jobId: string): Promise<ClientJobDetail> => {
    const envelope = await withAuth<ClientJobDetail>('GET', `/client/api/jobs/${jobId}`);
    return envelope.data;
  },

  listContracts: async (): Promise<ClientContract[]> => {
    const envelope = await withAuth<ClientContract[]>('GET', '/client/api/contracts');
    return envelope.data;
  },

  /** One contract with its full body (the list leaves the body out). */
  getContract: async (contractId: string): Promise<ClientContract> => {
    const envelope = await withAuth<ClientContract>(
      'GET',
      `/client/api/contracts/${encodeURIComponent(contractId)}`
    );
    return envelope.data;
  },

  signContract: async (
    contractId: string,
    signature: ContractSignatureInput
  ): Promise<{ id: string; status: 'signed'; signedAt: string }> => {
    const envelope = await withAuth<{ id: string; status: 'signed'; signedAt: string }>(
      'PATCH',
      `/client/api/contracts/${contractId}/sign`,
      signature
    );

    return envelope.data;
  },

  listActivities: async (): Promise<ClientActivity[]> => {
    const envelope = await withAuth<ClientActivity[]>('GET', '/client/api/activities');
    return envelope.data;
  },

  listContacts: async (): Promise<ClientContact[]> => {
    const envelope = await withAuth<ClientContact[]>('GET', '/client/api/contacts');
    return envelope.data;
  },

  listFiles: async (): Promise<ClientFile[]> => {
    const envelope = await withAuth<ClientFile[]>('GET', '/client/api/files');
    return envelope.data;
  },

  getFileDownloadUrl: async (fileId: string): Promise<{ downloadUrl: string; expiresInSeconds: number; filename: string }> => {
    const envelope = await withAuth<{ downloadUrl: string; expiresInSeconds: number; filename: string }>(
      'GET',
      `/client/api/files/${fileId}/download`
    );

    return envelope.data;
  },

  listConversations: async (): Promise<ClientConversation[]> => {
    const envelope = await withAuth<ClientConversation[]>('GET', '/client/api/messages/conversations');
    return envelope.data;
  },

  listConversationMessages: async (providerId: string): Promise<ClientConversationMessage[]> => {
    const envelope = await withAuth<ClientConversationMessage[]>(
      'GET',
      `/client/api/messages/conversations/${providerId}`
    );

    return envelope.data;
  },

  /** Uploads a file for the conversation; send the result with the next chat message. */
  uploadMessageAttachment: async (
    providerId: string,
    file: File
  ): Promise<ClientUploadedAttachment> => {
    const form = new FormData();
    form.append('file', file);
    const envelope = await withAuth<ClientUploadedAttachment>(
      'POST',
      `/client/api/messages/conversations/${providerId}/attachments`,
      form
    );
    return envelope.data;
  },

  markConversationRead: async (providerId: string): Promise<void> => {
    await withAuth<null>('PATCH', `/client/api/messages/conversations/${providerId}/read`);
  },

  getProfile: async (): Promise<ClientProfileDetails> => {
    const envelope = await withAuth<ClientProfileDetails>('GET', PROFILE_PATH);
    return envelope.data;
  },

  /** Responds with the full updated profile. */
  updateProfile: async (input: ClientProfileUpdateInput): Promise<ClientProfileDetails> => {
    const envelope = await withAuth<ClientProfileDetails>('PATCH', PROFILE_PATH, input);
    return envelope.data;
  },

  /** Saves the signed-in client's own language. */
  updateLanguage: async (language: Language): Promise<{ language: Language }> => {
    const envelope = await withAuth<{ language: Language }>('PATCH', `${PROFILE_PATH}/language`, {
      language,
    });
    return envelope.data;
  },

  /**
   * Emails a 6-digit code to the new address. The response never reveals whether the address is
   * usable, so an unusable one looks identical to success.
   */
  requestEmailChange: async (input: ClientEmailChangeRequestInput): Promise<void> => {
    await withAuth<null>('POST', `${PROFILE_PATH}/email-change`, input);
  },

  /** Completes the change and revokes every session, including this one. */
  confirmEmailChange: async (code: string): Promise<ClientProfileDetails> => {
    const envelope = await withAuth<ClientProfileDetails>('POST', `${PROFILE_PATH}/email-change/verify`, {
      code,
    });
    return envelope.data;
  },

  /** Signs the client out of every other session. */
  changePassword: async (input: ClientChangePasswordInput): Promise<void> => {
    await withAuth<null>('PATCH', `${PROFILE_PATH}/change-password`, input);
  },

  getJobReview: async (jobId: string): Promise<ClientReview> => {
    const envelope = await withAuth<ClientReview>('GET', `/client/api/jobs/${jobId}/review`);
    return envelope.data;
  },

  submitJobReview: async (jobId: string, input: ClientSubmitReviewInput): Promise<ClientReview> => {
    const envelope = await withAuth<ClientReview>('POST', `/client/api/jobs/${jobId}/review`, input);
    return envelope.data;
  },

  listNotifications: async (): Promise<ClientNotificationList> => {
    const envelope = await withAuth<ClientNotificationList>('GET', '/client/api/notifications');
    return envelope.data;
  },

  markNotificationRead: async (id: string): Promise<void> => {
    await withAuth<null>('PATCH', `/client/api/notifications/${encodeURIComponent(id)}/read`);
  },

  markAllNotificationsRead: async (): Promise<void> => {
    await withAuth<null>('POST', '/client/api/notifications/read-all');
  },

  /** Completed, fully paid jobs still waiting for the client's review. */
  listPendingReviews: async (): Promise<PendingReview[]> => {
    const envelope = await withAuth<PendingReview[]>('GET', '/client/api/notifications/pending-reviews');
    return envelope.data;
  },
};

export const clientApiUtils = {
  isAccessTokenExpired,
};
