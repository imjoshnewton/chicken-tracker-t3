import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server';
import { LEGACY_REDIRECT_STATUS, legacyRedirectFor } from './lib/shell/legacy-redirect';

// Define public routes
const isPublicRoute = createRouteMatcher([
  '/',
  '/about(.*)',
  '/blog(.*)',
  '/ai-images(.*)',
  '/privacy',
  '/support',
  '/robots.txt',
  '/sitemap.xml',
  '/auth/sign-in(.*)',
  '/auth/sign-up(.*)',
  '/auth/sso-callback(.*)',
  '/api/trpc(.*)',
  '/api/summaryCleanup(.*)',
  '/api/createSummaryNotifications(.*)',
  '/api/account-deletions(.*)',
  '/api/webhooks/user(.*)',
  '/api/eggs(.*)',
  '/api/eggs/stats(.*)',
  '/api/eggs/history(.*)',
  '/sign-in(.*)',
  '/sign-up(.*)',
]);

// By default protect all routes, but allow public routes defined above
export default clerkMiddleware(async (auth, req) => {
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-pathname', req.nextUrl.pathname);

  if (!isPublicRoute(req)) {
    await auth.protect();
  }

  // Old Logs / Expenses page loads open History (temporary redirect; see legacy-redirect.ts).
  const to = legacyRedirectFor(req.method, req.nextUrl.pathname, req.nextUrl.searchParams);
  if (to) return NextResponse.redirect(new URL(to, req.url), LEGACY_REDIRECT_STATUS);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
});

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
    // Gallery pages end in the image's file name (.png), which the first pattern skips; the site layout's auth()
    // needs the middleware to have run.
    '/ai-images/:path*',
  ],
};
