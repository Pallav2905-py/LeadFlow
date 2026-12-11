import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";

/**
 * Route protection (Next.js 16 "proxy", formerly middleware).
 * - Signed-out users are sent to /login for every dashboard page.
 * - Signed-in users visiting /login or /register go to /dashboard.
 *
 * This is the first layer only: the dashboard layout checks the session again
 * on the server, and every API route checks it itself. API routes are excluded
 * here so large uploads are not buffered by the proxy.
 */
const { auth } = NextAuth(authConfig);

const AUTH_PAGES = ["/login", "/register"];

export const proxy = auth((request) => {
  const { pathname, search } = request.nextUrl;
  const signedIn = Boolean(request.auth?.user);
  const isAuthPage = AUTH_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (pathname === "/logout") return NextResponse.next();
  if (pathname === "/") {
    return NextResponse.redirect(new URL(signedIn ? "/dashboard" : "/login", request.url));
  }
  if (isAuthPage) {
    return signedIn ? NextResponse.redirect(new URL("/dashboard", request.url)) : NextResponse.next();
  }
  if (!signedIn) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
});

export const config = {
  // Everything except API routes, Next.js internals and static files.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|templates/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|csv|txt)$).*)"],
};
