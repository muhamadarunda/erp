import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE_NAME = "mfgflow_session";

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET || "mfg-flow-sinar-komponen-nusantara-secret-key-2026";
  return new TextEncoder().encode(secret);
}

const ROLE_ROUTE_PERMISSIONS: Array<{ prefix: string; roles: string[] }> = [
  { prefix: "/users", roles: ["ADMIN"] },
  { prefix: "/master-data", roles: ["ADMIN", "PPIC", "PURCHASING", "WAREHOUSE", "MANAGEMENT"] },
  { prefix: "/inventory", roles: ["ADMIN", "PPIC", "PURCHASING", "WAREHOUSE", "MANAGEMENT"] },
  { prefix: "/procurement", roles: ["ADMIN", "PPIC", "PURCHASING", "WAREHOUSE", "MANAGEMENT"] },
  { prefix: "/production", roles: ["ADMIN", "PPIC", "WAREHOUSE", "OPERATOR", "QC", "MANAGEMENT"] },
  { prefix: "/quality", roles: ["ADMIN", "QC", "PPIC", "MANAGEMENT"] },
  { prefix: "/reports", roles: ["ADMIN", "PPIC", "PURCHASING", "WAREHOUSE", "QC", "MANAGEMENT"] },
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(COOKIE_NAME)?.value;
  let userRole: string | null = null;

  if (token) {
    try {
      const { payload } = await jwtVerify(token, getSecretKey());
      userRole = String(payload.role || "");
    } catch {
      userRole = null;
    }
  }

  if (pathname === "/login") {
    if (userRole) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return NextResponse.next();
  }

  if (!userRole) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  for (const rule of ROLE_ROUTE_PERMISSIONS) {
    if (pathname.startsWith(rule.prefix)) {
      if (userRole !== "ADMIN" && !rule.roles.includes(userRole)) {
        return NextResponse.redirect(new URL("/dashboard?denied=1", request.url));
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
