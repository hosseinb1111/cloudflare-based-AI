export function resolveAllowedOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const selfOrigin = new URL(request.url).origin;
  if (origin === selfOrigin) return origin;
  const allowList = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (allowList.includes(origin)) return origin;
  return null;
}

export function withResponseHardening(response, request, env) {
  const headers = new Headers(response.headers);

  const allowedOrigin = resolveAllowedOrigin(request, env);
  headers.delete('Access-Control-Allow-Origin');
  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', allowedOrigin);
    headers.set('Vary', 'Origin');
  }
  headers.set('Access-Control-Allow-Methods', 'POST, GET, DELETE, PUT, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');

  // CSP updated to match every external resource actually loaded by the HTML:
  //   - marked + DOMPurify  -> https://cdn.jsdelivr.net
  //   - Font Awesome        -> https://cdnjs.cloudflare.com
  //   - Google Fonts        -> https://fonts.googleapis.com + https://fonts.gstatic.com
  headers.set('Content-Security-Policy',
    "default-src 'self'; " +
    "script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; " +
    "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://fonts.googleapis.com; " +
    "img-src 'self' data: blob:; " +
    "font-src 'self' https://cdnjs.cloudflare.com https://fonts.gstatic.com data:; " +
    "connect-src 'self'; " +
    "frame-ancestors 'none'; " +
    "base-uri 'self'; " +
    "form-action 'self'"
  );

  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
