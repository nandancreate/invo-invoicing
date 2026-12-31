import { NextResponse } from 'next/server';

export function proxy() {
  return NextResponse.next();
}

export const config = {
  matcher: ['/login', '/register', '/forgot-password', '/reset-password'],
};
