import { NextResponse, type NextRequest } from 'next/server';
import { isValidSessionToken, SESSION_COOKIE } from '~/lib/session';

/**
 * The back-office shows patients, their numbers and their documents: every page and file needs a session (signed cookie set by
 * the login page). Without one, the visitor is sent to /login and brought back afterwards. The WhatsApp webhook
 * and the health check are excluded by the matcher below (Meta authenticates with its signature instead).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === '/login') return NextResponse.next();

  const secret = process.env.BACKOFFICE_SESSION_SECRET;
  if (secret && (await isValidSessionToken(request.cookies.get(SESSION_COOKIE)?.value, secret))) {
    return NextResponse.next();
  }
  const login = new URL('/login', request.url);
  if (pathname !== '/') login.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/((?!api/whatsapp|api/health|_next/static|_next/image|icon.svg|favicon.ico).*)'],
};
