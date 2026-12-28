/**
 * Security headers for every portal response.
 *
 * script-src keeps 'unsafe-inline' because Next.js inlines its hydration scripts; removing it
 * needs per-request nonces, which would make every page render dynamically. Scripts still can't
 * load from any host outside this list. Card payments redirect to Stripe Checkout, so no
 * Stripe script or frame runs here.
 */

const CLOUDINARY = 'https://res.cloudinary.com';

/** https and wss origins of the API; tolerates a base URL written without a scheme. */
function apiOrigins(base: string | undefined): string[] {
  if (!base) return [];
  try {
    const { origin } = new URL(/^https?:\/\//.test(base) ? base : `https://${base}`);
    return [origin, origin.replace(/^http/, 'ws')];
  } catch {
    return [];
  }
}

export function securityHeaders(apiBase: string | undefined) {
  const isDev = process.env.NODE_ENV !== 'production';
  // Vercel's comment toolbar is injected on preview deployments only.
  const vercelLive = process.env.VERCEL_ENV === 'preview' ? ['https://vercel.live'] : [];

  const csp: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : []), ...vercelLive],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'media-src': ["'self'", 'data:', 'blob:', CLOUDINARY],
    // Message attachments are downloaded straight from storage.
    'connect-src': ["'self'", ...apiOrigins(apiBase), CLOUDINARY, ...(isDev ? ['ws://localhost:*'] : []), ...vercelLive],
    'frame-src': ["'self'", 'blob:', ...vercelLive],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'self'"],
    ...(isDev ? {} : { 'upgrade-insecure-requests': [] }),
  };

  const policy = Object.entries(csp)
    .map(([directive, sources]) => [directive, ...sources].join(' '))
    .join('; ');

  return [
    { key: 'Content-Security-Policy', value: policy },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      value: [
        'camera=()',
        'microphone=()',
        'display-capture=()',
        'geolocation=()',
        'payment=()',
        'usb=()',
        'serial=()',
        'bluetooth=()',
        'magnetometer=()',
        'gyroscope=()',
        'accelerometer=()',
      ].join(', '),
    },
  ];
}
