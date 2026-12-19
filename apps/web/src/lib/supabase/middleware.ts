import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { devToolsEnabled } from "@/features/devtools/enabled";
import type { Database } from "@/lib/database.types";
import { supabaseAnonKey, supabaseUrl } from "./env";

type CookieToSet = { name: string; value: string; options: CookieOptions };

/** Paths a signed-out user may open. Static files are excluded by the middleware matcher. */
function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/privacy" ||
    pathname === "/api/health" ||
    pathname === "/manifest.webmanifest" ||
    (devToolsEnabled() && (pathname === "/dev" || pathname.startsWith("/dev/")))
  );
}

/**
 * The link in the school's QR: `/claim/<token>` connects a parent to a child (docs/mvp3a/contracts.md), `/apply/<token>` is
 * the application of an existing student (docs/kiosk-old-student/contracts.md). A signed-out parent signs in with Google
 * first; this cookie brings them back to the link, because the OAuth callback always returns to `/`.
 */
export const CLAIM_COOKIE = "rw_claim";
export const CLAIM_PATH = /^\/(?:claim|apply)\/[0-9a-f]{32}$/;
const CLAIM_COOKIE_SECONDS = 15 * 60;

/** Refreshes the Supabase session cookie and sends signed-out users to /login (official @supabase/ssr pattern). */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Keep getUser() directly after createServerClient: it is what refreshes the session.
  let signedIn = false;
  try {
    const { data } = await supabase.auth.getUser();
    signedIn = Boolean(data.user);
  } catch (err) {
    console.error("[middleware] auth.getUser failed", err);
  }

  if (!signedIn && !isPublicPath(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    const claim = CLAIM_PATH.test(request.nextUrl.pathname) ? request.nextUrl.pathname : null;
    if (claim) {
      redirect.cookies.set(CLAIM_COOKIE, claim, {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/",
        maxAge: CLAIM_COOKIE_SECONDS,
      });
    }
    return redirect;
  }

  // Back on the link: from here on `/` is the home page again.
  if (signedIn && request.cookies.has(CLAIM_COOKIE) && CLAIM_PATH.test(request.nextUrl.pathname)) {
    response.cookies.delete(CLAIM_COOKIE);
  }

  return response;
}
