import { NextRequest, NextResponse } from 'next/server';

const authPages = ['/login', '/register'];
const protectedPrefixes = [
  '/dashboard',
  '/projects',
  '/contracts',
  '/contract-changes',
  '/consumers',
  '/findings',
  '/impacts',
  '/ai-runs',
  '/repair-runs',
  '/repair-proposals',
  '/repairs',
  '/scans',
  '/validation',
  '/github',
  '/pull-requests',
  '/activity',
  '/system',
  '/settings'
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get('contractguard_session')?.value);

  if (authPages.includes(pathname) && hasSession) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  const isProtected = protectedPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isProtected && !hasSession) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/login',
    '/register',
    '/dashboard/:path*',
    '/projects/:path*',
    '/contracts/:path*',
    '/contract-changes/:path*',
    '/consumers/:path*',
    '/findings/:path*',
    '/impacts/:path*',
    '/ai-runs/:path*',
    '/repair-runs/:path*',
    '/repair-proposals/:path*',
    '/repairs/:path*',
    '/scans/:path*',
    '/validation/:path*',
    '/github/:path*',
    '/pull-requests/:path*',
    '/activity/:path*',
    '/system/:path*',
    '/settings/:path*'
  ]
};
