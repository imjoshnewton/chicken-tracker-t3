import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server';
import { legacyHistoryRedirect } from './lib/shell/legacy-redirect';

// Define public routes
const isPublicRoute = createRouteMatcher([
  '/',
  '/about(.*)',
  '/blog(.*)',
  '/auth/sign-in(.*)',
  '/auth/sign-up(.*)',
  '/api/trpc(.*)',
  '/api/summaryCleanup(.*)',
  '/api/createSummaryNotifications(.*)',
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

  // Old Logs / Expenses URLs open History. Only page loads (GET / HEAD): a server-action POST
  // from a tab still open on the old page must reach it, not a redirect.
  if (req.method === 'GET' || req.method === 'HEAD') {
    const to = legacyHistoryRedirect(req.nextUrl.pathname, req.nextUrl.searchParams);
    if (to) return NextResponse.redirect(new URL(to, req.url), 308);
  }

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
  ],
};
