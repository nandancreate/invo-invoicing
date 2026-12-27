import { NextResponse, type NextRequest } from 'next/server';

const AUTH_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password'];

function matches(pathname: string, routes: string[]) {
  return routes.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (matches(pathname, AUTH_ROUTES)) {
    return NextResponse.redirect(new URL('/invoices', request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/login', '/register', '/forgot-password', '/reset-password'],
};
