import { NextResponse, type NextRequest } from "next/server";

/**
 * Passes the current path through to the admin layout as a header, so the
 * layout can check one person's permissions in one place instead of every
 * page having to remember to do it.
 *
 * (This was middleware.ts; Next has renamed the convention to proxy.)
 */
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-admin-path", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
