import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import {
  addTrailingSlash,
  getIdFromPathname,
  getLocale,
  isLoginPage,
  pathnameIsMissingLocale,
  isLoggedIn,
} from "./utils";
import { buildCsp } from "./utils/csp";

const PUBLIC_FILE = /\.[^/]+$/;

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const locale = getLocale(request.headers);

  // Skip root-level static files and asset folders, then add locale if missing.
  // Localized routes (/en/..., /de/..., /fr/...) must never skip auth or CSP.
  if (pathnameIsMissingLocale(pathname)) {
    if (
      PUBLIC_FILE.test(pathname) ||
      pathname.startsWith("/images/") ||
      pathname.startsWith("/fonts/") ||
      pathname.startsWith("/pdfjs/")
    ) {
      return;
    }

    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = `/${locale}/${pathname.replace(/^\/+/, "")}`;
    return NextResponse.redirect(redirectUrl);
  }

  // Content Security Policy for every response that renders a page. Next.js picks the
  // nonce up from the request header and adds it to its own scripts.

  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp.enforced);

  const withCsp = (response: NextResponse) => {
    response.headers.set("Content-Security-Policy", csp.enforced);
    response.headers.set("Content-Security-Policy-Report-Only", csp.reportOnly);
    return response;
  };

  // Auth redirection

  let id;
  try {
    id = getIdFromPathname(pathname);
  } catch (error) {
    return withCsp(
      NextResponse.rewrite(new URL(`/not-found`, request.url), {
        request: { headers: requestHeaders },
      })
    );
  }

  const isAuthorized = await isLoggedIn(id, request.cookies.get(`token-${id}`));

  if (isAuthorized === 404) {
    return withCsp(
      NextResponse.rewrite(new URL(`/not-found`, request.url), {
        request: { headers: requestHeaders },
      })
    );
  }

  // Redirect to login if not authorized
  if (!isLoginPage(pathname) && !isAuthorized) {
    const pathSegments = pathname.split("/");
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = `/${pathSegments[1]}/${id}/login/`;
    redirectUrl.search = "";

    return NextResponse.redirect(redirectUrl);
  }

  // Redirect to home if authorized and on login page
  if (isLoginPage(pathname) && isAuthorized) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = pathname.replace(/\/login\/?$/, "");
    return NextResponse.redirect(redirectUrl);
  }
  // Otherwise, continue

  return withCsp(NextResponse.next({ request: { headers: requestHeaders } }));
}

export const config = {
  // Matcher ignoring `/_next/` and `/api/`
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
