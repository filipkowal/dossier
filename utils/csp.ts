import { SERVER_URL } from "./constants";

const isDev = process.env.NODE_ENV === "development";

/**
 * Content Security Policy for HTML responses, built per request around a nonce.
 * Next.js reads the nonce from the request's CSP header and adds it to its own scripts.
 *
 * `enforced` only restricts things served from our own origin (scripts, workers,
 * plugins, <base>, form targets, framing), so it can't block backend requests.
 *
 * `reportOnly` is the full intended policy. It also restricts connections and images,
 * which depend on where the backend serves CVs and photos. Violations are logged to the
 * browser console without blocking anything. Once staging and production show none,
 * move these directives into `enforced`.
 */
export function buildCsp(nonce: string) {
  // 'unsafe-eval' is needed only by React/Turbopack tooling in development.
  // 'wasm-unsafe-eval' allows pdf.js worker WebAssembly modules without enabling JS eval().
  const scriptSrc = `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${
    isDev ? " 'unsafe-eval'" : ""
  }`;
  const sameOriginOnly = [
    scriptSrc,
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];

  const enforced = [...sameOriginOnly, "frame-ancestors 'none'"].join("; ");

  // frame-ancestors is ignored in report-only policies, so it's only in `enforced`.
  const reportOnly = [
    "default-src 'self'",
    ...sameOriginOnly,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' blob: ${new URL(SERVER_URL).origin} https://*.digitalent.cloud${
      isDev ? " ws: wss:" : ""
    }`,
  ].join("; ");

  return { enforced, reportOnly };
}
