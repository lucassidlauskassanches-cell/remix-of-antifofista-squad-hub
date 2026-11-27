// Security headers for the published app. Preview/editor hosts are skipped because the
// Lovable editor shows the app inside a frame, which frame-ancestors 'none' would block.
const PROTECTED_HOSTS = new Set([
  "antifofistasquad.app",
  "www.antifofistasquad.app",
  "app-antifofistasquad.lovable.app",
]);

export function shouldProtectHost(host: string | null): boolean {
  return !!host && PROTECTED_HOSTS.has(host.toLowerCase().split(":")[0] ?? "");
}

export function buildCsp(backendUrl?: string): string {
  let backend = "";
  try {
    if (backendUrl) {
      const u = new URL(backendUrl);
      backend = ` ${u.origin} wss://${u.host}`;
    }
  } catch { /* ignore malformed */ }
  return [
    "default-src 'self'",
    // TanStack Start streams inline hydration scripts without a nonce.
    "script-src 'self' 'unsafe-inline' https://www.youtube.com https://s.ytimg.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.lovable.app https://*.lovable.dev https://lovable.dev${backend}`,
    "frame-src https://www.youtube.com https://www.youtube-nocookie.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function withSecurityHeaders(request: Request, response: Response, backendUrl?: string): Response {
  if (!shouldProtectHost(request.headers.get("host") ?? new URL(request.url).host)) return response;
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", buildCsp(backendUrl));
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
