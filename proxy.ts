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

const PUBLIC_FILE = /\.(.*)$/;

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const locale = getLocale(request.headers);

  // Skip file requests

  if (PUBLIC_FILE.test(pathname)) return;

  if (
    pathname.includes("/images") ||
    pathname.includes("/fonts") ||
    pathname.includes("sentry")
  )
    return;

  // Add locale to path if missing

  if (pathnameIsMissingLocale(pathname)) {
    return NextResponse.redirect(
      new URL(`/${locale}${pathname ? `/${pathname}` : ""}`, request.url)
    );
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

    const newPath = `/${pathSegments[1]}/${pathSegments[2]}/login/`;
    const url = new URL(newPath, request.url);

    return NextResponse.redirect(url);
  }

  // Redirect to home if authorized and on login page
  if (isLoginPage(pathname) && isAuthorized) {
    console.log('redirecting further to "/"');
    return NextResponse.redirect(request.url.replace("/login", ""));
  }
  // Otherwise, continue

  return withCsp(NextResponse.next({ request: { headers: requestHeaders } }));
}

export const config = {
  // Matcher ignoring `/_next/` and `/api/`
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
