'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { env } from '~/server/config/env';
import { logger } from '~/server/config/logger';
import { createSessionToken, safeEqual, SESSION_COOKIE } from '~/lib/session';

export type LoginState = { error: string | null; user: string };

const credentials = z.object({
  user: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

/** Only paths of this site: never an absolute URL or "//host" (open redirect) */
const safeNext = (next: string | undefined) => (next && /^\/(?!\/)/.test(next) ? next : '/');

export async function login(_previous: LoginState, form: FormData): Promise<LoginState> {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  const user = typeof form.get('user') === 'string' ? String(form.get('user')) : '';
  if (!parsed.success) return { error: 'Renseignez l’identifiant et le mot de passe', user };

  const expectedUser = env.BACKOFFICE_USER;
  const expectedPassword = env.BACKOFFICE_PASSWORD;
  const secret = env.BACKOFFICE_SESSION_SECRET;
  if (!expectedUser || !expectedPassword || !secret) {
    return {
      error:
        'Connexion désactivée : BACKOFFICE_USER, BACKOFFICE_PASSWORD et BACKOFFICE_SESSION_SECRET manquent dans .env',
      user,
    };
  }

  const ok = safeEqual(parsed.data.user, expectedUser) && safeEqual(parsed.data.password, expectedPassword);
  if (!ok) {
    logger.warn({ user: parsed.data.user }, 'back-office login refused');
    await new Promise((resolve) => setTimeout(resolve, 600)); // slows down password guessing
    return { error: 'Identifiant ou mot de passe incorrect', user };
  }

  const { token, expires } = await createSessionToken(secret);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires,
  });
  redirect(safeNext(parsed.data.next));
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}
